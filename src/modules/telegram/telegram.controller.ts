import { Request, Response } from 'express';
import asyncHandler from 'express-async-handler';
import { telegramChatService } from './telegram.service';
import { AppError } from '../../middlewares/errorHandler';

export const telegramController = {
    // ── Workspace-authenticated endpoints ──

    getBots: asyncHandler(async (req: Request, res: Response) => {
        const workspaceId = req.params.workspaceId as string;
        const bots = await telegramChatService.getBots(workspaceId);
        res.status(200).json({ success: true, data: bots });
    }),

    connectBot: asyncHandler(async (req: Request, res: Response) => {
        const workspaceId = req.params.workspaceId as string;
        const { botToken } = req.body;
        if (!botToken || typeof botToken !== 'string') {
            throw new AppError('botToken là bắt buộc', 400, 'VALIDATION_ERROR');
        }
        const result = await telegramChatService.connectBot(workspaceId, botToken);
        res.status(200).json({ success: true, data: result });
    }),

    disconnectBot: asyncHandler(async (req: Request, res: Response) => {
        const workspaceId = req.params.workspaceId as string;
        const botDbId = req.params.botDbId as string;
        const result = await telegramChatService.disconnectBot(workspaceId, botDbId);
        res.status(200).json({ success: true, data: result });
    }),

    testBotToken: asyncHandler(async (req: Request, res: Response) => {
        const { botToken } = req.body;
        if (!botToken || typeof botToken !== 'string') {
            throw new AppError('botToken là bắt buộc', 400, 'VALIDATION_ERROR');
        }
        const botInfo = await telegramChatService.getBotInfo(botToken);
        res.status(200).json({ success: true, data: botInfo });
    }),

    // ── Public Webhook Endpoint (Telegram API -> NemarkChat) ──

    handleWebhook: asyncHandler(async (req: Request, res: Response) => {
        const botId = req.params.botId as string;
        const secretTokenHeader = req.headers['x-telegram-bot-api-secret-token'] as string | undefined;

        // Acknowledge Telegram immediately (Telegram expects 200 OK fast)
        res.status(200).json({ ok: true });

        // Process message asynchronously
        try {
            await telegramChatService.handleWebhook(botId, req.body, secretTokenHeader);
        } catch (error: any) {
            console.error(`[TelegramController] Error processing webhook for bot ${botId}:`, error);
        }
    }),
};
