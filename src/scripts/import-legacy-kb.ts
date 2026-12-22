/**
 * Importa artigos exportados da base antiga (BC/api/data/base-antiga-completa.json ou legacy-articles.json)
 * para o PostgreSQL e salva os documentos HTML + imagens embutidas no.
 *
 * Idempotente por `legacy_id` (não sobrescreve artigos já revisados ou revogados na base nova).
 * Uso: npm run import-legacy-kb -- [caminho-opcional.json]
 */
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { randomUUID } from 'node:crypto';
import { getPool } from '@raymondfox/lite-orm';
import { connectDatabase, disconnectDatabase, executeMigrations } from '../infra/database';
import { ensureStorageBucket } from '../infra/storage';
import {
  buildKbDocumentStorageKey,
  cleanKbHtml,
  extractAndUploadInlineImages,
  htmlToPlainText,
  linkMediaReferencesToDocument,
  makeKbSummary,
  saveKbDocumentHtml,
  slugifyKb,
  uniqueKbSlug,
} from '../utils/kb.util';

interface LegacyArticle {
  legacyId: number;
  categoryId: number;
  category: string;
  title: string;
  html: string;
  keywords?: string;
  author?: string;
  updatedAt?: string;
  attachment?: string;
}

function fixImages(html: string): string {
  return (html || '').replace(/(<img[^>]*?\ssrc=")([^"]+)"/gi, (m, pre, src) => {
    if (src.startsWith('data:')) return m;
    if (/^https?:\/\//i.test(src)) return `${pre}${src.replace(/^http:\/\//i, 'https://')}"`;
    return `${pre}https://sunnysoft.com.br/tickets/${src.replace(/^\.?\//, '')}"`;
  });
}

function parseDate(raw?: string): Date {
  const m = /^(\d{2})\/(\d{2})\/(\d{4})(?: (\d{2}):(\d{2}))?/.exec(raw || '');
  return m ? new Date(`${m[3]}-${m[2]}-${m[1]}T${m[4] || '00'}:${m[5] || '00'}:00-03:00`) : new Date();
}

function dropTitleBlock(html: string, titles: string[]): string {
  const m = /^\s*<div[^>]*>[\s\S]*?<\/div>/i.exec(html);
  if (!m) return html;
  const text = htmlToPlainText(m[0]).toLowerCase();
  return titles.some((t) => t.toLowerCase() === text) ? html.slice(m[0].length) : html;
}

