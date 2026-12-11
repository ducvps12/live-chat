import crypto from 'node:crypto';
import { telegramBotRepo } from './repos/telegram-bot.repo';
import { conversationService } from '../conversation/conversation.service';
import { AppError } from '../../middlewares/errorHandler';
import type { TelegramBotInfo, TelegramUpdate, TelegramUser } from './telegram.types';

const TELEGRAM_API_BASE = 'https://api.telegram.org';

class TelegramService {
    private async callTelegramApi<T>(token: string, method: string, payload?: Record<string, any>): Promise<T> {
        const url = `${TELEGRAM_API_BASE}/bot${token}/${method}`;
        const controller = new AbortController();
        const timeout = setTimeout(() => controller.abort(), 15_000);

        try {
            const response = await fetch(url, {
                method: payload ? 'POST' : 'GET',
                headers: payload ? { 'Content-Type': 'application/json' } : undefined,
                body: payload ? JSON.stringify(payload) : undefined,
                signal: controller.signal,
            });

            const data = await response.json();
            if (!data.ok) {
                const desc = data.description || `Telegram API error (${data.error_code || response.status})`;
                throw new AppError(desc, response.status >= 400 && response.status < 500 ? 400 : 502, 'TELEGRAM_API_ERROR');
            }
            return data.result as T;
        } catch (error: any) {
            if (controller.signal.aborted) {
                throw new AppError('Telegram API request timed out', 504, 'TELEGRAM_TIMEOUT');
            }
            if (error instanceof AppError) throw error;
            throw new AppError(`Telegram API request failed: ${error.message || error}`, 502, 'TELEGRAM_NETWORK_ERROR');
        } finally {
            clearTimeout(timeout);
        }
    }

    /**
     * Get Bot info from Telegram (getMe)
     */
    async getBotInfo(token: string): Promise<TelegramBotInfo> {
        return this.callTelegramApi<TelegramBotInfo>(token.trim(), 'getMe');
    }

    /**
     * Set webhook for a bot
     */
    async setWebhook(token: string, webhookUrl: string, secretToken?: string): Promise<boolean> {
        const payload: Record<string, any> = {
            url: webhookUrl,
            allowed_updates: ['message', 'edited_message'],
            drop_pending_updates: false,
        };
        if (secretToken) {
            payload.secret_token = secretToken;
        }
        return this.callTelegramApi<boolean>(token.trim(), 'setWebhook', payload);
    }

    /**
     * Delete webhook for a bot
     */
    async deleteWebhook(token: string): Promise<boolean> {
        return this.callTelegramApi<boolean>(token.trim(), 'deleteWebhook', { drop_pending_updates: false });
    }

    /**
     * Get webhook info for a bot
     */
    async getWebhookInfo(token: string) {
        return this.callTelegramApi<any>(token.trim(), 'getWebhookInfo');
    }

    /**
     * Fetch user profile avatar URL
     */
    async getUserAvatar(token: string, userId: number): Promise<string> {
        try {
            const photosRes = await this.callTelegramApi<{ total_count: number; photos: Array<Array<{ file_id: string }>> }>(
                token,
                'getUserProfilePhotos',
                { user_id: userId, limit: 1 }
            );

            if (photosRes.total_count > 0 && photosRes.photos?.[0]?.[0]?.file_id) {
                const fileId = photosRes.photos[0][0].file_id;
                const fileRes = await this.callTelegramApi<{ file_path?: string }>(token, 'getFile', { file_id: fileId });
                if (fileRes.file_path) {
                    return `${TELEGRAM_API_BASE}/file/bot${token}/${fileRes.file_path}`;
                }
            }
        } catch {
            // Profile photo might be private or not set
        }
        return '';
    }

