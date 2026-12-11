import axios from 'axios';
import { AppError } from '../../middlewares/errorHandler';
import { getAIModel, getBAIApiKey, getBAIApiUrl, getBAIModel } from '../../config/ai';
import { SETTINGS_KEYS, settingsService } from '../admin/settings.service';
import type {
    AICompletionInput,
    AICompletionResponse,
    AIProviderName,
    AIProviderStatus,
} from './ai.types';

type AIProviderConfig = {
    provider: AIProviderName;
    baseUrl: string;
    apiKey: string;
    model: string;
};

type RuntimeTarget = {
    baseUrl: string;
    apiKey?: string;
    timeoutMs?: number;
};

export type AITelemetryEntry = {
    id: string;
    timestamp: string;      // ISO string
    hour: number;           // 0 - 23 (hour of day)
    caller: string;         // Who used it (user/workspace/agent/key)
    model: string;          // Model used
    route: 'cloud_direct' | 'local_fallback'; // Route used
    promptTokens: number;
    completionTokens: number;
    totalTokens: number;
    latencyMs: number;
    status: 'success' | 'error';
    error?: string;
};

// Circular buffer for last 1000 requests
const telemetryLogs: AITelemetryEntry[] = [];
const MAX_TELEMETRY_LOGS = 1000;

