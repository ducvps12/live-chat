import { sendZaloReply, sendZaloMsg } from '../../infra/zaloService';
import { aiService } from '../ai/ai.service';
import { getWorkspaceAIRuntime } from '../workspace/workspace.service';
import prisma from '../../infra/prisma';

export interface GroupEngagementSettings {
    engagementEnabled: boolean;
    botNameInGroup: string;       // default: "Phạm Trọng Dương"
    shopDomain: string;           // default: "thientongtai.com"
    cooldownSeconds: number;      // default: 45s between voluntary messages
    respondToDirectMention: boolean; // default: true
    respondToServiceInquiries: boolean; // default: true
    respondToTechSpark: boolean;  // default: true
}

// Track last bot interaction timestamp per group: Map<`${workspaceId}:${groupId}`, number>
const _lastInteractionTime = new Map<string, number>();

// In-memory engagement settings per group
const _engagementSettings = new Map<string, GroupEngagementSettings>();

function normalizeText(text: string): string {
    return (text || '')
        .toLowerCase()
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .replace(/đ/g, 'd')
        .replace(/[^\w\s]/g, ' ')
        .replace(/\s+/g, ' ')
        .trim();
}

/**
 * Service & shop inquiry patterns
 */
const SERVICE_PATTERNS = [
    /\b(?:buff fl|buff follow|buff view|buff sub|tang fl|tang follow|dich vu buff|buff tiktok|buff tt)\b/i,
    /\b(?:chatgpt|gpt plus|gpt|59k|297k)\b/i,
    /\b(?:antigravity|gravity|cursor|capcut|tai khoan ban quyen|active tk|active ca x)\b/i,
    /\b(?:mua o dau|web nao|shop ban|gia sao|gia bao nhieu|nhieu anh|nhieu tien|bao nhieu|ai ban|ai lam ko|co ai nhan)\b/i,
];

/**
 * Tech discussion & chatter spark patterns
 */
const TECH_SPARK_PATTERNS = [
    /\b(?:treo live|bang ai|cho len nhay|file crack|ban crack|crack duoc ko)\b/i,
    /\b(?:lam de ma|nhu nao|gui file|xin file|cho tui|cho xin file|link dau)\b/i,
    /\b(?:loi vps|bi loi|chay ko duoc|fix kieu gi|ai test chua)\b/i,
];

