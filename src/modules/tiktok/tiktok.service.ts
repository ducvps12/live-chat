import { conversationRepo } from '../conversation/repos/conversation.repo';
import { conversationService } from '../conversation/conversation.service';
import { messageRepo } from '../conversation/repos/message.repo';
import { emitToWorkspace } from '../../infra/socket';
import prisma from '../../infra/prisma';
import crypto from 'crypto';

export interface TikTokConnectedAccount {
    workspaceId: string;
    username: string;
    displayName: string;
    avatarUrl?: string;
    unreadCount: number;
    lastSeenAt: Date;
    isOnline: boolean;
    autoReplyEnabled: boolean;
}

export interface TikTokOutboundJob {
    id: string;
    workspaceId: string;
    conversationId: string;
    recipientUsername: string;
    recipientName?: string;
    content: string;
    createdAt: number;
    status: 'pending' | 'sent' | 'failed';
    retries: number;
}

export interface TikTokIncomingPayload {
    senderUsername: string;
    senderName: string;
    avatarUrl?: string;
    content: string;
    clientMessageId?: string;
    timestamp?: number;
    isFromSelf?: boolean;
}

class TikTokService {
    private accounts = new Map<string, TikTokConnectedAccount>();
    private outboundQueues = new Map<string, TikTokOutboundJob[]>();
    private recentDedupe = new Map<string, number>();

    /**
     * Heartbeat from the Chrome Extension to register or keep alive the connection
     */
    registerHeartbeat(workspaceId: string, info: {
        username: string;
        displayName?: string;
        avatarUrl?: string;
        unreadCount?: number;
    }): TikTokConnectedAccount {
        const existing = this.accounts.get(workspaceId);
        const account: TikTokConnectedAccount = {
            workspaceId,
            username: info.username.startsWith('@') ? info.username : `@${info.username}`,
            displayName: info.displayName || info.username,
            avatarUrl: info.avatarUrl || existing?.avatarUrl,
            unreadCount: typeof info.unreadCount === 'number' ? info.unreadCount : (existing?.unreadCount || 0),
            lastSeenAt: new Date(),
            isOnline: true,
            autoReplyEnabled: existing ? existing.autoReplyEnabled : true,
        };

        this.accounts.set(workspaceId, account);
        emitToWorkspace(workspaceId, 'tiktok:status_changed', account);
        return account;
    }

    /**
     * Get the status of TikTok integration for a workspace
     */
    getStatus(workspaceId: string): TikTokConnectedAccount {
        const acc = this.accounts.get(workspaceId);
        if (!acc) {
            return {
                workspaceId,
                username: '',
                displayName: '',
                unreadCount: 0,
                lastSeenAt: new Date(0),
                isOnline: false,
                autoReplyEnabled: true,
            };
        }

        // Check if offline (no heartbeat in last 60 seconds)
        const isOnline = Date.now() - acc.lastSeenAt.getTime() < 60_000;
        return {
            ...acc,
            isOnline,
        };
    }

    /**
     * Update configuration (e.g. toggle AI auto reply)
     */
    updateSettings(workspaceId: string, settings: { autoReplyEnabled?: boolean }) {
        const acc = this.getStatus(workspaceId);
        if (typeof settings.autoReplyEnabled === 'boolean') {
            acc.autoReplyEnabled = settings.autoReplyEnabled;
        }
        this.accounts.set(workspaceId, acc);
        emitToWorkspace(workspaceId, 'tiktok:status_changed', acc);
        return acc;
    }

