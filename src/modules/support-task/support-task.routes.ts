import { Router } from 'express';
import { supportTaskController } from './support-task.controller';
import { requireAuth } from '../../middlewares/auth.middleware';
import { scopeCheck } from '../../middlewares/scopeCheck';

const router = Router({ mergeParams: true });

// Workspace scoped routes: /api/workspaces/:workspaceId/tasks
router.use(requireAuth, scopeCheck);

router.get('/', supportTaskController.listTasks);
router.get('/stats', supportTaskController.getStats);
router.get('/shift-summary', supportTaskController.generateShiftSummary);
router.get('/:id', supportTaskController.getTaskById);

router.post('/', supportTaskController.createTask);
router.post('/extract/:conversationId', supportTaskController.extractFromConversation);
router.post('/shift-summary', supportTaskController.generateShiftSummary);

router.patch('/:id', supportTaskController.updateTask);
router.delete('/:id', supportTaskController.deleteTask);

export default router;
