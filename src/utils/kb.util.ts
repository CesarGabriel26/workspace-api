import { randomUUID } from 'crypto';
import { Readable } from 'stream';
import sanitizeHtml from 'sanitize-html';
import slugifyLib from 'slugify';
import { getPool, getRepository } from '@raymondfox/lite-orm';
import { env } from '../config/env';
import { deleteObject, getObjectData, uploadObject } from '../infra/storage';
import { KbMedia } from '../entities';
import { AuthenticatedRequest } from '../middleware/auth.middleware';
import { httpError } from './http-error.util';
import { sanitizeFileName } from './media.util';

const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const KB_MEDIA_URL_REGEX = /\/api\/kb\/media\/([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})/gi;
const DATA_IMAGE_SRC_REGEX = /(<img\b[^>]*?\bsrc=["'])data:image\/(png|jpe?g|gif|webp|bmp);base64,([A-Za-z0-9+/=\r\n]+)(["'])/gi;

export type AuthContext = AuthenticatedRequest['auth'];

export function isValidUuid(value: string): boolean {
  return UUID_REGEX.test(value);
}

export function normalizeUuidArray(input: unknown): string[] {
  if (!Array.isArray(input)) return [];
  return [...new Set(input.map((v) => String(v || '').trim()).filter(isValidUuid))];
}

export function slugifyKb(text: string, fallback = 'artigo'): string {
  const slug = slugifyLib(text || '', { lower: true, strict: true, locale: 'pt' }).slice(0, 90);
  return slug || fallback;
}

/**
 * Sanitiza HTML gerado pelo Quill (ou importado da base antiga) mantendo formatação,
 * classes do Quill, tabelas, imagens, vídeos e iframes do YouTube/Vimeo.
 */
export function cleanKbHtml(html: string): string {
  return sanitizeHtml(html || '', {
    allowedTags: sanitizeHtml.defaults.allowedTags.concat([
      'img',
      'h1',
      'h2',
      'h3',
      'h4',
      'span',
      'font',
      'u',
      's',
      'sub',
      'sup',
      'video',
      'source',
      'iframe',
      'figure',
      'figcaption',
    ]),
    allowedAttributes: {
      '*': ['style', 'class', 'align', 'data-list', 'data-language'],
      a: ['href', 'name', 'target', 'rel'],
      img: ['src', 'alt', 'title', 'width', 'height'],
      font: ['size', 'color', 'face'],
      td: ['colspan', 'rowspan'],
      th: ['colspan', 'rowspan'],
      video: ['src', 'controls', 'width', 'height'],
      source: ['src', 'type'],
      iframe: ['src', 'width', 'height', 'allowfullscreen', 'frameborder'],
    },
    allowedSchemes: ['http', 'https', 'mailto'],
    allowedSchemesByTag: {
      img: ['http', 'https', 'data'],
    },
    allowProtocolRelative: false,
    allowedIframeHostnames: ['www.youtube.com', 'youtube.com', 'player.vimeo.com'],
  });
}

/** Extrai texto puro do HTML para indexação full-text e resumo automático. */
export function htmlToPlainText(html: string): string {
  const spaced = (html || '').replace(
    /<\/?(p|div|br|li|h[1-6]|tr|td|th|blockquote|pre)\b[^>]*>/gi,
    ' ',
  );
  return sanitizeHtml(spaced, { allowedTags: [], allowedAttributes: {} })
    .replace(/&nbsp;/g, ' ')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/\s+/g, ' ')
    .trim();
}

export function makeKbSummary(text: string, size = 180): string {
  if (text.length <= size) return text;
  return text.slice(0, size).replace(/\s+\S*$/, '') + '…';
}

export function normalizeTags(raw: unknown): string[] {
  const list = Array.isArray(raw) ? raw : String(raw || '').split(',');
  return [...new Set(list.map((t) => String(t).trim().toLowerCase()).filter(Boolean))];
}

export function buildKbDocumentStorageKey(documentId: string, revision: number, articleId: string): string {
  return `kb/documents/${documentId}/rev-${revision}-${articleId}.html`;
}

export function buildKbMediaStorageKey(fileName: string, now = new Date()): string {
  const ym = `${now.getUTCFullYear()}-${String(now.getUTCMonth() + 1).padStart(2, '0')}`;
  const safeName = sanitizeFileName(fileName);
  return `kb/media/${ym}/${randomUUID()}-${safeName}`;
}

export function buildKbAttachmentStorageKey(documentId: string, revision: number, fileName: string): string {
  const safeName = sanitizeFileName(fileName);
  return `kb/attachments/${documentId}/rev-${revision}/${randomUUID()}-${safeName}`;
}

export async function saveKbDocumentHtml(storageKey: string, html: string): Promise<void> {
  if (!env.storage.enabled) {
    throw httpError(
      503,
      'O Object Storage (RustFS/S3) não está habilitado para salvar documentos da Base de Conhecimento.',
      'STORAGE_DISABLED',
    );
  }
  await uploadObject({
    key: storageKey,
    body: Buffer.from(html || '', 'utf8'),
    contentType: 'text/html; charset=utf-8',
  });
}

export async function readKbDocumentHtml(storageKey?: string | null): Promise<string> {
  if (!storageKey || !env.storage.enabled) return '';
  try {
    const obj = await getObjectData(storageKey);
    const body = obj.Body;
    if (!body) return '';
    if (typeof (body as any).transformToString === 'function') {
      return await (body as any).transformToString('utf8');
    }
    if (typeof (body as any).transformToByteArray === 'function') {
      const bytes = await (body as any).transformToByteArray();
      return Buffer.from(bytes).toString('utf8');
    }
    if (typeof (body as Readable).on === 'function') {
      const chunks: Buffer[] = [];
      for await (const chunk of body as Readable) {
        chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk));
      }
      return Buffer.concat(chunks).toString('utf8');
    }
    return '';
  } catch (error: any) {
    const status = error?.$metadata?.httpStatusCode;
    if (status === 404 || error?.name === 'NoSuchKey') {
      return '';
    }
    throw error;
  }
}

