import { deleteZaloMessage, removeZaloGroupMember, sendZaloMsg } from '../../infra/zaloService';
import { emitToWorkspace } from '../../infra/socket';

export interface GroupSpamCheckResult {
    isSpam: boolean;
    category?: 'gambling' | 'telegram_spam' | 'fraud_job' | 'nsfw' | 'flood' | 'custom_banned';
    reason?: string;
    actionTaken?: 'deleted' | 'kicked' | 'warned' | 'logged';
}

export interface GroupAuditLogEntry {
    id: string;
    workspaceId: string;
    groupId: string;
    groupName: string;
    senderId: string;
    senderName: string;
    content: string;
    category: string;
    actionTaken: string;
    timestamp: Date;
}

export interface GroupModerationSettings {
    antiSpamEnabled: boolean;
    autoDeleteSpam: boolean;
    autoKickSpammers: boolean;
    antiFloodEnabled: boolean;
    customBannedKeywords: string[];
    exemptUserIds: string[];
}

// In-memory audit log store (persists latest 500 events per workspace)
const _auditLogs = new Map<string, GroupAuditLogEntry[]>();

// In-memory flood tracking: Map<`${workspaceId}:${groupId}:${senderId}`, Array<{ text: string, ts: number }>>
const _floodTracker = new Map<string, Array<{ text: string; ts: number }>>();

// Group moderation settings per groupId: Map<`${workspaceId}:${groupId}`, GroupModerationSettings>
const _groupSettings = new Map<string, GroupModerationSettings>();

/**
 * Remove Vietnamese accents and normalize for strict regex matching
 */
function normalizeText(text: string): string {
    return (text || '')
        .toLowerCase()
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .replace(/đ/g, 'd')
        .replace(/[^\w\s./:]/g, ' ')
        .replace(/\s+/g, ' ')
        .trim();
}

/**
 * Spam detection patterns
 */
const GAMBLING_PATTERNS = [
    /\b(?:tai xiu|taixiu|sunwin|go88|kubet|thabet|nohu|no hu|keo bong|da ga|bau cua|xoc dia|baccarat|nhà cái|nha cai|game bai|link nhan code|ve bo|com gao)\b/i,
    /\b(?:cược|ca cuoc|danh bai doi thuong|slot game|quay hu|nohu68|choi ngay nhan thuong)\b/i,
];

const TELEGRAM_SPAM_PATTERNS = [
    /(?:t\.me\/|telegram\.me\/|telegram\.org\/)/i,
    /\b(?:keo mem tele|nhom kin tele|link tele|vao nhom tele|tele\s*:\s*@?\w+|nhan tai lieu tele|room tele|box tele)\b/i,
];

const FRAUD_JOB_PATTERNS = [
    /\b(?:viec nhe luong cao|hoa hong ngay|kiem 500k|kiem 1tr|nap tien nhan hoa hong|xem video kiem tien|tuyen ctv online nhan tien trong ngay)\b/i,
    /\b(?:dau tu sinh loi|lai suat ngay|thu mua tai khoan|thue sim xac minh|thue sim rac|nhan tien trai nghiem)\b/i,
];

const NSFW_PATTERNS = [
    /\b(?:link sex|clip nong|gai goi|chan rau|phim 18\+|sex link|show hang|live show 18)\b/i,
];

