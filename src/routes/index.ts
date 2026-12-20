import { Router } from 'express';
import healthRoutes from './health.routes';
import authRoutes from './auth.routes';
import userRoutes from './user.routes';
import ticketRoutes from './ticket.routes';
import clientRoutes from './client.routes';
import companyRoutes from './company.routes';
import departmentRoutes from './department.routes';
import channelRoutes from './channel.routes';
import taskRoutes from './task.routes';
import labelRoutes from './label.routes';
import messageRoutes from './message.routes';
import aiRoutes from './ai.routes';
import internalChatRoutes from './internal-chat.routes';

const router = Router();

router.use('/health', healthRoutes);
router.use('/auth', authRoutes);
router.use('/users', userRoutes);
router.use('/tickets', ticketRoutes);
router.use('/clients', clientRoutes);
router.use('/companies', companyRoutes);
router.use('/departments', departmentRoutes);
router.use('/channels', channelRoutes);
router.use('/tasks', taskRoutes);
router.use('/labels', labelRoutes);
router.use('/messages', messageRoutes);
router.use('/ai', aiRoutes);
router.use('/internal-chat', internalChatRoutes);

export default router;