    /**
     * Connect a new Telegram Bot to workspace
     */
    async connectBot(workspaceId: string, botToken: string) {
        const cleanToken = botToken.trim();
        if (!cleanToken) {
            throw new AppError('Bot Token không được để trống', 400, 'INVALID_BOT_TOKEN');
        }

        // Validate token by calling getMe
        const botInfo = await this.getBotInfo(cleanToken);
        const botId = String(botInfo.id);
        const botUsername = botInfo.username || '';
        const botName = botInfo.first_name || 'Telegram Bot';

        // Check if bot is already connected in this workspace
        const existingBots = await telegramBotRepo.findByWorkspaceId(workspaceId);
        const duplicate = existingBots.find(b => b.botId === botId || b.botUsername.toLowerCase() === botUsername.toLowerCase());

        const webhookSecret = crypto.randomBytes(32).toString('hex');
        const baseUrl = (process.env.BACKEND_URL || process.env.BASE_URL || process.env.FRONTEND_URL || '').replace(/\/$/, '');

        let botRecord;
        if (duplicate) {
            botRecord = await telegramBotRepo.update(duplicate.id, {
                botToken: cleanToken,
                botUsername,
                botName,
                status: 'active',
                webhookSecret,
                lastActiveAt: new Date(),
            });
        } else {
            botRecord = await telegramBotRepo.create({
                workspaceId,
                botToken: cleanToken,
                botUsername,
                botName,
                botId,
                status: 'active',
                webhookSecret,
            });
        }

        // Setup webhook if public URL is configured
        let webhookConfigured = false;
        let webhookError: string | null = null;
        if (baseUrl && baseUrl.startsWith('https://')) {
            const webhookUrl = `${baseUrl}/api/telegram/webhook/${botRecord.id}`;
            try {
                await this.setWebhook(cleanToken, webhookUrl, webhookSecret);
                webhookConfigured = true;
                console.log(`[TelegramService] Webhook registered: ${webhookUrl}`);
            } catch (err: any) {
                console.warn(`[TelegramService] Failed to register webhook on Telegram:`, err?.message);
                webhookError = err?.message || 'Không thể đăng ký webhook';
            }
        }

        return {
            bot: {
                id: botRecord.id,
                botId: botRecord.botId,
                botName: botRecord.botName,
                botUsername: botRecord.botUsername,
                status: botRecord.status,
                createdAt: botRecord.createdAt,
            },
            webhookConfigured,
            webhookError,
        };
    }

    /**
     * Disconnect a bot from workspace
     */
    async disconnectBot(workspaceId: string, botDbId: string) {
        const bot = await telegramBotRepo.findByIdForWorkspace(workspaceId, botDbId);
        if (!bot) {
            throw new AppError('Telegram Bot không tồn tại trong workspace này', 404, 'NOT_FOUND');
        }

        // Try deleting webhook from Telegram
        try {
            await this.deleteWebhook(bot.botToken);
        } catch {
            // Ignore error during cleanup
        }

        await telegramBotRepo.deleteForWorkspace(workspaceId, botDbId);
        return { success: true };
    }

    /**
     * Get all connected bots for workspace
     */
    async getBots(workspaceId: string) {
        const bots = await telegramBotRepo.findByWorkspaceId(workspaceId);
        return bots.map(b => ({
            id: b.id,
            botId: b.botId,
            botName: b.botName,
            botUsername: b.botUsername,
            status: b.status,
            lastActiveAt: b.lastActiveAt,
            createdAt: b.createdAt,
        }));
    }