export const recordAITelemetry = (entry: Omit<AITelemetryEntry, 'id' | 'timestamp' | 'hour'>) => {
    const now = new Date();
    const fullEntry: AITelemetryEntry = {
        ...entry,
        id: `ait_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
        timestamp: now.toISOString(),
        hour: now.getHours(),
    };
    telemetryLogs.unshift(fullEntry);
    if (telemetryLogs.length > MAX_TELEMETRY_LOGS) {
        telemetryLogs.length = MAX_TELEMETRY_LOGS;
    }
};

export const getAITelemetryStats = () => {
    const totalRequests = telemetryLogs.length;
    let totalTokens = 0;
    let cloudDirectCount = 0;
    let localFallbackCount = 0;
    let errorCount = 0;
    let totalLatency = 0;

    // 24-hour distribution [0..23]
    const hourlyDistribution = Array.from({ length: 24 }, () => 0);

    // Caller distribution
    const callerMap = new Map<string, { requestCount: number; totalTokens: number; lastActive: string }>();

    // Model distribution
    const modelMap = new Map<string, number>();

    for (const log of telemetryLogs) {
        totalTokens += log.totalTokens;
        totalLatency += log.latencyMs;
        if (log.route === 'cloud_direct') cloudDirectCount++;
        if (log.route === 'local_fallback') localFallbackCount++;
        if (log.status === 'error') errorCount++;

        hourlyDistribution[log.hour] = (hourlyDistribution[log.hour] || 0) + 1;

        const callerKey = log.caller || 'Hệ thống';
        const existingCaller = callerMap.get(callerKey) || { requestCount: 0, totalTokens: 0, lastActive: log.timestamp };
        existingCaller.requestCount += 1;
        existingCaller.totalTokens += log.totalTokens;
        callerMap.set(callerKey, existingCaller);

        const modelKey = log.model || 'Unknown';
        modelMap.set(modelKey, (modelMap.get(modelKey) || 0) + 1);
    }

    const callers = Array.from(callerMap.entries())
        .map(([caller, stats]) => ({ caller, ...stats }))
        .sort((a, b) => b.requestCount - a.requestCount);

    const models = Array.from(modelMap.entries())
        .map(([model, requestCount]) => ({ model, requestCount }))
        .sort((a, b) => b.requestCount - a.requestCount);

    return {
        totalRequests,
        totalTokens,
        cloudDirectCount,
        localFallbackCount,
        errorCount,
        avgLatencyMs: totalRequests > 0 ? Math.round(totalLatency / totalRequests) : 0,
        hourlyDistribution,
        callers,
        models,
        recentLogs: telemetryLogs.slice(0, 30),
    };
};

export const isLocalEndpointOnline = async (url: string = DEFAULT_OLLAMA_BASE_URL, timeoutMs = 800): Promise<boolean> => {
    try {
        const root = trimSlash(url).replace(/\/v1$/, '');
        const res = await axios.get(`${root}/api/tags`, { timeout: timeoutMs });
        return res.status === 200;
    } catch {
        return false;
    }
};

const DEFAULT_OPENAI_BASE_URL = 'https://api.openai.com/v1';
const DEFAULT_OLLAMA_BASE_URL = 'http://127.0.0.1:11434';
const DEFAULT_OLLAMA_MODEL = 'qwen2.5:14b';
const NEMARK_GATEWAY_HOSTS = new Set(['api.nemarkchat.com']);

const trimSlash = (value: string) => value.replace(/\/+$/, '');

const normalizeOllamaRoot = (value: string) => {
    const normalized = trimSlash(value.trim() || DEFAULT_OLLAMA_BASE_URL);
    return normalized.endsWith('/v1') ? normalized.slice(0, -3) : normalized;
};

const parseProvider = (value: string, hasOpenAIKey: boolean): AIProviderName => {
    if (value === 'openai') return 'openai';
    if (value === 'ollama') return 'ollama';
    return hasOpenAIKey ? 'openai' : 'ollama';
};

export const parseApiKeys = (raw?: string | null): string[] => {
    if (!raw) return [];
    return raw
        .split(/[\r\n,;]+/)
        .map((k) => k.trim())
        .filter((k) => k.length > 0 && !k.startsWith('//') && !k.startsWith('#'));
};

export interface KeyHealthRecord {
    key: string;
    failCount: number;
    disabledUntil?: number;
    permanentlyDisabled?: boolean;
    lastError?: string;
    lastCheckedAt: number;
}

const keyHealthTracker = new Map<string, KeyHealthRecord>();

export const getKeyHealth = (key: string): KeyHealthRecord => {
    let rec = keyHealthTracker.get(key);
    if (!rec) {
        rec = { key, failCount: 0, lastCheckedAt: Date.now() };
        keyHealthTracker.set(key, rec);
    }
    return rec;
};

export const isKeyAlive = (key: string): boolean => {
    const rec = keyHealthTracker.get(key);
    if (!rec) return true;
    if (rec.permanentlyDisabled) return false;
    if (rec.disabledUntil && Date.now() < rec.disabledUntil) return false;
    return true;
};

export const recordKeySuccess = (key: string) => {
    const rec = getKeyHealth(key);
    rec.failCount = 0;
    rec.disabledUntil = undefined;
    rec.permanentlyDisabled = false;
    rec.lastCheckedAt = Date.now();
};

export const recordKeyFailure = (key: string, error: unknown): { isDead: boolean; cooldownMs?: number } => {
    const rec = getKeyHealth(key);
    rec.failCount += 1;
    rec.lastCheckedAt = Date.now();

    let status = 0;
    if (axios.isAxiosError(error)) {
        status = error.response?.status || 0;
    }

    // 401 Unauthorized / 403 Forbidden = Permanently Dead (Tắt hẳn ngay lập tức)
    if (status === 401 || status === 403) {
        rec.permanentlyDisabled = true;
        rec.lastError = `HTTP_${status}_AUTH_FAILED`;
        console.warn(`[AI Health] 🚫 API Key (${key.slice(0, 8)}...) is PERMANENTLY DISABLED (HTTP ${status}). Switching to alive key immediately.`);
        return { isDead: true };
    }

    // Lỗi 1-2 lần liên tiếp (5xx, rate limit 429, timeout, network disconnect)
    if (rec.failCount >= 2) {
        const cooldownMs = 15 * 60 * 1000; // 15 phút
        rec.disabledUntil = Date.now() + cooldownMs;
        rec.lastError = `FAILED_${rec.failCount}_TIMES`;
        console.warn(`[AI Health] ⚠️ API Key (${key.slice(0, 8)}...) failed ${rec.failCount} times. Placed on cooldown for 15m. Switching to alive key.`);
        return { isDead: true, cooldownMs };
    }

    return { isDead: false };
};

export const filterAndSortAliveKeys = (keys: string[]): string[] => {
    const alive = keys.filter(isKeyAlive);
    if (alive.length > 0) {
        return alive.sort((a, b) => (keyHealthTracker.get(a)?.failCount || 0) - (keyHealthTracker.get(b)?.failCount || 0));
    }
    // Nếu tất cả tạm thời bị cooldown nhưng không phải permanently disabled, cho phép thử lại key ít lỗi nhất
    const nonPermanent = keys.filter(k => !keyHealthTracker.get(k)?.permanentlyDisabled);
    if (nonPermanent.length > 0) {
        return nonPermanent.sort((a, b) => (keyHealthTracker.get(a)?.failCount || 0) - (keyHealthTracker.get(b)?.failCount || 0));
    }
    return [];
};


const getProviderConfig = async (): Promise<AIProviderConfig> => {
    const settings = await settingsService.getAll();
    const openAIKey = settings[SETTINGS_KEYS.AI_OPENAI_API_KEY]
        || process.env.OPENAI_API_KEY
        || process.env.NEMARK_AI_API_KEY
        || process.env.AI_API_KEY
        || '';
    const openAIBaseUrl = trimSlash(
        settings[SETTINGS_KEYS.AI_OPENAI_BASE_URL]
        || process.env.OPENAI_BASE_URL
        || process.env.NEMARK_AI_API_URL
        || process.env.AI_API_URL
        || DEFAULT_OPENAI_BASE_URL
    );
    const openAIModel = settings[SETTINGS_KEYS.AI_OPENAI_MODEL]
        || process.env.OPENAI_MODEL
        || process.env.NEMARK_AI_MODEL
        || process.env.AI_MODEL
        || getAIModel();
    const provider = parseProvider(
        settings[SETTINGS_KEYS.AI_PROVIDER] || process.env.AI_PROVIDER || 'auto',
        Boolean(openAIKey)
    );

    if (provider === 'openai') {
        return {
            provider,
            baseUrl: openAIBaseUrl,
            apiKey: openAIKey,
            model: openAIModel,
        };
    }

    return {
        provider,
        baseUrl: normalizeOllamaRoot(
            settings[SETTINGS_KEYS.AI_OLLAMA_BASE_URL]
                || process.env.OLLAMA_BASE_URL
                || DEFAULT_OLLAMA_BASE_URL
        ),
        apiKey: await settingsService.getSecret(
            SETTINGS_KEYS.AI_OLLAMA_API_KEY,
            process.env.OLLAMA_API_KEY || ''
        ),
        model: settings[SETTINGS_KEYS.AI_OLLAMA_MODEL]
            || process.env.OLLAMA_MODEL
            || DEFAULT_OLLAMA_MODEL,
    };
};

const asProviderError = (error: unknown, provider: AIProviderName): AppError => {
    if (error instanceof AppError) return error;

    if (axios.isAxiosError(error)) {
        const upstreamStatus = error.response?.status;
        const upstreamMessage = error.response?.data?.error?.message
            || error.response?.data?.error
            || error.response?.data?.message
            || error.message;

        if (upstreamStatus === 401 || upstreamStatus === 403) {
            return new AppError('AI provider rejected the API key', 503, 'AI_AUTH_FAILED');
        }
        if (upstreamStatus === 404) {
            return new AppError(`AI model is unavailable: ${String(upstreamMessage)}`, 503, 'AI_MODEL_UNAVAILABLE');
        }
        if (error.code === 'ECONNREFUSED') {
            return new AppError(`${provider} service is not running`, 503, 'AI_PROVIDER_OFFLINE');
        }
        return new AppError(`AI upstream failed: ${String(upstreamMessage)}`, 502, 'AI_UPSTREAM_ERROR');
    }

    const message = error instanceof Error ? error.message : 'Unknown AI provider error';
    return new AppError(message, 502, 'AI_UPSTREAM_ERROR');
};

const normalizeModelForUpstream = (model: string, baseUrl: string): string => {
    if (baseUrl.includes('vyceai.com')) {
        const vyceModels = new Set([
            'deepseek-v4-flash',
            'deepseek-v4.1',
            'claude-sonnet-4-6',
            'agnes-3.0-flash',
            'deepseek-v4-flash-lr',
            'grok-imagine-2',
        ]);
        if (vyceModels.has(model)) return model;
        return 'deepseek-v4-flash';
    }
    return model;
};

const createProviderCompletion = async (
    input: AICompletionInput,
    timeoutMs = 60_000
): Promise<AICompletionResponse> => {
    const startedAt = Date.now();
    const config = await getProviderConfig();
    const model = normalizeModelForUpstream(input.model || config.model, config.baseUrl);
    const caller = input.caller || 'Hệ thống';

    // Helper to calculate or estimate token counts
    const extractUsage = (resData: any) => {
        const usage = resData?.usage || {};
        const promptTokens = usage.prompt_tokens || Math.round(JSON.stringify(input.messages).length / 4);
        const completionTokens = usage.completion_tokens || Math.round((resData?.choices?.[0]?.message?.content || '').length / 4);
        return {
            promptTokens,
            completionTokens,
            totalTokens: usage.total_tokens || (promptTokens + completionTokens),
        };
    };

    // Priority 1: Cloud Upstream (OpenAI / Tokenrouter / VyceAI / B.AI Direct)
    if (config.provider === 'openai' || Boolean(config.apiKey)) {
        const rawKeys = parseApiKeys(config.apiKey);
        const keys = filterAndSortAliveKeys(rawKeys);
        if (keys.length === 0) {
            console.warn('[AI] No active/alive API keys found in primary provider pool!');
            const fallbackKey = getBAIApiKey();
            const fallbackUrl = getBAIApiUrl();
            const fallbackModel = getBAIModel();
            if (fallbackKey && !config.baseUrl.includes('api.b.ai')) {
                console.log(`[AI] 🔄 Failover to B.AI Cloud Fallback (${fallbackModel})...`);
                try {
                    const fbResponse = await axios.post(
                        `${trimSlash(fallbackUrl)}/chat/completions`,
                        {
                            ...input,
                            model: fallbackModel,
                            stream: false,
                        },
                        {
                            headers: {
                                'Content-Type': 'application/json',
                                Authorization: `Bearer ${fallbackKey}`,
                            },
                            timeout: Math.min(timeoutMs, 30_000),
                        }
                    );
                    const usage = extractUsage(fbResponse.data);
                    recordAITelemetry({
                        caller,
                        model: fallbackModel,
                        route: 'cloud_direct',
                        promptTokens: usage.promptTokens,
                        completionTokens: usage.completionTokens,
                        totalTokens: usage.totalTokens,
                        latencyMs: Date.now() - startedAt,
                        status: 'success',
                    });
                    return {
                        ...fbResponse.data,
                        model: fallbackModel,
                        choices: fbResponse.data?.choices || [],
                        provider: 'openai' as const,
                    };
                } catch (fbErr) {
                    console.error('[AI] B.AI fallback also failed:', fbErr instanceof Error ? fbErr.message : fbErr);
                }
            }

            recordAITelemetry({
                caller,
                model,
                route: 'cloud_direct',
                promptTokens: 0,
                completionTokens: 0,
                totalTokens: 0,
                latencyMs: Date.now() - startedAt,
                status: 'error',
                error: 'All API keys are exhausted or rejected',
            });
            throw new AppError('Tất cả API key AI đều bị lỗi hoặc hết hạn. Vui lòng kiểm tra lại cấu hình.', 503, 'AI_AUTH_FAILED');
        }

        const tokenLimit = input.max_tokens || input.max_completion_tokens || 1500;
        const payload: Record<string, unknown> = {
            model,
            messages: input.messages,
            max_tokens: tokenLimit,
            temperature: input.temperature ?? 0.2,
            top_p: input.top_p ?? 0.9,
            stream: false,
        };

        let lastError: unknown = null;
        for (let i = 0; i < keys.length; i++) {
            const key = keys[i];
            try {
                const response = await axios.post(
                    `${config.baseUrl}/chat/completions`,
                    payload,
                    {
                        headers: {
                            'Content-Type': 'application/json',
                            Authorization: `Bearer ${key}`,
                        },
                        timeout: timeoutMs,
                    }
                );

                const msg = response.data?.choices?.[0]?.message;
                if (msg && !msg.content && msg.reasoning_content) {
                    msg.content = msg.reasoning_content;
                }

                recordKeySuccess(key);
                const usage = extractUsage(response.data);
                recordAITelemetry({
                    caller,
                    model,
                    route: 'cloud_direct',
                    promptTokens: usage.promptTokens,
                    completionTokens: usage.completionTokens,
                    totalTokens: usage.totalTokens,
                    latencyMs: Date.now() - startedAt,
                    status: 'success',
                });

                return {
                    ...response.data,
                    model: response.data?.model || model,
                    choices: response.data?.choices || [],
                    provider: 'openai' as const,
                };
            } catch (error) {
                lastError = error;
                const health = recordKeyFailure(key, error);
                console.warn(`[AI] Cloud Direct API key #${i + 1} (${key.slice(0, 8)}... via ${config.baseUrl}) failed. ${health.isDead ? 'Marked dead/cooldown.' : 'Recorded error.'}`);
                if (i < keys.length - 1) {
                    console.log(`[AI] 🔄 Failover to next alive key #${i + 2}...`);
                    continue;
                }
            }
        }

        // Check if local fallback is enabled and online
        const localFallbackEnabled = process.env.AI_ENABLE_LOCAL_FALLBACK !== 'false';
        const localUrl = process.env.LOCAL_FALLBACK_URL || DEFAULT_OLLAMA_BASE_URL;
        const localModel = process.env.LOCAL_FALLBACK_MODEL || DEFAULT_OLLAMA_MODEL;

        if (localFallbackEnabled && await isLocalEndpointOnline(localUrl, 1000)) {
            console.log(`[AI] ⚡ Local machine is online! Falling back to Local AI (${localModel})...`);
            try {
                const localRes = await axios.post(
                    `${normalizeOllamaRoot(localUrl)}/v1/chat/completions`,
                    {
                        model: localModel,
                        messages: input.messages,
                        max_tokens: input.max_tokens || input.max_completion_tokens || 1000,
                        temperature: input.temperature ?? 0.2,
                        stream: false,
                    },
                    {
                        headers: { 'Content-Type': 'application/json' },
                        timeout: timeoutMs,
                    }
                );

                const usage = extractUsage(localRes.data);
                recordAITelemetry({
                    caller,
                    model: localModel,
                    route: 'local_fallback',
                    promptTokens: usage.promptTokens,
                    completionTokens: usage.completionTokens,
                    totalTokens: usage.totalTokens,
                    latencyMs: Date.now() - startedAt,
                    status: 'success',
                });

                return {
                    ...localRes.data,
                    model: localModel,
                    choices: localRes.data?.choices || [],
                    provider: 'ollama' as const,
                };
            } catch (localErr) {
                console.error('[AI] Local fallback also failed:', localErr instanceof Error ? localErr.message : localErr);
            }
        }

        recordAITelemetry({
            caller,
            model,
            route: 'cloud_direct',
            promptTokens: 0,
            completionTokens: 0,
            totalTokens: 0,
            latencyMs: Date.now() - startedAt,
            status: 'error',
            error: lastError instanceof Error ? lastError.message : String(lastError),
        });

        throw asProviderError(lastError, config.provider);
    }

    // Default Ollama local branch if explicitly configured as provider
    try {
        const response = await axios.post(
            `${config.baseUrl}/v1/chat/completions`,
            {
                model,
                messages: input.messages,
                max_tokens: input.max_tokens || input.max_completion_tokens || 500,
                temperature: input.temperature ?? 0.2,
                top_p: input.top_p ?? 0.9,
                stream: false,
            },
            {
                headers: {
                    'Content-Type': 'application/json',
                    ...(config.apiKey ? { Authorization: `Bearer ${config.apiKey}` } : {}),
                },
                timeout: timeoutMs,
            }
        );

        const usage = extractUsage(response.data);
        recordAITelemetry({
            caller,
            model,
            route: 'local_fallback',
            promptTokens: usage.promptTokens,
            completionTokens: usage.completionTokens,
            totalTokens: usage.totalTokens,
            latencyMs: Date.now() - startedAt,
            status: 'success',
        });

        return {
            ...response.data,
            model: response.data?.model || model,
            choices: response.data?.choices || [],
            provider: config.provider,
        };
    } catch (error) {
        const fallbackKey = getBAIApiKey();
        const fallbackUrl = getBAIApiUrl();
        const fallbackModel = getBAIModel();

        if (fallbackKey && !config.baseUrl.includes('api.b.ai')) {
            console.warn(`[AI] Local provider failed. Falling back to Cloud B.AI (${fallbackModel})...`);
            try {
                const fbResponse = await axios.post(
                    `${trimSlash(fallbackUrl)}/chat/completions`,
                    {
                        ...input,
                        model: fallbackModel,
                        stream: false,
                    },
                    {
                        headers: {
                            'Content-Type': 'application/json',
                            Authorization: `Bearer ${fallbackKey}`,
                        },
                        timeout: Math.min(timeoutMs, 30_000),
                    }
                );

                const usage = extractUsage(fbResponse.data);
                recordAITelemetry({
                    caller,
                    model: fallbackModel,
                    route: 'cloud_direct',
                    promptTokens: usage.promptTokens,
                    completionTokens: usage.completionTokens,
                    totalTokens: usage.totalTokens,
                    latencyMs: Date.now() - startedAt,
                    status: 'success',
                });

                return {
                    ...fbResponse.data,
                    model: fbResponse.data?.model || fallbackModel,
                    choices: fbResponse.data?.choices || [],
                    provider: 'openai' as const,
                };
            } catch (fbErr) {
                console.error('[AI] Fallback to B.AI also failed:', fbErr instanceof Error ? fbErr.message : fbErr);
            }
        }

        recordAITelemetry({
            caller,
            model,
            route: 'local_fallback',
            promptTokens: 0,
            completionTokens: 0,
            totalTokens: 0,
            latencyMs: Date.now() - startedAt,
            status: 'error',
            error: error instanceof Error ? error.message : String(error),
        });

        throw asProviderError(error, config.provider);
    }
};

