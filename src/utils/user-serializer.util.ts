import { Request } from 'express';
import { User } from '../entities';
import { presenceStore } from '../services/realtime/socket-emitter.service';
import { formatWhatsAppPhoneDisplay } from './whatsapp-phone.util';

export function sanitizeUser(user: User) {
  const liveStatus = presenceStore.getUserStatus(user.id);
  const liveIsOnline = liveStatus !== 'offline';

  return {
    id: user.id,
    username: user.username,
    email: user.email ?? null,
    departmentId: user.departmentId ?? null,
    department: user.department,
    role: user.role,
    signatureEnabled: user.signatureEnabled,
    whatsappEnabled: user.whatsappEnabled,
    phoneNumber: user.phoneNumber,
    phoneNumberFormatted: formatWhatsAppPhoneDisplay(user.phoneNumber),
    notifyOnDuty: user.notifyOnDuty,
    notifyOnBusinessHours: user.notifyOnBusinessHours,
    webPushNotifyOnDuty: user.webPushNotifyOnDuty,
    webPushNotifyOnBusinessHours: user.webPushNotifyOnBusinessHours,
    notifyClientMessages: user.notifyClientMessages,
    isOnline: liveIsOnline,
    userStatus: liveStatus,
    lastSeen: user.lastSeen,
    isReset: user.isReset,
    isActive: user.isActive,
    isEmailAllowed: user.isEmailAllowed,
    createdAt: user.createdAt,
    updatedAt: user.updatedAt,
  };
}

export function parseDeviceInfo(userAgent = ''): string {
  const ua = userAgent.toLowerCase();
  const browser = ua.includes('edg/')
    ? 'Edge'
    : ua.includes('chrome/')
      ? 'Chrome'
      : ua.includes('firefox/')
        ? 'Firefox'
        : ua.includes('safari/')
          ? 'Safari'
          : 'Navegador';
  const os = ua.includes('windows')
    ? 'Windows'
    : ua.includes('android')
      ? 'Android'
      : ua.includes('iphone') || ua.includes('ipad')
        ? 'iOS'
        : ua.includes('mac os')
          ? 'macOS'
          : ua.includes('linux')
            ? 'Linux'
            : 'Desconhecido';
  return `${browser} (${os})`;
}

export function extractClientIp(req: Request): string {
  const forwarded = req.headers['x-forwarded-for'];
  if (typeof forwarded === 'string' && forwarded.trim()) {
    return forwarded.split(',')[0].trim();
  }
  return req.ip || req.socket?.remoteAddress || 'unknown';
}
