import { Request, Response, NextFunction } from 'express';
import { supportTaskService } from './support-task.service';

export const supportTaskController = {
    async listTasks(req: Request, res: Response, Next: NextFunction) {
        try {
            const { workspaceId } = req.params;
            const { status, priority, category, channel, assignedToId, search, page, limit } = req.query;

            const result = await supportTaskService.listTasks(workspaceId, {
                status: status as any,
                priority: priority as any,
                category: category as any,
                channel: channel as any,
                assignedToId: assignedToId as any,
                search: search as string,
                page: page ? Number(page) : 1,
                limit: limit ? Number(limit) : 50,
            });

            return res.json({ success: true, data: result });
        } catch (err) {
            Next(err);
        }
    },

    async getStats(req: Request, res: Response, Next: NextFunction) {
        try {
            const { workspaceId } = req.params;
            const stats = await supportTaskService.getStats(workspaceId);
            return res.json({ success: true, data: stats });
        } catch (err) {
            Next(err);
        }
    },

    async getTaskById(req: Request, res: Response, Next: NextFunction) {
        try {
            const { workspaceId, id } = req.params;
            const task = await supportTaskService.getTaskById(workspaceId, id);
            return res.json({ success: true, data: task });
        } catch (err) {
            Next(err);
        }
    },

    async createTask(req: Request, res: Response, Next: NextFunction) {
        try {
            const { workspaceId } = req.params;
            const user = (req as any).user;
            const task = await supportTaskService.createTask(workspaceId, {
                ...req.body,
                createdById: user?.id,
                createdByType: 'manual',
            });
            return res.status(201).json({ success: true, data: task });
        } catch (err) {
            Next(err);
        }
    },

    async updateTask(req: Request, res: Response, Next: NextFunction) {
        try {
            const { workspaceId, id } = req.params;
            const task = await supportTaskService.updateTask(workspaceId, id, req.body);
            return res.json({ success: true, data: task });
        } catch (err) {
            Next(err);
        }
    },

    async deleteTask(req: Request, res: Response, Next: NextFunction) {
        try {
            const { workspaceId, id } = req.params;
            await supportTaskService.deleteTask(workspaceId, id);
            return res.json({ success: true, message: 'Đã xóa công việc' });
        } catch (err) {
            Next(err);
        }
    },

    async extractFromConversation(req: Request, res: Response, Next: NextFunction) {
        try {
            const { workspaceId, conversationId } = req.params;
            const task = await supportTaskService.extractTaskFromConversation(workspaceId, conversationId);
            return res.json({ success: true, data: task });
        } catch (err) {
            Next(err);
        }
    },

    async generateShiftSummary(req: Request, res: Response, Next: NextFunction) {
        try {
            const { workspaceId } = req.params;
            const summary = await supportTaskService.generateShiftSummary(workspaceId);
            return res.json({ success: true, data: summary });
        } catch (err) {
            Next(err);
        }
    },
};
