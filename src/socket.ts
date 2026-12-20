import { Server } from 'http';
import { getRepository } from '@raymondfox/lite-orm';
import { NodeSocketServer, SocketClient } from '@sunnysoft/sdk/socket/node';
import { TaskNotification, User, UserSession } from './entities';
import logger from './logger';
import { verifyToken } from './utils/auth.utils';
import { presenceStore, socketEmitter } from './services/realtime/socket-emitter.service';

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

interface SocketStaffIdentity {
  userId?: string;
  username?: string;
  department?: string;
  role?: string;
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
      const identity = (client.user || client.metadata || {}) as SocketStaffIdentity;

      if (identity.userId) {
        socket.join(client, userRoom(identity.userId));
        socket.join(client, ticketsRoom());

        if (identity.department) {
          socket.join(client, departmentRoom(identity.department));
        }

        if (identity.role) {
          socket.join(client, roleRoom(identity.role));
        }

        const becameOnline = presenceStore.registerSocket(identity.userId, client.id);
        if (becameOnline) {
          const now = new Date();
          getRepository(User)
            .update({ id: identity.userId }, { isOnline: true, userStatus: 'online', lastSeen: now })
            .then(() => {
              socketEmitter.emitToTickets('user:status-changed', {
                userId: identity.userId,
                username: identity.username,
                isOnline: true,
                userStatus: 'online',
                lastSeen: now.toISOString(),
              });
            })
            .catch((err) => log.warn(`Falha ao marcar usuário online (${identity.userId}): ${err.message}`));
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
        log.info(`Cliente conectado: ${client.id} (${identity.username} / ${userRoom(identity.userId)})`);
      } else {
        log.warn(`Cliente conectado sem identidade autenticada: ${client.id}`);
      }
    },
    onClose: (client: SocketClient) => {
      const identity = (client.user || client.metadata || {}) as SocketStaffIdentity;
      if (identity.userId) {
        const wentOffline = presenceStore.unregisterSocket(identity.userId, client.id);
        if (wentOffline) {
          const now = new Date();
          getRepository(User)
            .update({ id: identity.userId }, { isOnline: false, userStatus: 'offline', lastSeen: now })
            .then(() => {
              socketEmitter.emitToTickets('user:status-changed', {
                userId: identity.userId,
                username: identity.username,
                isOnline: false,
                userStatus: 'offline',
                lastSeen: now.toISOString(),
              });
            })
            .catch((err) => log.warn(`Falha ao marcar usuário offline (${identity.userId}): ${err.message}`));
        }
      }
      log.info(`Cliente desconectado: ${client.id}`);
    },
    onError: (_client: SocketClient, error: Error) => {
      log.warn(`Erro no socket: ${error.message}`);
    },
  });

  socket.on<{ ts?: number }>('ping', (client, data) => {
    socket.sendEvent(client, 'pong', { ts: data?.ts ?? Date.now(), serverTs: Date.now() });
  });

  socket.on<{ focused?: boolean; deviceType?: 'desktop' | 'mobile' }>('presence', (client, data) => {
    const identity = (client.user || client.metadata || {}) as SocketStaffIdentity;
    if (!identity.userId) return;
    const focused = Boolean(data?.focused);
    const deviceType = data?.deviceType === 'mobile' ? 'mobile' : 'desktop';
    presenceStore.setFocus(identity.userId, client.id, focused, deviceType);
  });

  socket.on<{ receiverId?: string; isTyping?: boolean }>('internal:typing', (client, data) => {
    const identity = (client.user || client.metadata || {}) as SocketStaffIdentity;
    if (!identity.userId || !data?.receiverId) return;
    socketEmitter.emitToUser(data.receiverId, 'internal:typing', {
      senderId: identity.userId,
      senderUsername: identity.username,
      receiverId: data.receiverId,
      isTyping: Boolean(data.isTyping),
      timestamp: new Date().toISOString(),
    });
  });

  socket.start();
  socketInstance = socket;
  log.success('Servidor Socket aberto com sucesso em /ws');
  return socket;
};
