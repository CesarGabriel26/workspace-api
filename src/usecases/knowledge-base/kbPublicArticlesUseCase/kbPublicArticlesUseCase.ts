import { getPool } from '@raymondfox/lite-orm';
import { httpError } from '../../../utils/http-error.util';
import {
  AuthContext,
  buildVisibilitySql,
  isValidUuid,
  readKbDocumentHtml,
} from '../../../utils/kb.util';
import { SearchKbArticlesDTO } from './kbPublicArticlesDTO';

export interface KbArticleListItemResponse {
  id: string;
  documentId: string;
  title: string;
  slug: string;
  summary: string;
  tags: string[];
  category: { id: string; name: string; slug: string };
  visibility: 'publico' | 'interno';
  revision: number;
  author: string;
  updatedAt: Date;
  publishedAt: Date | null;
  views: number;
}

export interface KbAttachmentResponse {
  id: string;
  fileName: string;
  mimeType: string;
  sizeBytes: number;
  url: string;
  uploadedByName: string;
  createdAt: Date;
}

interface RawSearchRow {
  id: string;
  documentId: string;
  title: string;
  slug: string;
  summary: string;
  tags: string[];
  categoryId: string;
  categoryName: string;
  categorySlug: string;
  visibility: 'publico' | 'interno';
  revision: number;
  author: string;
  updatedAt: Date;
  publishedAt: Date | null;
  views: number;
  ftScore: number;
  partialTitleMatch: boolean;
  partialTagsMatch: boolean;
}

function mapListRow(r: RawSearchRow): KbArticleListItemResponse {
  return {
    id: r.id,
    documentId: r.documentId,
    title: r.title,
    slug: r.slug,
    summary: r.summary,
    tags: r.tags || [],
    category: {
      id: r.categoryId,
      name: r.categoryName,
      slug: r.categorySlug,
    },
    visibility: r.visibility,
    revision: r.revision,
    author: r.author,
    updatedAt: r.updatedAt,
    publishedAt: r.publishedAt,
    views: r.views,
  };
}

export default class KbPublicArticlesUseCase {
  private async resolveCategoryId(rawCategory?: string): Promise<string | null | 'NOT_FOUND'> {
    if (!rawCategory) return null;
    if (isValidUuid(rawCategory)) return rawCategory;
    const db = getPool();
    const res = await db.query<{ id: string }>(
      `SELECT id FROM kb_categories WHERE slug = $1 LIMIT 1`,
      [rawCategory],
    );
    return res.rows[0]?.id ?? 'NOT_FOUND';
  }