export async function deleteKbStorageObjectSafe(storageKey?: string | null): Promise<void> {
  if (!storageKey || !env.storage.enabled) return;
  try {
    await deleteObject(storageKey);
  } catch {
    // Ignora falha de remoção em objeto já ausente
  }
}

/**
 * Converte quaisquer imagens embutidas em base64 (`data:image/...`) dentro do HTML
 * em objetos reais no e substitui o `src` pela rota `/api/kb/media/:id`.
 */
export async function extractAndUploadInlineImages(
  html: string,
  documentId: string | null,
  uploadedById: string | null,
): Promise<string> {
  if (!html || !html.includes('data:image/') || !env.storage.enabled) {
    return html;
  }

  const matches: Array<{ full: string; pre: string; ext: string; b64: string; quote: string }> = [];
  DATA_IMAGE_SRC_REGEX.lastIndex = 0;
  let m: RegExpExecArray | null;
  while ((m = DATA_IMAGE_SRC_REGEX.exec(html)) !== null) {
    matches.push({ full: m[0], pre: m[1], ext: m[2].toLowerCase(), b64: m[3], quote: m[4] });
  }
  if (!matches.length) return html;

  const mediaRepo = getRepository(KbMedia);
  let output = html;

  for (const item of matches) {
    try {
      const cleanedB64 = item.b64.replace(/\s+/g, '');
      const buffer = Buffer.from(cleanedB64, 'base64');
      if (!buffer.length) continue;

      const ext = item.ext === 'jpeg' ? 'jpg' : item.ext;
      const mimeType = `image/${item.ext === 'jpg' ? 'jpeg' : item.ext}`;
      const fileName = `inline-${Date.now()}.${ext}`;
      const storageKey = buildKbMediaStorageKey(fileName);

      await uploadObject({
        key: storageKey,
        body: buffer,
        contentType: mimeType,
      });

      const media = await mediaRepo.insert({
        documentId,
        storageKey,
        fileName,
        mimeType,
        sizeBytes: buffer.length,
        uploadedById,
      });

      const replacement = `${item.pre}/api/kb/media/${media.id}${item.quote}`;
      output = output.replace(item.full, replacement);
    } catch {
      // Se falhar o decode de alguma imagem específica, mantém original
    }
  }

  return output;
}

/**
 * Vincula mídias enviadas previamente no editor (`/api/kb/media/:id`) ao `documentId` do artigo.
 */
export async function linkMediaReferencesToDocument(html: string, documentId: string): Promise<void> {
  if (!html) return;
  const ids = new Set<string>();
  KB_MEDIA_URL_REGEX.lastIndex = 0;
  let match: RegExpExecArray | null;
  while ((match = KB_MEDIA_URL_REGEX.exec(html)) !== null) {
    ids.add(match[1]);
  }
  if (!ids.size) return;

  const db = getPool();
  await db.query(
    `UPDATE kb_media SET document_id = $1 WHERE id = ANY($2::uuid[]) AND document_id IS NULL`,
    [documentId, [...ids]],
  );
}

/**
 * Remove mídias embutidas (`kb_media` + objeto RustFS/S3) que pertenciam ao documento
 * mas não são mais referenciadas em nenhuma revisão ativa/histórica do documento,
 * além de arquivos órfãos sem documento com mais de 24h.
 */
