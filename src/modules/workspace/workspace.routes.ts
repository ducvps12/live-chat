import { Router } from 'express';
import { workspaceController, widgetController, offlineMessageController, popupController } from './workspace.controller';
import { workspaceValidate, widgetValidate, offlineMessageValidate } from './workspace.validate';
import { validateRequest } from '../../middlewares/validateRequest';
import { requireAuth } from '../../middlewares/auth.middleware';
import { requirePermission } from '../../middlewares/permission.middleware';
import { zaloRoutes } from '../zalo/zalo.routes';
import { facebookRoutes } from '../facebook/facebook.routes';
import { telegramRoutes } from '../telegram/telegram.routes';
import { subscriptionRoutes } from '../subscription/subscription.routes';
import leadRoutes from '../lead/lead.routes';
import knowledgeRoutes from '../knowledge/knowledge.routes';
import supportTaskRoutes from '../support-task/support-task.routes';
import { scopeCheck } from '../../middlewares/scopeCheck';
import { campaignRoutes } from '../campaign/campaign.routes';
import { tiktokRoutes } from '../tiktok/tiktok.routes';
import { PERMISSIONS } from '../../config/permissions';

const router = Router();

// ────────── Slug → ID Resolution ──────────
router.get(
    '/resolve/:slug',
    requireAuth,
    async (req, res) => {
        try {
            const { workspaceRepo } = await import('./repos/workspace.repo');
            const slug = Array.isArray(req.params.slug) ? req.params.slug[0] : req.params.slug;
            const ws = await workspaceRepo.findBySlug(slug);
            if (!ws) return res.status(404).json({ success: false, error: 'Workspace không tồn tại' });
            res.json({ success: true, data: { id: ws.id, slug: ws.slug, name: ws.name } });
        } catch (err: any) {
            res.status(500).json({ success: false, error: err.message });
        }
    }
);

router.get(
    '/invitations/:token',
    workspaceController.getInvitation
);

router.post(
    '/invitations/:token/accept',
    requireAuth,
    workspaceController.acceptInvitation
);

// ────────── Public Widget/Popup endpoints (no auth) ──────────
// Keep these before any '/:workspaceId...' route. Express matches routes in
// declaration order, so '/public/...' would otherwise be captured as
// workspaceId = "public" and the embedded widget would fall back to
// "Chat tạm thời không khả dụng".
router.get('/public/system-support-widget', workspaceController.getSystemSupportWidget);
router.get('/public/widgets/:widgetId/config', widgetController.getPublicConfig);
router.get('/public/widgets/:widgetId/check-domain', widgetController.checkDomain);
router.post(
    '/public/widgets/:widgetId/offline-messages',
    validateRequest(offlineMessageValidate.create),
    offlineMessageController.create
);
router.post(
    '/public/popups/:popupId/stat',
    popupController.incrementStat
);
router.get(
    '/public/popups/workspace/:workspaceId/active',
    popupController.getActive
);

// ────────── Workspace CRUD ──────────
router.post(
    '/',
    requireAuth,
    requirePermission(PERMISSIONS.WORKSPACE_CREATE),
    validateRequest(workspaceValidate.create),
    workspaceController.create
);

router.get(
    '/',
    requireAuth,
    workspaceController.getMyWorkspaces
);

router.get(
    '/:workspaceId',
    requireAuth,
    scopeCheck,
    workspaceController.getOne
);

router.get(
    '/:workspaceId/dashboard',
    requireAuth,
    scopeCheck,
    workspaceController.getDashboardStats
);

router.post(
    '/:workspaceId/starter-kit',
    requireAuth,
    scopeCheck,
    requirePermission(PERMISSIONS.WORKSPACE_UPDATE),
    workspaceController.provisionStarterKit
);

router.get(
    '/:workspaceId/analytics',
    requireAuth,
    scopeCheck,
    workspaceController.getAnalytics
);

router.get(
    '/:workspaceId/ai-runtime',
    requireAuth,
    scopeCheck,
    workspaceController.getAIRuntimeSettings
);