  /**
   * Busca combinada (PostgreSQL Portuguese FTS + busca parcial sem acento em título e tags),
   * preservando o ranqueamento do protótipo BC.
   */
  async search(
    dto: SearchKbArticlesDTO,
    auth?: AuthContext,
    excludeId?: string | null,
  ): Promise<{
    items: KbArticleListItemResponse[];
    total: number;
    page: number;
    limit: number;
    mode: 'recentes' | 'texto' | 'parcial';
  }> {
    const page = Math.max(1, dto.page || 1);
    const limit = Math.min(50, Math.max(1, dto.limit || 20));
    const offset = (page - 1) * limit;
    const q = (dto.q || '').trim();

    const categoryId = await this.resolveCategoryId(dto.category);
    if (categoryId === 'NOT_FOUND') {
      return { items: [], total: 0, page, limit, mode: q ? 'texto' : 'recentes' };
    }

    const db = getPool();
    const params: unknown[] = [];
    const conditions: string[] = [`a.status = 'publicado'`, buildVisibilitySql(auth, 'a', params)];

    if (categoryId) {
      params.push(categoryId);
      conditions.push(`a.category_id = $${params.length}::uuid`);
    }
    if (excludeId && isValidUuid(excludeId)) {
      params.push(excludeId);
      conditions.push(`a.id <> $${params.length}::uuid`);
    }

    const baseWhere = conditions.join(' AND ');

    if (!q) {
      const countRes = await db.query<{ total: number }>(
        `SELECT COUNT(*)::int AS total FROM kb_articles a WHERE ${baseWhere}`,
        params,
      );
      const total = countRes.rows[0]?.total ?? 0;

      const listParams = [...params, limit, offset];
      const rowsRes = await db.query<RawSearchRow>(
        `SELECT
            a.id,
            a.document_id AS "documentId",
            a.title,
            a.slug,
            a.summary,
            a.tags,
            c.id AS "categoryId",
            c.name AS "categoryName",
            c.slug AS "categorySlug",
            a.visibility,
            a.revision,
            a.author,
            a.updated_at AS "updatedAt",
            a.published_at AS "publishedAt",
            a.views,
            0::float AS "ftScore",
            FALSE AS "partialTitleMatch",
            FALSE AS "partialTagsMatch"
         FROM kb_articles a
         JOIN kb_categories c ON c.id = a.category_id
         WHERE ${baseWhere}
         ORDER BY a.updated_at DESC
         LIMIT $${listParams.length - 1} OFFSET $${listParams.length}`,
        listParams,
      );

      return {
        items: rowsRes.rows.map(mapListRow),
        total,
        page,
        limit,
        mode: 'recentes',
      };
    }

    // Estratégia combinada: FTS em português (com unaccent) + correspondência parcial de todas as palavras em título/tags
    const words = q
      .split(/\s+/)
      .map((w) => w.trim())
      .filter((w) => w.length >= 2)
      .slice(0, 8);

    const searchParams = [...params];
    const qIdx = searchParams.push(q);
    const tsQueryExpr = `plainto_tsquery('portuguese', unaccent($${qIdx}))`;

    let partialAllTitleExpr = 'FALSE';
    let partialAllTagsExpr = 'FALSE';
    let partialMatchExpr = 'FALSE';

    if (words.length > 0) {
      const titleChecks: string[] = [];
      const tagChecks: string[] = [];
      const eitherChecks: string[] = [];
      for (const word of words) {
        const wIdx = searchParams.push(`%${word}%`);
        const tExpr = `unaccent(lower(a.title)) LIKE unaccent(lower($${wIdx}))`;
        const gExpr = `unaccent(lower(array_to_string(a.tags, ' '))) LIKE unaccent(lower($${wIdx}))`;
        titleChecks.push(tExpr);
        tagChecks.push(gExpr);
        eitherChecks.push(`(${tExpr} OR ${gExpr})`);
      }
      partialAllTitleExpr = `(${titleChecks.join(' AND ')})`;
      partialAllTagsExpr = `(${tagChecks.join(' AND ')})`;
      partialMatchExpr = `(${eitherChecks.join(' AND ')})`;
    }

    const combinedSql = `
      WITH matched AS (
        SELECT
          a.id,
          a.document_id AS "documentId",
          a.title,
          a.slug,
          a.summary,
          a.tags,
          c.id AS "categoryId",
          c.name AS "categoryName",
          c.slug AS "categorySlug",
          a.visibility,
          a.revision,
          a.author,
          a.updated_at AS "updatedAt",
          a.published_at AS "publishedAt",
          a.views,
          CASE WHEN a.search_vector @@ ${tsQueryExpr}
               THEN ts_rank_cd(a.search_vector, ${tsQueryExpr})::float
               ELSE 0::float END AS "ftScore",
          ${partialAllTitleExpr} AS "partialTitleMatch",
          ${partialAllTagsExpr} AS "partialTagsMatch"
        FROM kb_articles a
        JOIN kb_categories c ON c.id = a.category_id
        WHERE ${baseWhere}
          AND (a.search_vector @@ ${tsQueryExpr} OR ${partialMatchExpr})
        LIMIT 300
      )
      SELECT *,
        ("ftScore" * 10.0 + CASE WHEN "partialTitleMatch" THEN 20 ELSE 0 END + CASE WHEN "partialTagsMatch" THEN 5 ELSE 0 END) AS "finalScore"
      FROM matched
      ORDER BY "finalScore" DESC, "updatedAt" DESC
    `;

    const allRes = await db.query<RawSearchRow & { finalScore: number }>(combinedSql, searchParams);
    const ranked = allRes.rows;
    const hasTextMatch = ranked.some((r) => r.ftScore > 0);
    const paged = ranked.slice(offset, offset + limit);

    return {
      items: paged.map(mapListRow),
      total: ranked.length,
      page,
      limit,
      mode: hasTextMatch ? 'texto' : 'parcial',
    };
  }