export const isNemarkAIGateway = (baseUrl: string) => {
    try {
        const parsed = new URL(baseUrl);
        if (NEMARK_GATEWAY_HOSTS.has(parsed.hostname)) return true;
        return ['127.0.0.1', 'localhost'].includes(parsed.hostname)
            && parsed.pathname.replace(/\/+$/, '') === '/v1';
    } catch {
        return false;
    }
};

const getProviderModels = async (config: AIProviderConfig): Promise<Array<{ id: string; owned_by: string }>> => {
    if (config.provider === 'openai') {
        const keys = parseApiKeys(config.apiKey);
        if (keys.length === 0) return [{ id: config.model, owned_by: 'openai' }];
        let lastError: unknown = null;
        for (const key of keys) {
            try {
                const response = await axios.get(`${config.baseUrl}/models`, {
                    headers: { Authorization: `Bearer ${key}` },
                    timeout: 10_000,
                });
                return (response.data?.data || []).map((item: { id: string; owned_by?: string }) => ({
                    id: item.id,
                    owned_by: item.owned_by || 'openai',
                }));
            } catch (error) {
                lastError = error;
            }
        }
        console.warn(`[AI] Could not fetch model list from ${config.baseUrl}/models:`, lastError instanceof Error ? lastError.message : lastError);
        return [{ id: config.model, owned_by: 'openai' }];
    }

    try {
        const response = await axios.get(`${config.baseUrl}/api/tags`, {
            headers: config.apiKey ? { Authorization: `Bearer ${config.apiKey}` } : undefined,
            timeout: 10_000,
        });
        return (response.data?.models || []).map((item: { name: string }) => ({
            id: item.name,
            owned_by: 'ollama',
        }));
    } catch (error) {
        throw asProviderError(error, config.provider);
    }
};