    /**
     * Handle incoming message detected by Chrome Extension on tiktok.com/messages
     */
    async handleIncomingMessage(workspaceId: string, payload: TikTokIncomingPayload) {
        const {
            senderUsername,
            senderName,
            avatarUrl,
            content,
            clientMessageId,
            isFromSelf,
        } = payload;

        if (!content || !content.trim()) return null;
        if (!senderUsername) return null;

        // Deduplication hash within 10 seconds
        const cleanContent = content.trim();
        const dedupeKey = `${workspaceId}:${senderUsername}:${cleanContent}:${isFromSelf ? 'self' : 'visitor'}`;
        const lastSeen = this.recentDedupe.get(dedupeKey);
        if (lastSeen && Date.now() - lastSeen < 8_000) {
            return null; // Ignore duplicate within 8 seconds
        }
        this.recentDedupe.set(dedupeKey, Date.now());

        // Cleanup old dedupe entries occasionally
        if (this.recentDedupe.size > 2000) {
            const now = Date.now();
            for (const [k, time] of Array.from(this.recentDedupe.entries())) {
                if (now - time > 60_000) this.recentDedupe.delete(k);
            }
        }

        // 1. Find default widget for this workspace to associate conversation
        let widget = await prisma.widget.findFirst({
            where: { workspaceId, isActive: true },
            orderBy: { createdAt: 'asc' },
        });

        if (!widget) {
            widget = await prisma.widget.create({
                data: {
                    workspaceId,
                    name: 'TikTok Integration Widget',
                    config: {},
                    isActive: true,
                },
            });
        }

        const normalizedUsername = senderUsername.startsWith('@') ? senderUsername : `@${senderUsername}`;
        const visitorId = `tiktok_${normalizedUsername.replace('@', '')}`;

        // 2. Find or create conversation
        let conversation = await conversationRepo.findLatestByVisitor(visitorId, widget.id);

        if (!conversation) {
            conversation = await conversationRepo.create({
                workspaceId,
                widgetId: widget.id,
                visitorId,
                visitorInfo: {
                    name: senderName || normalizedUsername,
                    avatar: avatarUrl || undefined,
                    username: normalizedUsername,
                    channel: 'tiktok',
                },
                channel: 'tiktok',
                status: 'open',
                metadata: {
                    channel: 'tiktok',
                    tiktokUsername: normalizedUsername,
                    tiktokSenderName: senderName || normalizedUsername,
                    autoReplyEnabled: true,
                    aiMode: 'auto',
                },
            } as any);
        } else {
            // Update metadata if needed
            const meta = (conversation.metadata as any) || {};
            if (meta.channel !== 'tiktok' || !meta.tiktokUsername) {
                await conversationRepo.updateMetadata(conversation.id, {
                    ...meta,
                    channel: 'tiktok',
                    tiktokUsername: normalizedUsername,
                    tiktokSenderName: senderName || normalizedUsername,
                });
            }
        }

        const senderType = isFromSelf ? 'agent' : 'visitor';
        const senderId = isFromSelf ? 'agent_tiktok' : visitorId;
        const finalSenderName = isFromSelf ? 'Bạn' : (senderName || normalizedUsername);

        // 3. Add message to conversation (This will trigger AI auto-reply if senderType === 'visitor')
        const message = await conversationService.addMessage(
            conversation.id,
            { type: senderType, id: senderId, name: finalSenderName },
            cleanContent,
            'text',
            undefined,
            clientMessageId || `tt_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
        );

        return { conversation, message };
    }

    /**
     * Enqueue an outbound message to be sent via the Chrome Extension to TikTok
     */
    enqueueOutboundMessage(params: {
        workspaceId: string;
        conversationId: string;
        recipientUsername: string;
        recipientName?: string;
        content: string;
    }): TikTokOutboundJob {
        const { workspaceId, conversationId, recipientUsername, recipientName, content } = params;

        const queue = this.outboundQueues.get(workspaceId) || [];
        const job: TikTokOutboundJob = {
            id: `tt_job_${crypto.randomUUID()}`,
            workspaceId,
            conversationId,
            recipientUsername: recipientUsername.startsWith('@') ? recipientUsername : `@${recipientUsername}`,
            recipientName,
            content,
            createdAt: Date.now(),
            status: 'pending',
            retries: 0,
        };

        queue.push(job);
        this.outboundQueues.set(workspaceId, queue);

        // Notify extension via realtime workspace room
        emitToWorkspace(workspaceId, 'tiktok:outbound_queued', job);
        console.log(`[TikTokService] Outbound job queued for ${job.recipientUsername}: "${job.content.slice(0, 40)}..."`);
        return job;
    }

    /**
     * Get pending outbound jobs for the extension to type and send
     */
    getPendingOutboundJobs(workspaceId: string): TikTokOutboundJob[] {
        const queue = this.outboundQueues.get(workspaceId) || [];
        const pending = queue.filter(job => job.status === 'pending');
        return pending;
    }

    /**
     * Acknowledge that an outbound job has been successfully typed & sent by the extension
     */
    ackOutboundJob(workspaceId: string, jobId: string, success: boolean, error?: string): boolean {
        const queue = this.outboundQueues.get(workspaceId) || [];
        const job = queue.find(j => j.id === jobId);
        if (!job) return false;

        if (success) {
            job.status = 'sent';
            // Prune sent jobs keeping last 50
            const updated = queue.filter(j => j.status === 'pending' || (Date.now() - j.createdAt < 300_000));
            this.outboundQueues.set(workspaceId, updated);
            emitToWorkspace(workspaceId, 'tiktok:outbound_sent', { jobId, conversationId: job.conversationId });
            return true;
        } else {
            job.retries += 1;
            if (job.retries > 3) {
                job.status = 'failed';
            }
            console.error(`[TikTokService] Job ${jobId} delivery failed: ${error}`);
            return false;
        }
    }
}

export const tiktokService = new TikTokService();
