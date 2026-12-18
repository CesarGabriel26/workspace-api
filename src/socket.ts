import { Server } from 'http';
import { getRepository } from '@raymondfox/lite-orm';
import { NodeSocketServer, SocketClient } from '@sunnysoft/sdk/socket/node';
import { TaskNotification, User, UserSession } from './entities';
import logger from './logger';
import { verifyToken } from './utils/auth.utils';

const log = logger.scope('SocketServer');

let socketInstance: NodeSocketServer | null = null;

export function getSocketServer(): NodeSocketServer | null {
  return socketInstance;
}

export function ticketsRoom(): string {
  return 'tickets:all';
}

export function departmentRoom(department: string): string {
  return `department:${department.toLowerCase()}`;
}

export function userRoom(userId: string): string {
  return `user:${userId}`;
}

export function roleRoom(role: string): string {
  return `role:${role.toLowerCase()}`;
}

export const createSocket = (server: Server): NodeSocketServer => {
  const socket = new NodeSocketServer({
    server,
    path: '/ws',
    authenticate: async (token: string) => {
      if (!token) return false;

      try {
        const decoded = verifyToken(token);
        const userId = String(decoded.userId || decoded.sub || decoded.id || '');
        if (!userId) return false;

        const [session, user] = await Promise.all([
          getRepository(UserSession).findOne({
            filters: { token, userId, revokedAt: null },
          }),
          getRepository(User).findOne({
            filters: { id: userId, isActive: true },
          }),
        ]);

        if (!session || !user) return false;

        return {
          userId: user.id,
          username: user.username,
          department: user.department,
          role: user.role,
        };
      } catch {
        return false;
      }
    },
    onOpen: async (client: SocketClient) => {
      const identity = (client.user || client.metadata || {}) as {
        userId?: string;
        username?: string;
        department?: string;
        role?: string;
      };

      if (identity.userId) {
        socket.join(client, userRoom(identity.userId));
        socket.join(client, ticketsRoom());

        if (identity.department) {
          socket.join(client, departmentRoom(identity.department));
        }

        if (identity.role) {
          socket.join(client, roleRoom(identity.role));
        }

        const unreadNotifications = await getRepository(TaskNotification).count({
          userId: identity.userId,
          read: false,
        });

        socket.sendEvent(client, 'socket:connected', {
          userId: identity.userId,
          username: identity.username,
          department: identity.department,
          role: identity.role,
          unreadNotifications,
        });
      }

      log.info(`Cliente conectado: ${client.id}`);
    },
    onError: (_client: SocketClient, error: Error) => {
      log.warn(`Erro no socket: ${error.message}`);
    },
  });

  socket.start();
  socketInstance = socket;
  log.success('Servidor Socket aberto com sucesso em /ws');
  return socket;
};
