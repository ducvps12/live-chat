import { Request, Response, NextFunction } from 'express';
import { knowledgeService } from './knowledge.service';
import expressAsyncHandler from 'express-async-handler';

export const knowledgeController = {
    /** POST /:workspaceId/knowledge/import-text */
    importFromText: expressAsyncHandler(async (req: Request, res: Response) => {
        const { workspaceId } = req.params;
        const { topic, text } = req.body;
        if (typeof topic !== 'string' || typeof text !== 'string') {
            res.status(400).json({ success: false, message: 'Chủ đề và nội dung là bắt buộc' });
            return;
        }
        const result = await knowledgeService.importPlainText(workspaceId as string, topic, text);
        res.status(201).json({ success: true, data: result });
    }),

    /** POST /:workspaceId/knowledge/import-url */
    importFromUrl: expressAsyncHandler(async (req: Request, res: Response) => {
        const { workspaceId } = req.params;
        const { url, topic } = req.body;
        if (typeof url !== 'string' || !url.trim()) {
            res.status(400).json({ success: false, message: 'URL là bắt buộc' });
            return;
        }
        const result = await knowledgeService.importFromWebsite(
            workspaceId as string,
            url.trim(),
            typeof topic === 'string' ? topic.trim() : undefined,
        );
        res.status(201).json({ success: true, data: result });
    }),

    /**
     * POST /:workspaceId/knowledge/sync
     * Sync from Google Sheets URL
     */
    syncFromSheet: expressAsyncHandler(async (req: Request, res: Response) => {
        const { workspaceId } = req.params;
        const { sheetUrl } = req.body;

        if (!sheetUrl) {
            res.status(400).json({ success: false, message: 'sheetUrl là bắt buộc' });
            return;
        }

        const result = await knowledgeService.syncFromGoogleSheets(workspaceId as string, sheetUrl);
        res.json({ success: true, data: result });
    }),

    /**
     * GET /:workspaceId/knowledge
     * List all entries (with optional product filter)
     */
    getAll: expressAsyncHandler(async (req: Request, res: Response) => {
        const { workspaceId } = req.params;
        const { product } = req.query;
        const entries = await knowledgeService.getAll(workspaceId as string, {
            product: product as string | undefined,
        });
        res.json({ success: true, data: entries });
    }),

    /**
     * GET /:workspaceId/knowledge/search?q=...
     * Search entries
     */
    search: expressAsyncHandler(async (req: Request, res: Response) => {
        const { workspaceId } = req.params;
        const { q, limit } = req.query;

        if (!q || (q as string).length < 2) {
            res.json({ success: true, data: [] });
            return;
        }

        const results = await knowledgeService.search(
            workspaceId as string,
            q as string,
            limit ? parseInt(limit as string) : 5,
        );
        res.json({ success: true, data: results });
    }),

    /**
     * GET /:workspaceId/knowledge/suggest?message=...
     * Smart suggest based on customer message
     */
    suggest: expressAsyncHandler(async (req: Request, res: Response) => {
        const { workspaceId } = req.params;
        const { message } = req.query;

        const suggestions = await knowledgeService.smartSuggest(
            workspaceId as string,
            (message as string) || '',
        );
        res.json({ success: true, data: suggestions });
    }),

    /**
     * GET /:workspaceId/knowledge/products
     * Get distinct product categories
     */
    getProducts: expressAsyncHandler(async (req: Request, res: Response) => {
        const { workspaceId } = req.params;
        const products = await knowledgeService.getProducts(workspaceId as string);
        res.json({ success: true, data: products });
    }),

    /**
     * GET /:workspaceId/knowledge/stats
     * Get knowledge base stats
     */
    getStats: expressAsyncHandler(async (req: Request, res: Response) => {
        const { workspaceId } = req.params;
        const stats = await knowledgeService.getStats(workspaceId as string);
        res.json({ success: true, data: stats });
    }),

    /**
     * POST /:workspaceId/knowledge
     * Create manual entry
     */
    create: expressAsyncHandler(async (req: Request, res: Response) => {
        const { workspaceId } = req.params;
        const { product, question, answer, upsaleText } = req.body;

        if (!product || !question || !answer) {
            res.status(400).json({ success: false, message: 'product, question, answer là bắt buộc' });
            return;
        }

        const entry = await knowledgeService.create(workspaceId as string, { product, question, answer, upsaleText });
        res.status(201).json({ success: true, data: entry });
    }),

    /**
     * PUT /:workspaceId/knowledge/:id
     * Update entry
     */
    update: expressAsyncHandler(async (req: Request, res: Response) => {
        const { workspaceId } = req.params;
        const { id } = req.params;
        const { product, question, answer, upsaleText } = req.body;
        const entry = await knowledgeService.update(workspaceId as string, id as string, { product, question, answer, upsaleText });
        res.json({ success: true, data: entry });
    }),

    /**
     * POST /:workspaceId/knowledge/mine-history
     * Mine knowledge from chat history
     */
    mineHistory: expressAsyncHandler(async (req: Request, res: Response) => {
        const { workspaceId } = req.params;
        const limit = req.body.limit ? Number(req.body.limit) : 40;
        const { knowledgeMinerService } = await import('./knowledge-miner.service');
        const result = await knowledgeMinerService.mineFromChatHistory(workspaceId as string, limit);
        res.json({ success: true, data: result });
    }),

    /**
     * DELETE /:workspaceId/knowledge/:id
     * Delete entry
     */
    remove: expressAsyncHandler(async (req: Request, res: Response) => {
        const { workspaceId } = req.params;
        const { id } = req.params;
        await knowledgeService.remove(workspaceId as string, id as string);
        res.json({ success: true, message: 'Đã xóa' });
    }),
};