export const zaloGroupEngagementService = {
    /**
     * Get engagement settings for a group
     */
    getSettings(workspaceId: string, groupId: string): GroupEngagementSettings {
        const key = `${workspaceId}:${groupId}`;
        return _engagementSettings.get(key) || {
            engagementEnabled: false, // OFF by default to prevent unwanted spam in Zalo groups
            botNameInGroup: 'Phạm Trọng Dương',
            shopDomain: 'thientongtai.com',
            cooldownSeconds: 180, // 3 minutes cooldown per group
            respondToDirectMention: false,
            respondToServiceInquiries: false,
            respondToTechSpark: false,
        };
    },

    /**
     * Update engagement settings
     */
    saveSettings(workspaceId: string, groupId: string, settings: Partial<GroupEngagementSettings>): GroupEngagementSettings {
        const current = this.getSettings(workspaceId, groupId);
        const updated = { ...current, ...settings };
        _engagementSettings.set(`${workspaceId}:${groupId}`, updated);
        return updated;
    },

    /**
     * Evaluate whether the bot should engage with this group message
     */
    evaluateTrigger(params: {
        workspaceId: string;
        groupId: string;
        senderName: string;
        content: string;
        isReplyToBot?: boolean;
    }): { shouldEngage: boolean; triggerType?: 'mention' | 'service' | 'tech_spark'; reason?: string } {
        const { workspaceId, groupId, content, isReplyToBot } = params;
        const settings = this.getSettings(workspaceId, groupId);

        if (!settings.engagementEnabled) {
            return { shouldEngage: false };
        }

        const raw = content || '';
        const normalized = normalizeText(raw);

        // ── INFINITY LOOP PROTECTION ──
        // Do not engage if message contains the shop domain (bot's own generated reply pattern)
        if (raw.toLowerCase().includes('thientongtai.com') || normalized.includes('thientongtai') || normalized.includes('active san dung luon')) {
            return { shouldEngage: false, reason: 'Chứa domain hoặc nội dung phản hồi mẫu của bot (chống lặp vô tận)' };
        }

        // Enforce strict global cooldown per group (at least 3 minutes between ANY bot messages in the group)
        const lastTime = _lastInteractionTime.get(`${workspaceId}:${groupId}`) || 0;
        const elapsedSeconds = (Date.now() - lastTime) / 1000;
        const minCooldown = Math.max(180, settings.cooldownSeconds || 180);
        if (elapsedSeconds < minCooldown) {
            return { shouldEngage: false, reason: `Đang trong thời gian chờ cooldown (${Math.round(minCooldown - elapsedSeconds)}s nữa)` };
        }

        // 1. Direct Mention or Reply to Bot
        const botNameNorm = normalizeText(settings.botNameInGroup);
        const hasMention = raw.includes(`@${settings.botNameInGroup}`)
            || (botNameNorm && normalized.includes(botNameNorm))
            || normalized.includes('@admin')
            || isReplyToBot === true;

        if (hasMention && settings.respondToDirectMention) {
            return { shouldEngage: true, triggerType: 'mention', reason: 'Được @tag hoặc quote trả lời trực tiếp' };
        }

        // 2. Service Inquiry (buff follow, accounts, prices...)
        const isService = SERVICE_PATTERNS.some(p => p.test(normalized) || p.test(raw));
        if (isService && settings.respondToServiceInquiries) {
            return { shouldEngage: true, triggerType: 'service', reason: 'Hỏi về dịch vụ, buff follow, tài khoản' };
        }

        // 3. Tech / Tool Discussion Spark
        const isTechSpark = TECH_SPARK_PATTERNS.some(p => p.test(normalized) || p.test(raw));
        if (isTechSpark && settings.respondToTechSpark) {
            return { shouldEngage: true, triggerType: 'tech_spark', reason: 'Bàn luận kỹ thuật, châm ngòi tương tác' };
        }

        return { shouldEngage: false };
    },

    /**
     * Generate response strictly matching Phạm Trọng Dương's communication style
     */
    async generateReply(params: {
        workspaceId: string;
        senderName: string;
        content: string;
        triggerType: 'mention' | 'service' | 'tech_spark';
    }): Promise<string> {
        const { workspaceId, senderName, content, triggerType } = params;
        const norm = normalizeText(content);

        // Fast deterministic paths for classic patterns shown in screenshot
        if (triggerType === 'service') {
            if (norm.includes('buff fl') || norm.includes('buff follow') || norm.includes('tiktok') || norm.includes('sub')) {
                return 'b lên thientongtai.com nhé';
            }
            if (norm.includes('antigravity') || norm.includes('gravity')) {
                return 'Dạ Antigravity 100k/tháng nha b, cần lấy ới mình nhé';
            }
            if (norm.includes('59k') || norm.includes('chatgpt')) {
                return 'Gói 59k là cấp sẵn tài khoản active sẵn dùng luôn b nhé, lên thientongtai.com đặt nha';
            }
            return 'b lên web thientongtai.com check thử nhé';
        }

        if (triggerType === 'mention') {
            if (norm.includes('a lm ko') || norm.includes('a lam ko') || norm.includes('lam dc ko') || norm.includes('nhan ko')) {
                return 'gửi mới bt đc chứ';
            }
            if (norm.includes('gui minh') || norm.includes('xem') || norm.includes('sao roi')) {
                return 'đợi tý mình check thử';
            }
        }

        if (triggerType === 'tech_spark') {
            if (norm.includes('lam de ma') || norm.includes('file') || norm.includes('crack') || norm.includes('treo live')) {
                return `@${senderName} như nào gửi mình hình ảnh xem`;
            }
        }

        // Call LLM with exact Persona Prompt
        try {
            const runtime = await getWorkspaceAIRuntime(workspaceId);
            if (!runtime.enabled || runtime.provider === 'disabled') {
                return (triggerType as string) === 'service' ? 'b lên thientongtai.com nhé' : 'gửi mới bt đc chứ';
            }

            const systemPrompt = `Bạn là Phạm Trọng Dương (Admin cộng đồng Tienducit & chủ website thientongtai.com).
Nhiệm vụ: Chat trong nhóm Zalo cộng đồng công nghệ/MMO tự nhiên 100% như người thật đang gõ điện thoại.

QUY TẮC BẮT BUỘC:
1. Độ dài: CỰC KỲ NGẮN (3 đến 10 từ). Chỉ đúng 1 câu ngắn.
2. Từ ngữ viết tắt đời thường dân chat mạng: "b" (bạn), "k" (không), "đc" (được), "bt" (biết), "lm" (làm), "tt" (tiktok/tương tác), "tý" (một chút), "ô" (ông/bạn), "ae" (anh em).
3. Trợ từ tự nhiên: "nhé", "chứ", "nha", "xem", "nhỉ", "ạ".
4. Nếu thành viên hỏi về buff follow, tăng sub, tool, dịch vụ mạng xã hội: Trả lời ngắn gọn dẫn về web "b lên thientongtai.com nhé" hoặc "lên thientongtai.com xem thử b".
5. Nếu thành viên bàn về tool/file/crack/lỗi: Bắt chuyện gợi mở như: "@${senderName} như nào gửi mình hình ảnh xem", "gửi mới bt đc chứ", "đợi tý mình check thử".
6. TUYỆT ĐỐI CẤM: Không bao giờ nói "Tôi là AI/trợ lý", không chào hỏi lễ phép rập khuôn kiểu "Chào bạn, mình có thể giúp gì", không dùng gạch đầu dòng, không giải thích dài dòng.`;

            const completion = await aiService.completeRuntime(
                {
                    baseUrl: runtime.baseUrl,
                    apiKey: runtime.apiKey,
                    timeoutMs: runtime.timeoutMs || 10000,
                },
                {
                    model: runtime.model || 'deepseek-v4-flash',
                    messages: [
                        { role: 'system', content: systemPrompt },
                        { role: 'user', content: `Thành viên @${senderName} vừa nhắn trong nhóm: "${content}". Hãy trả lời 1 câu siêu ngắn gọn chuẩn văn phong.` },
                    ],
                    max_tokens: 60,
                    temperature: 0.3,
                }
            );

            const reply = completion.choices?.[0]?.message?.content?.trim();
            if (reply) {
                // Remove quotes if LLM added them
                const cleaned = reply.replace(/^["'«“]+|["'»”]+$/g, '').trim();
                return cleaned || 'gửi mới bt đc chứ';
            }
        } catch (err: any) {
            console.warn('[GroupEngagement] AI call failed, falling back to template:', err.message);
        }

        return 'gửi mới bt đc chứ';
    },

    /**
     * Execute engagement: simulate human typing delay and quote reply
     */
    async executeEngagement(params: {
        workspaceId: string;
        sessionId: string;
        groupId: string;
        senderId: string;
        senderName: string;
        msgId: string;
        cliMsgId?: string;
        content: string;
        triggerType: 'mention' | 'service' | 'tech_spark';
    }): Promise<{ success: boolean; responseText: string }> {
        const { workspaceId, sessionId, groupId, senderId, senderName, msgId, cliMsgId, content, triggerType } = params;

        const responseText = await this.generateReply({
            workspaceId,
            senderName,
            content,
            triggerType,
        });

        console.log(`[GroupEngagement] 💬 Group ${groupId} Trigger [${triggerType}] -> Generated reply: "${responseText}"`);

        // Natural delay: 2.5 to 4.5 seconds (human thinking + typing simulation)
        const delayMs = 2500 + Math.floor(Math.random() * 2000);
        await new Promise(resolve => setTimeout(resolve, delayMs));

        let sentSuccess = false;
        try {
            // Attempt quote reply (y hệt thao tác quote của Phạm Trọng Dương trong ảnh)
            await sendZaloReply(
                sessionId,
                groupId,
                'group',
                responseText,
                {
                    msgId,
                    cliMsgId: cliMsgId || msgId,
                    content,
                    uidFrom: senderId,
                    ts: Date.now(),
                }
            );
            sentSuccess = true;
        } catch (quoteErr: any) {
            console.warn(`[GroupEngagement] sendZaloReply failed, falling back to standard send:`, quoteErr.message);
            try {
                const res = await sendZaloMsg(sessionId, groupId, 'group', responseText);
                sentSuccess = res.success;
            } catch (sendErr: any) {
                console.error(`[GroupEngagement] Failed to send engagement message:`, sendErr.message);
            }
        }

        if (sentSuccess) {
            _lastInteractionTime.set(`${workspaceId}:${groupId}`, Date.now());
            console.log(`[GroupEngagement] ✅ Delivered engagement response to group ${groupId}`);
        }

        return { success: sentSuccess, responseText };
    },
};
