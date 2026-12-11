import { Request, Response } from 'express';
import asyncHandler from 'express-async-handler';
import { tiktokService } from './tiktok.service';

export const tiktokController = {
    heartbeat: asyncHandler(async (req: Request, res: Response) => {
        const workspaceId = String(req.params.workspaceId);
        const { username, displayName, avatarUrl, unreadCount } = req.body;

        if (!username) {
            res.status(400).json({ success: false, error: 'username is required' });
            return;
        }

        const account = tiktokService.registerHeartbeat(workspaceId, {
            username,
            displayName,
            avatarUrl,
            unreadCount,
        });

        res.status(200).json({ success: true, data: account });
    }),

    pushEvent: asyncHandler(async (req: Request, res: Response) => {
        const workspaceId = String(req.params.workspaceId);
        const { senderUsername, senderName, avatarUrl, content, clientMessageId, isFromSelf } = req.body;

        if (!content || !senderUsername) {
            res.status(400).json({ success: false, error: 'content and senderUsername are required' });
            return;
        }

        const result = await tiktokService.handleIncomingMessage(workspaceId, {
            senderUsername,
            senderName: senderName || senderUsername,
            avatarUrl,
            content,
            clientMessageId,
            isFromSelf: Boolean(isFromSelf),
        });

        res.status(200).json({ success: true, data: result });
    }),

    getPendingOutbound: asyncHandler(async (req: Request, res: Response) => {
        const workspaceId = String(req.params.workspaceId);
        const jobs = tiktokService.getPendingOutboundJobs(workspaceId);
        res.status(200).json({ success: true, data: jobs });
    }),

    ackOutbound: asyncHandler(async (req: Request, res: Response) => {
        const workspaceId = String(req.params.workspaceId);
        const { jobId, success, error } = req.body;

        if (!jobId) {
            res.status(400).json({ success: false, error: 'jobId is required' });
            return;
        }

        const acked = tiktokService.ackOutboundJob(workspaceId, jobId, success !== false, error);
        res.status(200).json({ success: true, data: { acknowledged: acked } });
    }),

    getStatus: asyncHandler(async (req: Request, res: Response) => {
        const workspaceId = String(req.params.workspaceId);
        const status = tiktokService.getStatus(workspaceId);
        res.status(200).json({ success: true, data: status });
    }),

    updateSettings: asyncHandler(async (req: Request, res: Response) => {
        const workspaceId = String(req.params.workspaceId);
        const { autoReplyEnabled } = req.body;
        const updated = tiktokService.updateSettings(workspaceId, { autoReplyEnabled });
        res.status(200).json({ success: true, data: updated });
    }),

    simulate: asyncHandler(async (req: Request, res: Response) => {
        const workspaceId = String(req.params.workspaceId);
        const { content, senderUsername, senderName } = req.body;

        if (!content) {
            res.status(400).json({ success: false, error: 'content is required' });
            return;
        }

        const result = await tiktokService.handleIncomingMessage(workspaceId, {
            senderUsername: senderUsername || '@test_khach_hang',
            senderName: senderName || 'Khách hàng TikTok Test',
            content,
            isFromSelf: false,
        });

        res.status(200).json({ success: true, data: result });
    }),
};