  async getBySlug(slug: string, auth?: AuthContext) {
    const db = getPool();
    const params: unknown[] = [slug];
    const visSql = buildVisibilitySql(auth, 'a', params);

    const articleRes = await db.query<{
      id: string;
      documentId: string;
      revision: number;
      title: string;
      slug: string;
      summary: string;
      contentStorageKey: string | null;
      tags: string[];
      categoryId: string;
      categoryName: string;
      categorySlug: string;
      visibility: 'publico' | 'interno';
      allowedDepartmentIds: string[];
      status: 'em_edicao' | 'publicado' | 'revogado';
      author: string;
      createdBy: string;
      publishedAt: Date | null;
      publishedBy: string;
      changeNote: string;
      attachmentUrl: string;
      views: number;
      createdAt: Date;
      updatedAt: Date;
    }>(
      `UPDATE kb_articles a
       SET views = a.views + 1
       FROM kb_categories c
       WHERE a.category_id = c.id
         AND a.status = 'publicado'
         AND a.slug = $1
         AND ${visSql}
       RETURNING
         a.id,
         a.document_id AS "documentId",
         a.revision,
         a.title,
         a.slug,
         a.summary,
         a.content_storage_key AS "contentStorageKey",
         a.tags,
         c.id AS "categoryId",
         c.name AS "categoryName",
         c.slug AS "categorySlug",
         a.visibility,
         a.allowed_department_ids AS "allowedDepartmentIds",
         a.status,
         a.author,
         a.created_by AS "createdBy",
         a.published_at AS "publishedAt",
         a.published_by AS "publishedBy",
         a.change_note AS "changeNote",
         a.attachment_url AS "attachmentUrl",
         a.views,
         a.created_at AS "createdAt",
         a.updated_at AS "updatedAt"`,
      params,
    );

    const row = articleRes.rows[0];
    if (!row) {
      throw httpError(404, 'Artigo não encontrado ou restrito à equipe.', 'KB_ARTICLE_NOT_FOUND');
    }

    const [contentHtml, allowedDeptsRes, attachmentsRes, related] = await Promise.all([
      readKbDocumentHtml(row.contentStorageKey),
      row.allowedDepartmentIds?.length
        ? db.query<{ id: string; name: string; color: string }>(
            `SELECT id, name, color FROM departments WHERE id = ANY($1::uuid[]) ORDER BY name ASC`,
            [row.allowedDepartmentIds],
          )
        : Promise.resolve({ rows: [] }),
      db.query<{
        id: string;
        fileName: string;
        mimeType: string;
        sizeBytes: string;
        uploadedByName: string;
        createdAt: Date;
      }>(
        `SELECT id, file_name AS "fileName", mime_type AS "mimeType", size_bytes::text AS "sizeBytes",
                uploaded_by_name AS "uploadedByName", created_at AS "createdAt"
         FROM kb_attachments
         WHERE article_id = $1
         ORDER BY created_at ASC`,
        [row.id],
      ),
      this.getRelated(row, auth, 5),
    ]);

    const attachments: KbAttachmentResponse[] = attachmentsRes.rows.map((att) => ({
      id: att.id,
      fileName: att.fileName,
      mimeType: att.mimeType,
      sizeBytes: Number(att.sizeBytes || 0),
      url: `/api/kb/attachments/${att.id}`,
      uploadedByName: att.uploadedByName,
      createdAt: att.createdAt,
    }));

    return {
      article: {
        id: row.id,
        documentId: row.documentId,
        revision: row.revision,
        title: row.title,
        slug: row.slug,
        summary: row.summary,
        contentHtml,
        tags: row.tags || [],
        category: {
          id: row.categoryId,
          name: row.categoryName,
          slug: row.categorySlug,
        },
        visibility: row.visibility,
        allowedDepartments: allowedDeptsRes.rows,
        status: row.status,
        author: row.author,
        createdBy: row.createdBy,
        publishedAt: row.publishedAt,
        publishedBy: row.publishedBy,
        changeNote: row.changeNote,
        attachmentUrl: row.attachmentUrl,
        attachments,
        views: row.views,
        createdAt: row.createdAt,
        updatedAt: row.updatedAt,
      },
      related,
    };
  }

  private async getRelated(
    article: { id: string; title: string; tags: string[]; categoryId: string },
    auth: AuthContext | undefined,
    limit = 5,
  ): Promise<KbArticleListItemResponse[]> {
    const terms = [article.title, ...(article.tags || [])].join(' ').trim();
    const { items } = await this.search(
      { q: terms, category: '', page: 1, limit: limit * 3 },
      auth,
      article.id,
    );

    const sameCat = (item: KbArticleListItemResponse) =>
      item.category.id === article.categoryId ? 1 : 0;

    const ranked = [...items].sort((a, b) => sameCat(b) - sameCat(a));
    if (ranked.length >= limit) return ranked.slice(0, limit);

    // Completa com artigos mais recentes da mesma categoria
    const excludeIds = [article.id, ...ranked.map((r) => r.id)];
    const db = getPool();
    const params: unknown[] = [article.categoryId, excludeIds];
    const visSql = buildVisibilitySql(auth, 'a', params);
    const remLimitIdx = params.push(limit - ranked.length);

    const fillRes = await db.query<RawSearchRow>(
      `SELECT
          a.id,
          a.document_id AS "documentId",
          a.title,
          a.slug,
          a.summary,
          a.tags,
          c.id AS "categoryId",
          c.name AS "categoryName",
          c.slug AS "categorySlug",
          a.visibility,
          a.revision,
          a.author,
          a.updated_at AS "updatedAt",
          a.published_at AS "publishedAt",
          a.views,
          0::float AS "ftScore",
          FALSE AS "partialTitleMatch",
          FALSE AS "partialTagsMatch"
       FROM kb_articles a
       JOIN kb_categories c ON c.id = a.category_id
       WHERE a.status = 'publicado'
         AND a.category_id = $1::uuid
         AND NOT (a.id = ANY($2::uuid[]))
         AND ${visSql}
       ORDER BY a.updated_at DESC
       LIMIT $${remLimitIdx}`,
      params,
    );

    return [...ranked, ...fillRes.rows.map(mapListRow)];
  }
}
