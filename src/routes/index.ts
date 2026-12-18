import { Router } from 'express';
import healthRoutes from './health.routes';

const router = Router();

router.use('/health', healthRoutes);

// Módulos do Workspace (próximas fases):
// router.use('/auth', authRoutes);
// router.use('/clients', authMiddleware, clientRoutes);
// router.use('/companies', authMiddleware, companyRoutes);
// router.use('/tickets', authMiddleware, ticketRoutes);
// router.use('/messages', authMiddleware, messageRoutes);
// router.use('/internal-chat', authMiddleware, internalChatRoutes);
// router.use('/tasks', authMiddleware, taskRoutes);
// router.use('/knowledge-base', authMiddleware, knowledgeBaseRoutes);
// router.use('/developments', authMiddleware, developmentRoutes);

export default router;
