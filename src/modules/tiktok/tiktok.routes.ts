import { Router } from 'express';
import { tiktokController } from './tiktok.controller';

const router = Router({ mergeParams: true });

// ── Extension Bridge Endpoints (Heartbeat, Event push, Outbound poll, Ack) ──
router.post('/heartbeat', tiktokController.heartbeat);
router.post('/events', tiktokController.pushEvent);
router.get('/outbound', tiktokController.getPendingOutbound);
router.post('/ack', tiktokController.ackOutbound);

// ── CRM Dashboard Endpoints ──
router.get('/status', tiktokController.getStatus);
router.patch('/settings', tiktokController.updateSettings);
router.post('/simulate', tiktokController.simulate);

export const tiktokRoutes = router;
