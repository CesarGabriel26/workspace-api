import multer from 'multer';
import path from 'path';
import { randomUUID } from 'crypto';

export const MAX_MEDIA_UPLOAD_BYTES = 50 * 1024 * 1024; // 50 MB

export const mediaUploadMiddleware = multer({
  storage: multer.memoryStorage(),
  limits: {
    fileSize: MAX_MEDIA_UPLOAD_BYTES,
  },
});

export function sanitizeFileName(rawName: string): string {
  const base = path.basename(rawName || 'arquivo').replace(/[<>:"/\\|?*\x00-\x1F]/g, '_');
  const trimmed = base.trim().replace(/\s+/g, '_');
  return trimmed.slice(0, 180) || 'arquivo';
}

export function buildMediaStorageKey(params: {
  channelId: string;
  ticketId?: string | null;
  fileName: string;
  now?: Date;
}): string {
  const date = params.now || new Date();
  const ym = `${date.getUTCFullYear()}-${String(date.getUTCMonth() + 1).padStart(2, '0')}`;
  const safeName = sanitizeFileName(params.fileName);
  const folder = params.ticketId || 'unlinked';
  return `media/${params.channelId}/${ym}/${folder}/${randomUUID()}-${safeName}`;
}

export function inferMessageTypeFromMime(mimeType?: string | null, ptt?: boolean): string {
  if (ptt) return 'ptt';
  const mime = (mimeType || '').toLowerCase();
  if (mime.startsWith('image/webp')) return 'sticker';
  if (mime.startsWith('image/')) return 'image';
  if (mime.startsWith('video/')) return 'video';
  if (mime.startsWith('audio/')) return 'audio';
  return 'document';
}