router.patch(
    '/:workspaceId/ai-runtime',
    requireAuth,
    scopeCheck,
    requirePermission(PERMISSIONS.WORKSPACE_UPDATE),
    workspaceController.updateAIRuntimeSettings
);

router.post(
    '/:workspaceId/ai-runtime/test',
    requireAuth,
    scopeCheck,
    requirePermission(PERMISSIONS.WORKSPACE_UPDATE),
    workspaceController.testAIRuntimeSettings
);

router.patch(
    '/:workspaceId',
    requireAuth,
    scopeCheck,
    requirePermission(PERMISSIONS.WORKSPACE_UPDATE),
    validateRequest(workspaceValidate.update),
    workspaceController.update
);

router.delete(
    '/:workspaceId',
    requireAuth,
    scopeCheck,
    requirePermission(PERMISSIONS.WORKSPACE_DELETE),
    workspaceController.delete
);

// ────────── Workspace Members ──────────
router.get(
    '/:workspaceId/members',
    requireAuth,
    scopeCheck,
    workspaceController.getMembers
);

router.post(
    '/:workspaceId/members',
    requireAuth,
    scopeCheck,
    requirePermission(PERMISSIONS.WORKSPACE_MANAGE_MEMBERS),
    validateRequest(workspaceValidate.addMember),
    workspaceController.addMember
);

router.get(
    '/:workspaceId/invitations',
    requireAuth,
    scopeCheck,
    requirePermission(PERMISSIONS.WORKSPACE_MANAGE_MEMBERS),
    workspaceController.listInvitations
);

router.delete(
    '/:workspaceId/invitations/:invitationId',
    requireAuth,
    scopeCheck,
    requirePermission(PERMISSIONS.WORKSPACE_MANAGE_MEMBERS),
    workspaceController.cancelInvitation
);

router.post(
    '/:workspaceId/invitations/:invitationId/resend',
    requireAuth,
    scopeCheck,
    requirePermission(PERMISSIONS.WORKSPACE_MANAGE_MEMBERS),
    workspaceController.resendInvitation
);

router.patch(
    '/:workspaceId/members/:userId',
    requireAuth,
    scopeCheck,
    requirePermission(PERMISSIONS.WORKSPACE_MANAGE_MEMBERS),
    validateRequest(workspaceValidate.updateMemberRole),
    workspaceController.updateMemberRole
);

router.delete(
    '/:workspaceId/members/:userId',
    requireAuth,
    scopeCheck,
    requirePermission(PERMISSIONS.WORKSPACE_MANAGE_MEMBERS),
    workspaceController.removeMember
);

// ────────── Workspace Tags ──────────
router.get(
    '/:workspaceId/tags',
    requireAuth,
    scopeCheck,
    workspaceController.getTags
);

router.post(
    '/:workspaceId/tags',
    requireAuth,
    scopeCheck,
    requirePermission(PERMISSIONS.WORKSPACE_UPDATE),
    workspaceController.addTag
);

router.delete(
    '/:workspaceId/tags',
    requireAuth,
    scopeCheck,
    requirePermission(PERMISSIONS.WORKSPACE_UPDATE),
    workspaceController.removeTag
);

router.patch(
    '/:workspaceId/tags',
    requireAuth,
    scopeCheck,
    requirePermission(PERMISSIONS.WORKSPACE_UPDATE),
    workspaceController.updateTag
);

// ────────── Workspace Labels (Zalo-style colored tags) ──────────
router.get(
    '/:workspaceId/labels',
    requireAuth,
    scopeCheck,
    workspaceController.getLabels
);

router.post(
    '/:workspaceId/labels',
    requireAuth,
    scopeCheck,
    requirePermission(PERMISSIONS.WORKSPACE_UPDATE),
    workspaceController.addLabel
);

router.delete(
    '/:workspaceId/labels',
    requireAuth,
    scopeCheck,
    requirePermission(PERMISSIONS.WORKSPACE_UPDATE),
    workspaceController.removeLabel
);