export async function cleanupOrphanKbMediaForDocument(documentId: string): Promise<number> {
  const db = getPool();
  const revRes = await db.query<{ contentStorageKey: string | null }>(
    `SELECT content_storage_key AS "contentStorageKey"
     FROM kb_articles
     WHERE document_id = $1::uuid`,
    [documentId],
  );

  const referencedIds = new Set<string>();
  for (const row of revRes.rows) {
    if (!row.contentStorageKey) continue;
    const html = await readKbDocumentHtml(row.contentStorageKey).catch(() => '');
    if (!html) continue;
    KB_MEDIA_URL_REGEX.lastIndex = 0;
    let match: RegExpExecArray | null;
    while ((match = KB_MEDIA_URL_REGEX.exec(html)) !== null) {
      referencedIds.add(match[1]);
    }
  }

  const orphanRes = await db.query<{ id: string; storageKey: string }>(
    referencedIds.size > 0
      ? `SELECT id, storage_key AS "storageKey"
         FROM kb_media
         WHERE document_id = $1::uuid AND NOT (id = ANY($2::uuid[]))`
      : `SELECT id, storage_key AS "storageKey"
         FROM kb_media
         WHERE document_id = $1::uuid`,
    referencedIds.size > 0 ? [documentId, [...referencedIds]] : [documentId],
  );

  const staleUnattached = await db.query<{ id: string; storageKey: string }>(
    `SELECT id, storage_key AS "storageKey"
     FROM kb_media
     WHERE document_id IS NULL AND created_at < NOW() - INTERVAL '24 hours'
     LIMIT 50`,
  );

  const toDelete = [...orphanRes.rows, ...staleUnattached.rows];
  for (const item of toDelete) {
    await db.query(`DELETE FROM kb_media WHERE id = $1::uuid`, [item.id]);
    await deleteKbStorageObjectSafe(item.storageKey);
  }
  return toDelete.length;
}

/**
 * Gera slug único entre documentos distintos (revisões do mesmo documento compartilham slug).
 */
export async function uniqueKbSlug(title: string, excludeDocumentId?: string | null): Promise<string> {
  const db = getPool();
  const base = slugifyKb(title, 'artigo');
  let slug = base;

  for (let i = 2; i < 500; i++) {
    const params: unknown[] = [slug];
    let sql = `SELECT 1 FROM kb_articles WHERE slug = $1`;
    if (excludeDocumentId) {
      params.push(excludeDocumentId);
      sql += ` AND document_id <> $2`;
    }
    sql += ` LIMIT 1`;

    const existing = await db.query(sql, params);
    if (existing.rowCount === 0) return slug;
    slug = `${base}-${i}`;
  }

  return `${base}-${randomUUID().slice(0, 8)}`;
}

/**
 * Filtro SQL de visibilidade para leitura conforme usuário autenticado (ou visitante):
 *  - visitante: somente `publico`
 *  - admin: tudo
 *  - equipe/supervisor: públicos + internos sem restrição + internos liberados para seu
 *    departamento ou especificamente para seu usuário.
 */
export function buildVisibilitySql(
  auth: AuthContext | undefined,
  alias: string,
  params: unknown[],
): string {
  if (!auth) {
    return `${alias}.visibility = 'publico'`;
  }
  if (auth.role?.toLowerCase() === 'admin') {
    return 'TRUE';
  }

  const userIdParamIdx = params.push(auth.userId);
  const deptId = auth.user?.departmentId || null;

  const clauses = [
    `${alias}.visibility = 'publico'`,
    `(${alias}.visibility = 'interno' AND cardinality(${alias}.allowed_department_ids) = 0 AND cardinality(${alias}.allowed_user_ids) = 0)`,
    `(${alias}.visibility = 'interno' AND $${userIdParamIdx}::uuid = ANY(${alias}.allowed_user_ids))`,
  ];

  if (deptId && isValidUuid(deptId)) {
    const deptParamIdx = params.push(deptId);
    clauses.push(
      `(${alias}.visibility = 'interno' AND $${deptParamIdx}::uuid = ANY(${alias}.allowed_department_ids))`,
    );
  }

  return `(${clauses.join(' OR ')})`;
}

/**
 * Filtro SQL no painel editorial:
 *  - admin: tudo
 *  - supervisor/editor: o que pode ler + o que ele mesmo criou.
 */
export function buildAdminAccessSql(
  auth: NonNullable<AuthContext>,
  alias: string,
  params: unknown[],
): string {
  if (auth.role?.toLowerCase() === 'admin') {
    return 'TRUE';
  }
  const vis = buildVisibilitySql(auth, alias, params);
  const creatorIdx = params.push(auth.userId);
  return `(${vis} OR ${alias}.created_by_id = $${creatorIdx}::uuid)`;
}
