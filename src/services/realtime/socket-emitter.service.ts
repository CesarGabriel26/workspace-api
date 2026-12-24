import { UserStatus } from '../../entities';
import { getSocketServer, ticketsRoom, departmentRoom, userRoom, roleRoom } from '../../socket';

export interface SocketFocusState {
  focused: boolean;
  deviceType: 'desktop' | 'mobile';
  updatedAt: number;
}

export interface PresenceTransition {
  userId: string;
  username?: string;
  previousStatus: UserStatus;
  status: UserStatus;
  isOnline: boolean;
  changed: boolean;
}

const FOCUS_TTL_MS = 45_000;
const focusByClientId = new Map<string, { userId: string } & SocketFocusState>();
const activeSocketsByUserId = new Map<string, Set<string>>();
const usernameByUserId = new Map<string, string>();
const lastStatusByUserId = new Map<string, UserStatus>();

function computeUserStatus(userId: string, now = Date.now()): UserStatus {
  const sockets = activeSocketsByUserId.get(userId);
  if (!sockets || sockets.size === 0) return 'offline';

  for (const clientId of sockets) {
    const entry = focusByClientId.get(clientId);
    if (entry && entry.focused && now - entry.updatedAt <= FOCUS_TTL_MS) {
      return 'online';
    }
  }

  return 'away';
}

function recordTransition(userId: string, username?: string, now = Date.now()): PresenceTransition {
  if (username) {
    usernameByUserId.set(userId, username);
  }
  const resolvedUsername = username || usernameByUserId.get(userId);
  const previousStatus: UserStatus = lastStatusByUserId.get(userId) ?? 'offline';
  const status = computeUserStatus(userId, now);

  if (status === 'offline') {
    lastStatusByUserId.delete(userId);
    usernameByUserId.delete(userId);
  } else {
    lastStatusByUserId.set(userId, status);
  }

  return {
    userId,
    username: resolvedUsername,
    previousStatus,
    status,
    isOnline: status !== 'offline',
    changed: status !== previousStatus,
  };
}

export const presenceStore = {
  registerSocket(
    userId: string,
    clientId: string,
    username?: string,
    initialFocused = true,
  ): PresenceTransition {
    let set = activeSocketsByUserId.get(userId);
    if (!set) {
      set = new Set<string>();
      activeSocketsByUserId.set(userId, set);
    }
    set.add(clientId);
    focusByClientId.set(clientId, {
      userId,
      focused: initialFocused,
      deviceType: 'desktop',
      updatedAt: Date.now(),
    });
    return recordTransition(userId, username);
  },

  unregisterSocket(userId: string, clientId: string, username?: string): PresenceTransition {
    focusByClientId.delete(clientId);
    const set = activeSocketsByUserId.get(userId);
    if (set) {
      set.delete(clientId);
      if (set.size === 0) {
        activeSocketsByUserId.delete(userId);
      }
    }
    return recordTransition(userId, username);
  },

  setFocus(
    userId: string,
    clientId: string,
    focused: boolean,
    deviceType: 'desktop' | 'mobile' = 'desktop',
    username?: string,
  ): PresenceTransition {
    let set = activeSocketsByUserId.get(userId);
    if (!set) {
      set = new Set<string>();
      activeSocketsByUserId.set(userId, set);
    }
    set.add(clientId);
    focusByClientId.set(clientId, {
      userId,
      focused,
      deviceType,
      updatedAt: Date.now(),
    });
    return recordTransition(userId, username);
  },

  sweepExpiredFocus(now = Date.now()): PresenceTransition[] {
    const transitions: PresenceTransition[] = [];
    for (const userId of activeSocketsByUserId.keys()) {
      const transition = recordTransition(userId, undefined, now);
      if (transition.changed) {
        transitions.push(transition);
      }
    }
    return transitions;
  },

  getUserStatus(userId: string): UserStatus {
    return computeUserStatus(userId);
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

  reset(): void {
    focusByClientId.clear();
    activeSocketsByUserId.clear();
    usernameByUserId.clear();
    lastStatusByUserId.clear();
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