export const zaloGroupModerationService = {
    /**
     * Get settings for a specific group
     */
    getSettings(workspaceId: string, groupId: string): GroupModerationSettings {
        const key = `${workspaceId}:${groupId}`;
        return _groupSettings.get(key) || {
            antiSpamEnabled: false, // OFF by default — never auto-moderate Zalo groups unless explicitly configured
            autoDeleteSpam: false,  // OFF by default — never automatically delete/recall member messages
            autoKickSpammers: false, // OFF by default — never kick members automatically
            antiFloodEnabled: false, // OFF by default — prevent false-positive flood penalties
            customBannedKeywords: [],
            exemptUserIds: [],
        };
    },

    /**
     * Save settings for a specific group
     */
    saveSettings(workspaceId: string, groupId: string, settings: Partial<GroupModerationSettings>): GroupModerationSettings {
        const current = this.getSettings(workspaceId, groupId);
        const updated = { ...current, ...settings };
        _groupSettings.set(`${workspaceId}:${groupId}`, updated);
        return updated;
    },

    /**
     * Check if a message is spam and moderate if necessary
     */
    async auditAndModerateMessage(params: {
        workspaceId: string;
        sessionId: string;
        groupId: string;
        groupName: string;
        senderId: string;
        senderName: string;
        msgId: string;
        cliMsgId?: string;
        content: string;
    }): Promise<GroupSpamCheckResult> {
        const {
            workspaceId,
            sessionId,
            groupId,
            groupName,
            senderId,
            senderName,
            msgId,
            cliMsgId,
            content,
        } = params;

        const settings = this.getSettings(workspaceId, groupId);
        if (!settings.antiSpamEnabled) {
            return { isSpam: false };
        }

        // Exempt list (admins, moderators or whitelisted members)
        if (settings.exemptUserIds.includes(senderId)) {
            return { isSpam: false };
        }

        const normalized = normalizeText(content);
        const rawLower = (content || '').toLowerCase();

        let category: GroupSpamCheckResult['category'];
        let reason = '';
        let isSevere = false;

        // 1. Check Gambling / Betting
        if (GAMBLING_PATTERNS.some(p => p.test(normalized) || p.test(rawLower))) {
            category = 'gambling';
            reason = 'Phát hiện quảng cáo cờ bạc, cá cược, tài xỉu';
            isSevere = true;
        }

        // 2. Check Telegram Invite Spam
        else if (TELEGRAM_SPAM_PATTERNS.some(p => p.test(normalized) || p.test(rawLower))) {
            category = 'telegram_spam';
            reason = 'Phát hiện link/kéo nhóm Telegram không được phép';
            isSevere = true;
        }

        // 3. Check Fraud / Job Scam
        else if (FRAUD_JOB_PATTERNS.some(p => p.test(normalized) || p.test(rawLower))) {
            category = 'fraud_job';
            reason = 'Phát hiện nội dung lừa đảo việc làm / tài chính ảo';
            isSevere = true;
        }

        // 4. Check NSFW
        else if (NSFW_PATTERNS.some(p => p.test(normalized) || p.test(rawLower))) {
            category = 'nsfw';
            reason = 'Phát hiện nội dung nhạy cảm / đồi trụy';
            isSevere = true;
        }

        // 5. Check Custom Banned Keywords
        else if (settings.customBannedKeywords.some(kw => normalized.includes(normalizeText(kw)))) {
            category = 'custom_banned';
            reason = 'Chứa từ khóa bị cấm trong cấu hình nhóm';
            isSevere = false;
        }

        // 6. Check Anti-Flood
        else if (settings.antiFloodEnabled) {
            const floodKey = `${workspaceId}:${groupId}:${senderId}`;
            const now = Date.now();
            const history = (_floodTracker.get(floodKey) || []).filter(item => now - item.ts < 10_000);
            
            history.push({ text: normalized, ts: now });
            _floodTracker.set(floodKey, history);

            // If 4+ messages within 10s or 3 identical messages within 5s
            const recentIdentical = history.filter(item => item.text === normalized && now - item.ts < 5000);
            if (history.length >= 4 || recentIdentical.length >= 3) {
                category = 'flood';
                reason = 'Gửi tin nhắn spam dồn dập (Flood)';
                isSevere = false;
            }
        }

        if (!category) {
            return { isSpam: false };
        }

        console.warn(`[GroupShield] 🚨 SPAM DETECTED in group ${groupId} (${groupName}) by ${senderName} (${senderId}): [${category}] "${content}"`);

        let actionTaken: GroupSpamCheckResult['actionTaken'] = 'logged';

        // 1. Auto Delete Spam Message on Zalo
        if (settings.autoDeleteSpam && sessionId) {
            try {
                const approxCliMsgId = cliMsgId || msgId;
                await deleteZaloMessage(sessionId, msgId, approxCliMsgId, senderId, groupId, 'group', false);
                actionTaken = 'deleted';
                console.log(`[GroupShield] 🗑️ Deleted spam message ${msgId} in group ${groupId}`);
            } catch (err: any) {
                console.error(`[GroupShield] Failed to delete spam message:`, err.message);
            }
        }

        // 2. Auto Kick Spammer if severe or configured
        if (settings.autoKickSpammers && isSevere && sessionId) {
            try {
                const kickRes = await removeZaloGroupMember(sessionId, groupId, senderId);
                if (kickRes.success) {
                    actionTaken = 'kicked';
                    console.log(`[GroupShield] 👢 Kicked spammer ${senderId} from group ${groupId}`);
                }
            } catch (err: any) {
                console.error(`[GroupShield] Failed to kick spammer:`, err.message);
            }
        }

        // 3. Send a brief, crisp notification to group
        if (actionTaken === 'kicked' || actionTaken === 'deleted') {
            try {
                const alertMsg = actionTaken === 'kicked'
                    ? `⚠️ [Quản trị nhóm] Đã mời thành viên ${senderName} ra khỏi nhóm và thu hồi tin nhắn do vi phạm quy định (Spam/Lừa đảo/Quảng cáo cấm).`
                    : `⚠️ [Quản trị nhóm] Đã thu hồi tin nhắn của ${senderName} do vi phạm quy định nhóm (${reason}).`;
                await sendZaloMsg(sessionId, groupId, 'group', alertMsg);
            } catch { /* ignore notification failure */ }
        }

        // 4. Save to Audit Log
        const logEntry: GroupAuditLogEntry = {
            id: `audit_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
            workspaceId,
            groupId,
            groupName,
            senderId,
            senderName,
            content,
            category,
            actionTaken,
            timestamp: new Date(),
        };

        const list = _auditLogs.get(workspaceId) || [];
        list.unshift(logEntry);
        if (list.length > 500) list.pop();
        _auditLogs.set(workspaceId, list);

        // 5. Emit real-time socket alert to CRM dashboard
        try {
            emitToWorkspace(workspaceId, 'zalo:group_spam_blocked', {
                log: logEntry,
                stats: this.getGroupStats(workspaceId, groupId),
            });
        } catch { /* silent */ }

        return {
            isSpam: true,
            category,
            reason,
            actionTaken,
        };
    },

    /**
     * Get audit logs for a workspace (optional filter by groupId)
     */
    getAuditLogs(workspaceId: string, groupId?: string, limit = 50): GroupAuditLogEntry[] {
        const list = _auditLogs.get(workspaceId) || [];
        if (groupId) {
            return list.filter(item => item.groupId === groupId).slice(0, limit);
        }
        return list.slice(0, limit);
    },

    /**
     * Get summary stats for a group
     */
    getGroupStats(workspaceId: string, groupId: string) {
        const list = (_auditLogs.get(workspaceId) || []).filter(item => item.groupId === groupId);
        return {
            totalSpamBlocked: list.length,
            deletedCount: list.filter(i => i.actionTaken === 'deleted' || i.actionTaken === 'kicked').length,
            kickedCount: list.filter(i => i.actionTaken === 'kicked').length,
            lastIncidentAt: list[0]?.timestamp || null,
        };
    },
};
