import { Router } from 'express';
import { telegramController } from './telegram.controller';
import { requireAuth } from '../../middlewares/auth.middleware';
import { scopeCheck } from '../../middlewares/scopeCheck';

// Public routes (Telegram Webhook)
export const telegramPublicRoutes = Router();
telegramPublicRoutes.post('/webhook/:botId', telegramController.handleWebhook);

// Workspace-scoped routes (Management)
export const telegramRoutes = Router({ mergeParams: true });
telegramRoutes.use(requireAuth, scopeCheck);

telegramRoutes.get('/bots', telegramController.getBots);
telegramRoutes.post('/connect', telegramController.connectBot);
telegramRoutes.delete('/bots/:botDbId', telegramController.disconnectBot);
telegramRoutes.post('/test', telegramController.testBotToken);
