import { getSocketServer, ticketsRoom, departmentRoom, userRoom, roleRoom } from '../../socket';

export interface SocketFocusState {
  focused: boolean;
  deviceType: 'desktop' | 'mobile';
  updatedAt: number;
}

const FOCUS_TTL_MS = 45_000;
const focusByClientId = new Map<string, { userId: string } & SocketFocusState>();
const activeSocketsByUserId = new Map<string, Set<string>>();

export const presenceStore = {
  registerSocket(userId: string, clientId: string): boolean {
    let set = activeSocketsByUserId.get(userId);
    const wasOffline = !set || set.size === 0;
    if (!set) {
      set = new Set<string>();
      activeSocketsByUserId.set(userId, set);
    }
    set.add(clientId);
    return wasOffline;
  },

  unregisterSocket(userId: string, clientId: string): boolean {
    focusByClientId.delete(clientId);
    const set = activeSocketsByUserId.get(userId);
    if (!set) return true;
    set.delete(clientId);
    if (set.size === 0) {
      activeSocketsByUserId.delete(userId);
      return true;
    }
    return false;
  },

  setFocus(userId: string, clientId: string, focused: boolean, deviceType: 'desktop' | 'mobile' = 'desktop') {
    focusByClientId.set(clientId, {
      userId,
      focused,
      deviceType,
      updatedAt: Date.now(),
    });
  },

  isUserFocused(userId: string, deviceType?: 'desktop' | 'mobile'): boolean {
    const now = Date.now();
    for (const entry of focusByClientId.values()) {
      if (entry.userId !== userId) continue;
      if (deviceType && entry.deviceType !== deviceType) continue;
      if (entry.focused && now - entry.updatedAt <= FOCUS_TTL_MS) {
        return true;
      }
    }
    return false;
  },

  getOnlineUserIds(): string[] {
    return Array.from(activeSocketsByUserId.keys());
  },

  isUserConnected(userId: string): boolean {
    const set = activeSocketsByUserId.get(userId);
    return Boolean(set && set.size > 0);
  },
};

export const socketEmitter = {
  emitToTickets<T = unknown>(event: string, data: T): number {
    const server = getSocketServer();
    if (!server) return 0;
    return server.to(ticketsRoom()).sendEvent(event, data);
  },

  emitToDepartment<T = unknown>(department: string, event: string, data: T): number {
    const server = getSocketServer();
    if (!server || !department) return 0;
    return server.to(departmentRoom(department)).sendEvent(event, data);
  },

  emitToUser<T = unknown>(userId: string, event: string, data: T): number {
    const server = getSocketServer();
    if (!server || !userId) return 0;
    return server.to(userRoom(userId)).sendEvent(event, data);
  },

  emitToUsers<T = unknown>(userIds: Iterable<string>, event: string, data: T): number {
    const server = getSocketServer();
    if (!server) return 0;
    const uniqueIds = new Set<string>();
    for (const id of userIds) {
      if (id) uniqueIds.add(id);
    }
    let totalSent = 0;
    for (const uid of uniqueIds) {
      totalSent += server.to(userRoom(uid)).sendEvent(event, data);
    }
    return totalSent;
  },

  emitToRole<T = unknown>(role: string, event: string, data: T): number {
    const server = getSocketServer();
    if (!server || !role) return 0;
    return server.to(roleRoom(role)).sendEvent(event, data);
  },
};