async function main() {
  const bcDataDir = path.resolve(process.cwd(), '..', 'BC', 'api', 'data');
  const publicFile = path.join(bcDataDir, 'legacy-articles.json');
  const defaultSource = path.join(bcDataDir, 'base-antiga-completa.json');
  const sourceFile = process.argv[2] ? path.resolve(process.argv[2]) : defaultSource;

  let legacy: LegacyArticle[];
  try {
    legacy = JSON.parse(await readFile(sourceFile, 'utf8'));
  } catch {
    legacy = JSON.parse(await readFile(publicFile, 'utf8'));
  }

  let publicIds = new Set<number>();
  try {
    const pubList: LegacyArticle[] = JSON.parse(await readFile(publicFile, 'utf8'));
    publicIds = new Set(pubList.map((a) => Number(a.legacyId)));
  } catch {
    publicIds = new Set(legacy.map((a) => Number(a.legacyId)));
  }

  await connectDatabase();
  await executeMigrations();
  await ensureStorageBucket();

  const db = getPool();

  // 1. Categorias
  const catIds = new Map<number, string>();
  for (const a of legacy) {
    if (catIds.has(a.categoryId)) continue;
    const baseSlug = slugifyKb(a.category, `categoria-${a.categoryId}`);
    const existingCat = await db.query<{ id: string }>(
      `SELECT id FROM kb_categories WHERE legacy_id = $1 OR slug = $2 LIMIT 1`,
      [a.categoryId, baseSlug],
    );
    if (existingCat.rows[0]) {
      catIds.set(a.categoryId, existingCat.rows[0].id);
      continue;
    }
    const inserted = await db.query<{ id: string }>(
      `INSERT INTO kb_categories (name, slug, description, sort_order, legacy_id)
       VALUES ($1, $2, '', 0, $3)
       RETURNING id`,
      [a.category.trim(), baseSlug, a.categoryId],
    );
    catIds.set(a.categoryId, inserted.rows[0].id);
  }

  // 2. Artigos (HTML no + metadados/FTS no PostgreSQL)
  let created = 0;
  let updated = 0;
  let skipped = 0;

  for (const a of legacy) {
    const title = a.title.replace(/^\[Manual\]\s*/i, '').trim();
    const rawClean = cleanKbHtml(dropTitleBlock(fixImages(a.html), [a.title.trim(), title]));
    const date = parseDate(a.updatedAt);
    const tags = [
      ...new Set(
        (a.keywords || '')
          .split(',')
          .map((t) => t.trim().toLowerCase())
          .filter((t) => t.length > 2 && !['como', 'fazer', 'para', 'com'].includes(t)),
      ),
    ];
    const visibility = publicIds.has(Number(a.legacyId)) ? 'publico' : 'interno';
    const categoryId = catIds.get(a.categoryId)!;
    const attachmentUrl = a.attachment ? `https://chamados.sunnysoft.com.br/${a.attachment}` : '';

    const existingRes = await db.query<{
      id: string;
      documentId: string;
      status: string;
      contentStorageKey: string | null;
    }>(
      `SELECT id, document_id AS "documentId", status, content_storage_key AS "contentStorageKey"
       FROM kb_articles
       WHERE legacy_id = $1 AND revision = 1
       LIMIT 1`,
      [a.legacyId],
    );

    const existing = existingRes.rows[0];
    if (existing) {
      const revCountRes = await db.query<{ total: number }>(
        `SELECT COUNT(*)::int AS total FROM kb_articles WHERE document_id = $1::uuid`,
        [existing.documentId],
      );
      if ((revCountRes.rows[0]?.total ?? 0) > 1 || existing.status !== 'publicado') {
        skipped++;
        continue;
      }

      const processedHtml = await extractAndUploadInlineImages(rawClean, existing.documentId, null);
      const contentText = htmlToPlainText(processedHtml);
      const summary = makeKbSummary(contentText);
      const storageKey =
        existing.contentStorageKey || buildKbDocumentStorageKey(existing.documentId, 1, existing.id);
      await saveKbDocumentHtml(storageKey, processedHtml);

      await db.query(
        `UPDATE kb_articles
         SET title = $2, summary = $3, content_storage_key = $4, content_text = $5,
             tags = $6::text[], category_id = $7::uuid, visibility = $8,
             author = $9, attachment_url = $10, published_at = $11, updated_at = $11
         WHERE id = $1::uuid`,
        [
          existing.id,
          title,
          summary,
          storageKey,
          contentText,
          tags,
          categoryId,
          visibility,
          a.author || '',
          attachmentUrl,
          date,
        ],
      );
      await linkMediaReferencesToDocument(processedHtml, existing.documentId);
      updated++;
    } else {
      const id = randomUUID();
      const documentId = id;
      const slug = await uniqueKbSlug(title, documentId);
      const processedHtml = await extractAndUploadInlineImages(rawClean, documentId, null);
      const contentText = htmlToPlainText(processedHtml);
      const summary = makeKbSummary(contentText);
      const storageKey = buildKbDocumentStorageKey(documentId, 1, id);
      await saveKbDocumentHtml(storageKey, processedHtml);

      await db.query(
        `INSERT INTO kb_articles (
            id, document_id, revision, title, slug, summary,
            content_storage_key, content_text, tags, category_id,
            visibility, allowed_department_ids, allowed_user_ids,
            status, author, created_by, published_at, published_by,
            attachment_url, views, legacy_id, created_at, updated_at
         ) VALUES (
            $1::uuid, $2::uuid, 1, $3, $4, $5,
            $6, $7, $8::text[], $9::uuid,
            $10, '{}'::uuid[], '{}'::uuid[],
            'publicado', $11, $11, $12, 'Importação da base antiga',
            $13, 0, $14, $12, $12
         )`,
        [
          id,
          documentId,
          title,
          slug,
          summary,
          storageKey,
          contentText,
          tags,
          categoryId,
          visibility,
          a.author || '',
          date,
          attachmentUrl,
          a.legacyId,
        ],
      );
      await linkMediaReferencesToDocument(processedHtml, documentId);
      created++;
    }
  }

  const internos = legacy.filter((a) => !publicIds.has(Number(a.legacyId))).length;
  console.log(
    `Importação concluída: ${created} criados, ${updated} atualizados, ${skipped} ignorados, ${catIds.size} categorias, ${internos} interno(s).`,
  );
  await disconnectDatabase();
}

main().catch(async (err) => {
  console.error('Erro na importação da Base de Conhecimento:', err);
  await disconnectDatabase().catch(() => undefined);
  process.exit(1);
});