    /**
     * Handle incoming webhook from Telegram
     */
    async handleWebhook(botIdOrDbId: string, update: TelegramUpdate, secretTokenHeader?: string) {
        // Find bot by DB id or botId
        let bot = await telegramBotRepo.findById(botIdOrDbId);
        if (!bot) {
            const bots = await telegramBotRepo.findByBotId(botIdOrDbId);
            bot = bots[0];
        }

        if (!bot || bot.status !== 'active') {
            console.warn(`[TelegramService] Webhook received for inactive or unknown bot ${botIdOrDbId}`);
            return;
        }

        // Verify secret token header if present
        if (bot.webhookSecret && secretTokenHeader && secretTokenHeader !== bot.webhookSecret) {
            console.warn(`[TelegramService] Invalid webhook secret token for bot ${bot.botUsername}`);
            return;
        }

        const message = update.message || update.edited_message;
        if (!message) return;

        const from = message.from;
        const chat = message.chat;
        if (!from || !chat) return;

        // Skip bot messages
        if (from.is_bot) return;

        const workspaceId = bot.workspaceId;
        const telegramChatId = String(chat.id);
        const telegramUserId = String(from.id);
        const senderName = `${from.first_name || ''} ${from.last_name || ''}`.trim() || from.username || `User ${telegramUserId.slice(-4)}`;
        const username = from.username || '';

        // Extract content and attachments
        let content = message.text || message.caption || '';
        let msgType: 'text' | 'image' | 'file' | 'system' = 'text';
        const attachments: any[] = [];

        // Photos (pick highest resolution)
        if (message.photo && message.photo.length > 0) {
            msgType = 'image';
            const largestPhoto = message.photo[message.photo.length - 1];
            try {
                const fileRes = await this.callTelegramApi<{ file_path?: string }>(bot.botToken, 'getFile', { file_id: largestPhoto.file_id });
                if (fileRes.file_path) {
                    const photoUrl = `${TELEGRAM_API_BASE}/file/bot${bot.botToken}/${fileRes.file_path}`;
                    attachments.push({
                        url: photoUrl,
                        name: 'Telegram Photo',
                        size: largestPhoto.file_size || 0,
                        mimeType: 'image/jpeg',
                    });
                }
            } catch { /* silent */ }
        } else if (message.document) {
            msgType = 'file';
            try {
                const fileRes = await this.callTelegramApi<{ file_path?: string }>(bot.botToken, 'getFile', { file_id: message.document.file_id });
                if (fileRes.file_path) {
                    const docUrl = `${TELEGRAM_API_BASE}/file/bot${bot.botToken}/${fileRes.file_path}`;
                    attachments.push({
                        url: docUrl,
                        name: message.document.file_name || 'Telegram Document',
                        size: message.document.file_size || 0,
                        mimeType: message.document.mime_type || 'application/octet-stream',
                    });
                }
            } catch { /* silent */ }
        } else if (message.sticker) {
            msgType = 'image';
            if (message.sticker.emoji && !content) {
                content = message.sticker.emoji;
            }
            try {
                const fileRes = await this.callTelegramApi<{ file_path?: string }>(bot.botToken, 'getFile', { file_id: message.sticker.file_id });
                if (fileRes.file_path) {
                    const stickerUrl = `${TELEGRAM_API_BASE}/file/bot${bot.botToken}/${fileRes.file_path}`;
                    attachments.push({
                        url: stickerUrl,
                        name: `Sticker ${message.sticker.emoji || ''}`,
                        size: 0,
                        mimeType: 'image/webp',
                    });
                }
            } catch { /* silent */ }
        }

        // Get user avatar
        let avatarUrl = '';
        try {
            avatarUrl = await this.getUserAvatar(bot.botToken, from.id);
        } catch { /* silent */ }

        // Update bot active timestamp
        await telegramBotRepo.update(bot.id, { lastActiveAt: new Date() }).catch(() => {});

        // Route to Unified Conversation System
        await conversationService.handleIncomingTelegramMessage(
            workspaceId,
            telegramChatId,
            telegramUserId,
            senderName,
            username,
            avatarUrl,
            content || (attachments.length > 0 ? '[Đính kèm]' : ''),
            msgType,
            attachments,
            `tg_${message.message_id}`,
            bot.id,
            bot.botUsername,
            bot.botName,
        );
    }

    /**
     * Send message from Agent to customer on Telegram
     */
    async sendMessage(
        workspaceId: string,
        chatId: string | number,
        text: string,
        botId?: string,
        msgType: string = 'text',
        attachments?: any[]
    ) {
        // Find connected bot
        let bot;
        if (botId) {
            bot = await telegramBotRepo.findByIdForWorkspace(workspaceId, botId);
        }
        if (!bot) {
            const bots = await telegramBotRepo.findByWorkspaceId(workspaceId);
            bot = bots.find(b => b.status === 'active');
        }
        if (!bot) {
            throw new AppError('Không có Telegram Bot nào đang kết nối trong workspace', 400, 'NO_TELEGRAM_BOT');
        }

        const token = bot.botToken;
        const targetChatId = typeof chatId === 'string' && chatId.startsWith('tg_') ? chatId.replace(/^tg_/, '') : chatId;

        // 1. If image attachment exists
        if (msgType === 'image' && attachments && attachments.length > 0 && attachments[0]?.url) {
            return this.callTelegramApi(token, 'sendPhoto', {
                chat_id: targetChatId,
                photo: attachments[0].url,
                caption: text || undefined,
            });
        }

        // 2. If file attachment exists
        if (msgType === 'file' && attachments && attachments.length > 0 && attachments[0]?.url) {
            return this.callTelegramApi(token, 'sendDocument', {
                chat_id: targetChatId,
                document: attachments[0].url,
                caption: text || undefined,
            });
        }

        // 3. Regular text message
        return this.callTelegramApi(token, 'sendMessage', {
            chat_id: targetChatId,
            text: text || ' ',
        });
    }
}

export const telegramChatService = new TelegramService();