export const aiService = {
    async complete(input: AICompletionInput, timeoutMs?: number) {
        if (!Array.isArray(input.messages) || input.messages.length === 0) {
            throw new AppError('messages must contain at least one item', 400, 'AI_INVALID_REQUEST');
        }
        return createProviderCompletion(input, timeoutMs);
    },

    async completeRuntime(target: RuntimeTarget, input: AICompletionInput) {
        if (isNemarkAIGateway(target.baseUrl)) {
            return createProviderCompletion(input, target.timeoutMs);
        }

        const rawKeys = parseApiKeys(target.apiKey);
        const targetKeys = rawKeys.length > 0 ? filterAndSortAliveKeys(rawKeys) : [''];
        let lastError: unknown = null;

        for (let i = 0; i < targetKeys.length; i++) {
            const key = targetKeys[i];
            try {
                const tokenLimit = input.max_tokens || input.max_completion_tokens || 1500;
                const response = await axios.post(
                    `${trimSlash(target.baseUrl)}/chat/completions`,
                    {
                        ...input,
                        max_tokens: tokenLimit,
                        stream: false,
                    },
                    {
                        headers: {
                            'Content-Type': 'application/json',
                            ...(key ? { Authorization: `Bearer ${key}` } : {}),
                        },
                        timeout: target.timeoutMs || 60_000,
                    }
                );

                const msg = response.data?.choices?.[0]?.message;
                if (msg && !msg.content && msg.reasoning_content) {
                    msg.content = msg.reasoning_content;
                }

                if (key) recordKeySuccess(key);

                return {
                    ...response.data,
                    model: response.data?.model || input.model || 'custom',
                    choices: response.data?.choices || [],
                    provider: 'openai' as const,
                };
            } catch (error) {
                lastError = error;
                if (key) {
                    const health = recordKeyFailure(key, error);
                    console.warn(`[AI Runtime] Key (${key.slice(0, 8)}...) failed via ${target.baseUrl}. ${health.isDead ? 'Marked dead/cooldown.' : 'Error count increased.'}`);
                }
                if (i < targetKeys.length - 1) {
                    console.log(`[AI Runtime] 🔄 Failover to next alive key #${i + 2}...`);
                    continue;
                }
            }
        }

        const fallbackKey = getBAIApiKey();
        const fallbackUrl = getBAIApiUrl();
        const fallbackModel = getBAIModel();

        if (fallbackKey && !target.baseUrl.includes('api.b.ai')) {
            console.warn(`[AI] Primary runtime (${target.baseUrl}) failed. Falling back to B.AI (${fallbackModel})...`);
            try {
                const fbResponse = await axios.post(
                    `${trimSlash(fallbackUrl)}/chat/completions`,
                    {
                        ...input,
                        model: fallbackModel,
                        stream: false,
                    },
                    {
                        headers: {
                            'Content-Type': 'application/json',
                            Authorization: `Bearer ${fallbackKey}`,
                        },
                        timeout: Math.min(target.timeoutMs || 30_000, 30_000),
                    }
                );

                const msg = fbResponse.data?.choices?.[0]?.message;
                if (msg && !msg.content && msg.reasoning_content) {
                    msg.content = msg.reasoning_content;
                }

                return {
                    ...fbResponse.data,
                    model: fbResponse.data?.model || fallbackModel,
                    choices: fbResponse.data?.choices || [],
                    provider: 'openai' as const,
                };
            } catch (fbErr) {
                console.error('[AI] Fallback to B.AI also failed:', fbErr instanceof Error ? fbErr.message : fbErr);
            }
        }

        throw asProviderError(lastError, 'openai');
    },

    async listModels() {
        const config = await getProviderConfig();
        return getProviderModels(config);
    },

    async status(): Promise<AIProviderStatus> {
        const startedAt = Date.now();
        const config = await getProviderConfig();

        try {
            const models = await getProviderModels(config);
            const modelIds = models.map((item: { id: string }) => item.id);
            const modelAvailable = config.provider === 'openai'
                ? Boolean(config.apiKey)
                : modelIds.some((id: string) => id === config.model || id.startsWith(`${config.model}:`));

            return {
                status: modelAvailable ? 'online' : 'degraded',
                provider: config.provider,
                model: config.model,
                baseUrl: config.baseUrl,
                modelAvailable,
                latencyMs: Date.now() - startedAt,
                models: modelIds,
                ...(!modelAvailable ? { message: `Configured model ${config.model} is not available` } : {}),
            };
        } catch (error) {
            const appError = asProviderError(error, config.provider);
            return {
                status: 'offline',
                provider: config.provider,
                model: config.model,
                baseUrl: config.baseUrl,
                modelAvailable: false,
                latencyMs: Date.now() - startedAt,
                models: [],
                message: appError.message,
            };
        }
    },

    async gatewayToken() {
        return settingsService.get(
            SETTINGS_KEYS.AI_GATEWAY_TOKEN,
            process.env.NEMARK_AI_GATEWAY_TOKEN || ''
        );
    },

    getTelemetry() {
        return getAITelemetryStats();
    },
};