router.patch(
    '/:workspaceId/labels',
    requireAuth,
    scopeCheck,
    requirePermission(PERMISSIONS.WORKSPACE_UPDATE),
    workspaceController.updateLabelItem
);
// ────────── Widget CRUD (under workspace scope) ──────────
router.post(
    '/:workspaceId/widgets',
    requireAuth,
    scopeCheck,
    requirePermission(PERMISSIONS.WIDGET_CREATE),
    validateRequest(widgetValidate.create),
    widgetController.create
);

router.get(
    '/:workspaceId/widgets',
    requireAuth,
    scopeCheck,
    widgetController.getByWorkspace
);

router.get(
    '/:workspaceId/widgets/:widgetId',
    requireAuth,
    scopeCheck,
    widgetController.getOne
);

router.patch(
    '/:workspaceId/widgets/:widgetId',
    requireAuth,
    scopeCheck,
    requirePermission(PERMISSIONS.WIDGET_UPDATE),
    validateRequest(widgetValidate.update),
    widgetController.update
);

router.delete(
    '/:workspaceId/widgets/:widgetId',
    requireAuth,
    scopeCheck,
    requirePermission(PERMISSIONS.WIDGET_DELETE),
    widgetController.delete
);

// ────────── Popup CRUD (under workspace scope) ──────────
router.post(
    '/:workspaceId/popups',
    requireAuth,
    scopeCheck,
    popupController.create
);
router.get(
    '/:workspaceId/popups',
    requireAuth,
    scopeCheck,
    popupController.getByWorkspace
);
router.patch(
    '/:workspaceId/popups/:popupId',
    requireAuth,
    scopeCheck,
    popupController.update
);
router.delete(
    '/:workspaceId/popups/:popupId',
    requireAuth,
    scopeCheck,
    popupController.delete
);

// ────────── Offline Messages (authenticated, under workspace scope) ──────────
router.get(
    '/:workspaceId/offline-messages',
    requireAuth,
    scopeCheck,
    offlineMessageController.getByWorkspace
);

router.get(
    '/:workspaceId/offline-messages/count',
    requireAuth,
    scopeCheck,
    offlineMessageController.countPending
);

router.patch(
    '/:workspaceId/offline-messages/:messageId/read',
    requireAuth,
    scopeCheck,
    offlineMessageController.markAsRead
);

router.patch(
    '/:workspaceId/offline-messages/:messageId/replied',
    requireAuth,
    scopeCheck,
    offlineMessageController.markAsReplied
);

// ────────── Agent Performance ──────────
router.get(
    '/:workspaceId/agent-performance',
    requireAuth,
    scopeCheck,
    workspaceController.getAgentPerformance
);

// Mount sub-routers
router.use('/:workspaceId/zalo', zaloRoutes); // Tích hợp API Zalo
router.use('/:workspaceId/facebook', facebookRoutes); // Tích hợp Facebook Fanpage
router.use('/:workspaceId/telegram', telegramRoutes); // Tích hợp Telegram Bot
router.use('/:workspaceId/tiktok', tiktokRoutes); // Tích hợp TikTok Direct Messages
router.use('/:workspaceId/subscription', subscriptionRoutes); // Gói cước & thanh toán
router.use('/:workspaceId/leads', leadRoutes); // CRM Lead Pipeline
router.use('/:workspaceId/knowledge', knowledgeRoutes); // Kho kiến thức CSKH
router.use('/:workspaceId/tasks', supportTaskRoutes); // Việc cần xử lý / Jira Task Hub
router.use('/:workspaceId/campaigns', campaignRoutes); // Campaign broadcast

// ────────── Presence ──────────
router.get(
    '/:workspaceId/presence',
    requireAuth,
    scopeCheck,
    workspaceController.getPresence
);

router.get(
    '/:workspaceId/presence/visitor/:visitorId',
    requireAuth,
    scopeCheck,
    workspaceController.getVisitorPresence
);

export default router;
