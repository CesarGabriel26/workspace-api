import { randomUUID } from 'crypto';
import { getPool } from '@raymondfox/lite-orm';
import { KbArticleStatus, KbVisibility } from '../../../entities';
import { httpError } from '../../../utils/http-error.util';
import {
  AuthContext,
  buildAdminAccessSql,
  buildKbDocumentStorageKey,
  cleanKbHtml,
  cleanupOrphanKbMediaForDocument,
  deleteKbStorageObjectSafe,
  extractAndUploadInlineImages,
  htmlToPlainText,
  linkMediaReferencesToDocument,
  makeKbSummary,
  normalizeTags,
  normalizeUuidArray,
  readKbDocumentHtml,
  saveKbDocumentHtml,
  uniqueKbSlug,
} from '../../../utils/kb.util';
import {
  ListKbAdminArticlesDTO,
  RevokeKbArticleDTO,
  SaveKbArticleDTO,
  UpdateKbPermissionsDTO,
} from './kbAdminArticlesDTO';

type RequiredAuth = NonNullable<AuthContext>;

interface ArticleRow {
  id: string;
  documentId: string;
  revision: number;
  revisedFromId: string | null;
  title: string;
  slug: string;
  summary: string;
  contentStorageKey: string | null;
  contentText: string;
  tags: string[];
  categoryId: string;
  categoryName: string;
  categorySlug: string;
  visibility: KbVisibility;
  allowedDepartmentIds: string[];
  allowedUserIds: string[];
  permissionsUpdatedAt: Date | null;
  permissionsUpdatedBy: string;
  status: KbArticleStatus;
  author: string;
  createdBy: string;
  createdById: string | null;
  publishedAt: Date | null;
  publishedBy: string;
  revokedAt: Date | null;
  revokedBy: string;
  revokeReason: string;
  changeNote: string;
  attachmentUrl: string;
  views: number;
  createdAt: Date;
  updatedAt: Date;
}

const ARTICLE_SELECT = `
  a.id,
  a.document_id AS "documentId",
  a.revision,
  a.revised_from_id AS "revisedFromId",
  a.title,
  a.slug,
  a.summary,
  a.content_storage_key AS "contentStorageKey",
  a.content_text AS "contentText",
  a.tags,
  a.category_id AS "categoryId",
  c.name AS "categoryName",
  c.slug AS "categorySlug",
  a.visibility,
  a.allowed_department_ids AS "allowedDepartmentIds",
  a.allowed_user_ids AS "allowedUserIds",
  a.permissions_updated_at AS "permissionsUpdatedAt",
  a.permissions_updated_by AS "permissionsUpdatedBy",
  a.status,
  a.author,
  a.created_by AS "createdBy",
  a.created_by_id AS "createdById",
  a.published_at AS "publishedAt",
  a.published_by AS "publishedBy",
  a.revoked_at AS "revokedAt",
  a.revoked_by AS "revokedBy",
  a.revoke_reason AS "revokeReason",
  a.change_note AS "changeNote",
  a.attachment_url AS "attachmentUrl",
  a.views,
  a.created_at AS "createdAt",
  a.updated_at AS "updatedAt"
`;

export default class KbAdminArticlesUseCase {
  async loadAccessibleRow(id: string, auth: RequiredAuth): Promise<ArticleRow> {
    const db = getPool();
    const params: unknown[] = [id];
    const accessSql = buildAdminAccessSql(auth, 'a', params);
    const res = await db.query<ArticleRow>(
      `SELECT ${ARTICLE_SELECT}
       FROM kb_articles a
       JOIN kb_categories c ON c.id = a.category_id
       WHERE a.id = $1::uuid AND ${accessSql}
       LIMIT 1`,
      params,
    );
    const row = res.rows[0];
    if (!row) {
      throw httpError(404, 'Artigo não encontrado ou sem permissão.', 'KB_ARTICLE_NOT_FOUND');
    }
    return row;
  }

  private async hydrateArticle(row: ArticleRow) {
    const db = getPool();
    const [contentHtml, attachmentsRes] = await Promise.all([
      readKbDocumentHtml(row.contentStorageKey),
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
         WHERE article_id = $1::uuid
         ORDER BY created_at ASC`,
        [row.id],
      ),
    ]);

    return {
      id: row.id,
      documentId: row.documentId,
      revision: row.revision,
      revisedFromId: row.revisedFromId,
      title: row.title,
      slug: row.slug,
      summary: row.summary,
      contentHtml,
      contentStorageKey: row.contentStorageKey,
      tags: row.tags || [],
      categoryId: row.categoryId,
      category: {
        id: row.categoryId,
        name: row.categoryName,
        slug: row.categorySlug,
      },
      visibility: row.visibility,
      allowedDepartmentIds: row.allowedDepartmentIds || [],
      allowedUserIds: row.allowedUserIds || [],
      permissionsUpdatedAt: row.permissionsUpdatedAt,
      permissionsUpdatedBy: row.permissionsUpdatedBy,
      status: row.status,
      author: row.author,
      createdBy: row.createdBy,
      createdById: row.createdById,
      publishedAt: row.publishedAt,
      publishedBy: row.publishedBy,
      revokedAt: row.revokedAt,
      revokedBy: row.revokedBy,
      revokeReason: row.revokeReason,
      changeNote: row.changeNote,
      attachmentUrl: row.attachmentUrl,
      attachments: attachmentsRes.rows.map((att) => ({
        id: att.id,
        fileName: att.fileName,
        mimeType: att.mimeType,
        sizeBytes: Number(att.sizeBytes || 0),
        url: `/api/kb/attachments/${att.id}`,
        uploadedByName: att.uploadedByName,
        createdAt: att.createdAt,
      })),
      views: row.views,
      createdAt: row.createdAt,
      updatedAt: row.updatedAt,
    };
  }

  async list(dto: ListKbAdminArticlesDTO, auth: RequiredAuth) {
    const db = getPool();
    const params: unknown[] = [];
    const conditions: string[] = [buildAdminAccessSql(auth, 'a', params)];

    if (dto.q) {
      params.push(`%${dto.q}%`);
      conditions.push(`unaccent(lower(a.title)) LIKE unaccent(lower($${params.length}))`);
    }
    if (dto.category) {
      params.push(dto.category);
      conditions.push(`a.category_id = $${params.length}::uuid`);
    }
    if (dto.visibility) {
      params.push(dto.visibility);
      conditions.push(`a.visibility = $${params.length}`);
    }
    if (dto.status) {
      params.push(dto.status);
      conditions.push(`a.status = $${params.length}`);
    }

    const whereSql = conditions.join(' AND ');

    if (dto.allRevisions || dto.todas) {
      const res = await db.query(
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
            a.status,
            a.revision,
            1::int AS revisions,
            a.author,
            a.updated_at AS "updatedAt",
            a.published_at AS "publishedAt",
            a.views
         FROM kb_articles a
         JOIN kb_categories c ON c.id = a.category_id
         WHERE ${whereSql}
         ORDER BY a.updated_at DESC
         LIMIT 500`,
        params,
      );
      return res.rows.map((r) => ({
        id: r.id,
        documentId: r.documentId,
        title: r.title,
        slug: r.slug,
        summary: r.summary,
        tags: r.tags || [],
        category: { id: r.categoryId, name: r.categoryName, slug: r.categorySlug },
        visibility: r.visibility,
        status: r.status,
        revision: r.revision,
        revisions: r.revisions,
        author: r.author,
        updatedAt: r.updatedAt,
        publishedAt: r.publishedAt,
        views: r.views,
      }));
    }

    // Uma linha por documento (revisão mais recente que atende ao filtro + total de revisões do documento)
    const res = await db.query(
      `WITH filtered AS (
         SELECT a.*, COUNT(*) OVER (PARTITION BY a.document_id)::int AS rev_count,
                ROW_NUMBER() OVER (PARTITION BY a.document_id ORDER BY a.revision DESC) AS rn
         FROM kb_articles a
         WHERE ${whereSql}
       )
       SELECT
          f.id,
          f.document_id AS "documentId",
          f.title,
          f.slug,
          f.summary,
          f.tags,
          c.id AS "categoryId",
          c.name AS "categoryName",
          c.slug AS "categorySlug",
          f.visibility,
          f.status,
          f.revision,
          f.rev_count AS revisions,
          f.author,
          f.updated_at AS "updatedAt",
          f.published_at AS "publishedAt",
          f.views
       FROM filtered f
       JOIN kb_categories c ON c.id = f.category_id
       WHERE f.rn = 1
       ORDER BY f.updated_at DESC
       LIMIT 500`,
      params,
    );

    return res.rows.map((r) => ({
      id: r.id,
      documentId: r.documentId,
      title: r.title,
      slug: r.slug,
      summary: r.summary,
      tags: r.tags || [],
      category: { id: r.categoryId, name: r.categoryName, slug: r.categorySlug },
      visibility: r.visibility,
      status: r.status,
      revision: r.revision,
      revisions: r.revisions,
      author: r.author,
      updatedAt: r.updatedAt,
      publishedAt: r.publishedAt,
      views: r.views,
    }));
  }

  async getById(id: string, auth: RequiredAuth) {
    const row = await this.loadAccessibleRow(id, auth);
    return this.hydrateArticle(row);
  }

  async listRevisions(id: string, auth: RequiredAuth) {
    const row = await this.loadAccessibleRow(id, auth);
    const db = getPool();
    const res = await db.query(
      `SELECT
          id,
          revision,
          status,
          title,
          author,
          created_by AS "createdBy",
          change_note AS "changeNote",
          created_at AS "createdAt",
          updated_at AS "updatedAt",
          published_at AS "publishedAt",
          published_by AS "publishedBy",
          revoked_at AS "revokedAt",
          revoked_by AS "revokedBy",
          revoke_reason AS "revokeReason"
       FROM kb_articles
       WHERE document_id = $1::uuid
       ORDER BY revision DESC`,
      [row.documentId],
    );
    return res.rows;
  }

  async create(dto: SaveKbArticleDTO, auth: RequiredAuth) {
    const db = getPool();
    const title = String(dto.title || '').trim();
    const categoryId = String(dto.categoryId || '').trim();
    if (!title || !categoryId) {
      throw httpError(400, 'Título e categoria são obrigatórios.', 'KB_VALIDATION_ERROR');
    }

    const catCheck = await db.query(`SELECT id FROM kb_categories WHERE id = $1::uuid LIMIT 1`, [categoryId]);
    if (catCheck.rowCount === 0) {
      throw httpError(400, 'Categoria informada não existe.', 'KB_CATEGORY_NOT_FOUND');
    }

    const id = randomUUID();
    const documentId = id;
    const slug = await uniqueKbSlug(title, documentId);

    const sanitized = cleanKbHtml(dto.contentHtml || '');
    const processedHtml = await extractAndUploadInlineImages(sanitized, documentId, auth.userId);
    const contentText = htmlToPlainText(processedHtml);
    const summary = (dto.summary || '').trim() || makeKbSummary(contentText);
    const tags = normalizeTags(dto.tags);

    const visibility: KbVisibility = dto.visibility === 'interno' ? 'interno' : 'publico';
    const allowedDepartmentIds = visibility === 'interno' ? normalizeUuidArray(dto.allowedDepartmentIds) : [];
    const allowedUserIds = visibility === 'interno' ? normalizeUuidArray(dto.allowedUserIds) : [];

    const storageKey = buildKbDocumentStorageKey(documentId, 1, id);
    await saveKbDocumentHtml(storageKey, processedHtml);

    await db.query(
      `INSERT INTO kb_articles (
          id, document_id, revision, title, slug, summary,
          content_storage_key, content_text, tags, category_id,
          visibility, allowed_department_ids, allowed_user_ids,
          status, author, created_by, created_by_id,
          change_note, attachment_url, views
       ) VALUES (
          $1::uuid, $2::uuid, 1, $3, $4, $5,
          $6, $7, $8::text[], $9::uuid,
          $10, $11::uuid[], $12::uuid[],
          'em_edicao', $13, $14, $15::uuid,
          $16, $17, 0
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
        allowedDepartmentIds,
        allowedUserIds,
        auth.username,
        auth.username,
        auth.userId,
        (dto.changeNote || '').trim(),
        (dto.attachmentUrl || '').trim(),
      ],
    );

    await linkMediaReferencesToDocument(processedHtml, documentId);

    const created = await this.loadAccessibleRow(id, auth);
    return this.hydrateArticle(created);
  }

  async update(id: string, dto: SaveKbArticleDTO, auth: RequiredAuth) {
    const db = getPool();
    const existing = await this.loadAccessibleRow(id, auth);

    if (existing.status !== 'em_edicao') {
      throw httpError(
        409,
        'Artigo publicado ou revogado não pode ser editado. Crie uma revisão.',
        'KB_NOT_EDITABLE',
      );
    }

    const title = dto.title !== undefined ? String(dto.title).trim() : existing.title;
    if (!title) {
      throw httpError(400, 'O título não pode ficar vazio.', 'KB_VALIDATION_ERROR');
    }

    let categoryId = existing.categoryId;
    if (dto.categoryId !== undefined && dto.categoryId !== existing.categoryId) {
      const catCheck = await db.query(`SELECT id FROM kb_categories WHERE id = $1::uuid LIMIT 1`, [
        dto.categoryId,
      ]);
      if (catCheck.rowCount === 0) {
        throw httpError(400, 'Categoria informada não existe.', 'KB_CATEGORY_NOT_FOUND');
      }
      categoryId = dto.categoryId;
    }

    let slug = existing.slug;
    if (dto.title !== undefined && title !== existing.title) {
      const everPublished = await db.query(
        `SELECT 1 FROM kb_articles WHERE document_id = $1::uuid AND published_at IS NOT NULL LIMIT 1`,
        [existing.documentId],
      );
      if (everPublished.rowCount === 0) {
        slug = await uniqueKbSlug(title, existing.documentId);
      }
    }

    let storageKey =
      existing.contentStorageKey ||
      buildKbDocumentStorageKey(existing.documentId, existing.revision, existing.id);
    let contentText = existing.contentText;
    let processedHtml: string | null = null;

    if (dto.contentHtml !== undefined) {
      const sanitized = cleanKbHtml(dto.contentHtml);
      processedHtml = await extractAndUploadInlineImages(sanitized, existing.documentId, auth.userId);
      contentText = htmlToPlainText(processedHtml);
      await saveKbDocumentHtml(storageKey, processedHtml);
    }

    const summary =
      dto.summary !== undefined
        ? dto.summary.trim() || makeKbSummary(contentText)
        : existing.summary || makeKbSummary(contentText);

    const tags = dto.tags !== undefined ? normalizeTags(dto.tags) : existing.tags;
    const attachmentUrl =
      dto.attachmentUrl !== undefined ? dto.attachmentUrl.trim() : existing.attachmentUrl;
    const changeNote = dto.changeNote !== undefined ? dto.changeNote.trim() : existing.changeNote;

    await db.query(
      `UPDATE kb_articles
       SET title = $2,
           slug = $3,
           summary = $4,
           content_storage_key = $5,
           content_text = $6,
           tags = $7::text[],
           category_id = $8::uuid,
           attachment_url = $9,
           change_note = $10,
           author = $11
       WHERE id = $1::uuid`,
      [
        id,
        title,
        slug,
        summary,
        storageKey,
        contentText,
        tags,
        categoryId,
        attachmentUrl,
        changeNote,
        auth.username,
      ],
    );

    if (processedHtml !== null) {
      await linkMediaReferencesToDocument(processedHtml, existing.documentId);
      await cleanupOrphanKbMediaForDocument(existing.documentId).catch(() => undefined);
    }

    const updated = await this.loadAccessibleRow(id, auth);
    return this.hydrateArticle(updated);
  }

  /**
   * Altera visibilidade e permissões (departamentos e usuários) em TODAS as revisões
   * do documento sem precisar criar nova revisão.
   */
  async updatePermissions(id: string, dto: UpdateKbPermissionsDTO, auth: RequiredAuth) {
    const db = getPool();
    const existing = await this.loadAccessibleRow(id, auth);

    const visibility: KbVisibility = dto.visibility === 'interno' ? 'interno' : 'publico';
    const allowedDepartmentIds =
      visibility === 'interno' ? normalizeUuidArray(dto.allowedDepartmentIds) : [];
    const allowedUserIds = visibility === 'interno' ? normalizeUuidArray(dto.allowedUserIds) : [];

    await db.query(
      `UPDATE kb_articles
       SET visibility = $2,
           allowed_department_ids = $3::uuid[],
           allowed_user_ids = $4::uuid[],
           permissions_updated_at = NOW(),
           permissions_updated_by = $5
       WHERE document_id = $1::uuid`,
      [existing.documentId, visibility, allowedDepartmentIds, allowedUserIds, auth.username],
    );

    const updated = await this.loadAccessibleRow(id, auth);
    return this.hydrateArticle(updated);
  }

  /**
   * Publica a revisão em edição e revoga atomicamente a revisão publicada anterior.
   */
  async publish(id: string, auth: RequiredAuth) {
    const db = getPool();
    const existing = await this.loadAccessibleRow(id, auth);

    if (existing.status !== 'em_edicao') {
      throw httpError(409, 'Só é possível publicar uma revisão em edição.', 'KB_NOT_EDITABLE');
    }
    if (!existing.contentText || !existing.contentText.trim()) {
      throw httpError(400, 'O artigo está sem conteúdo.', 'KB_EMPTY_CONTENT');
    }

    const client = await db.connect();
    try {
      await client.query('BEGIN');

      const prevRes = await client.query<{ id: string; views: number }>(
        `SELECT id, views FROM kb_articles
         WHERE document_id = $1::uuid AND status = 'publicado'
         FOR UPDATE`,
        [existing.documentId],
      );
      const prev = prevRes.rows[0];
      const carryViews = prev ? Math.max(existing.views, prev.views) : existing.views;

      if (prev) {
        await client.query(
          `UPDATE kb_articles
           SET status = 'revogado',
               revoked_at = NOW(),
               revoked_by = $2,
               revoke_reason = $3
           WHERE id = $1::uuid`,
          [prev.id, auth.username, `Substituída pela revisão ${existing.revision}`],
        );
      }

      await client.query(
        `UPDATE kb_articles
         SET status = 'publicado',
             published_at = NOW(),
             published_by = $2,
             views = $3
         WHERE id = $1::uuid`,
        [existing.id, auth.username, carryViews],
      );

      await client.query('COMMIT');
    } catch (error) {
      await client.query('ROLLBACK');
      throw error;
    } finally {
      client.release();
    }

    const published = await this.loadAccessibleRow(id, auth);
    return this.hydrateArticle(published);
  }

  /**
   * Revoga (tira do ar) a revisão publicada. Nada é excluído. (Apenas admin)
   */
  async revoke(id: string, dto: RevokeKbArticleDTO, auth: RequiredAuth) {
    const db = getPool();
    const existing = await this.loadAccessibleRow(id, auth);

    if (existing.status !== 'publicado') {
      throw httpError(409, 'Só é possível revogar uma revisão publicada.', 'KB_NOT_PUBLISHED');
    }
    const reason = String(dto.reason || dto.motivo || '').trim();
    if (!reason) {
      throw httpError(400, 'Informe o motivo da revogação.', 'KB_REVOKE_REASON_REQUIRED');
    }

    await db.query(
      `UPDATE kb_articles
       SET status = 'revogado',
           revoked_at = NOW(),
           revoked_by = $2,
           revoke_reason = $3
       WHERE id = $1::uuid`,
      [existing.id, auth.username, reason],
    );

    const revoked = await this.loadAccessibleRow(id, auth);
    return this.hydrateArticle(revoked);
  }

  /**
   * Cria uma nova revisão (cópia em edição no PostgreSQL e no) a partir de
   * uma revisão publicada ou revogada.
   */
  async createRevision(id: string, auth: RequiredAuth) {
    const db = getPool();
    const source = await this.loadAccessibleRow(id, auth);

    if (source.status === 'em_edicao') {
      throw httpError(409, 'Esta revisão já está em edição.', 'KB_ALREADY_DRAFT');
    }

    const existingDraft = await db.query<{ id: string; revision: number }>(
      `SELECT id, revision FROM kb_articles
       WHERE document_id = $1::uuid AND status = 'em_edicao'
       LIMIT 1`,
      [source.documentId],
    );
    if (existingDraft.rows[0]) {
      const err: any = httpError(
        409,
        `Já existe a revisão ${existingDraft.rows[0].revision} em edição.`,
        'KB_DRAFT_EXISTS',
      );
      err.draftId = existingDraft.rows[0].id;
      throw err;
    }

    const maxRevRes = await db.query<{ maxRev: number }>(
      `SELECT COALESCE(MAX(revision), 0)::int AS "maxRev" FROM kb_articles WHERE document_id = $1::uuid`,
      [source.documentId],
    );
    const nextRevision = (maxRevRes.rows[0]?.maxRev ?? source.revision) + 1;
    const newId = randomUUID();

    // Clona o documento HTML no para a nova revisão
    const sourceHtml = await readKbDocumentHtml(source.contentStorageKey);
    const newStorageKey = buildKbDocumentStorageKey(source.documentId, nextRevision, newId);
    await saveKbDocumentHtml(newStorageKey, sourceHtml);

    await db.query(
      `INSERT INTO kb_articles (
          id, document_id, revision, revised_from_id,
          title, slug, summary, content_storage_key, content_text,
          tags, category_id, visibility, allowed_department_ids, allowed_user_ids,
          status, author, created_by, created_by_id,
          attachment_url, change_note, views
       ) VALUES (
          $1::uuid, $2::uuid, $3, $4::uuid,
          $5, $6, $7, $8, $9,
          $10::text[], $11::uuid, $12, $13::uuid[], $14::uuid[],
          'em_edicao', $15, $16, $17::uuid,
          $18, '', 0
       )`,
      [
        newId,
        source.documentId,
        nextRevision,
        source.id,
        source.title,
        source.slug,
        source.summary,
        newStorageKey,
        source.contentText,
        source.tags || [],
        source.categoryId,
        source.visibility,
        source.allowedDepartmentIds || [],
        source.allowedUserIds || [],
        auth.username,
        auth.username,
        auth.userId,
        source.attachmentUrl,
      ],
    );

    // Clona metadados dos anexos da revisão de origem (reutilizando a mesma chave no S3)
    await db.query(
      `INSERT INTO kb_attachments (article_id, document_id, storage_key, file_name, mime_type, size_bytes, uploaded_by_id, uploaded_by_name)
       SELECT $1::uuid, document_id, storage_key, file_name, mime_type, size_bytes, uploaded_by_id, uploaded_by_name
       FROM kb_attachments
       WHERE article_id = $2::uuid`,
      [newId, source.id],
    );

    const created = await this.loadAccessibleRow(newId, auth);
    return this.hydrateArticle(created);
  }

  /**
   * Descarta uma revisão em edição. Artigos publicados ou revogados nunca são excluídos.
   */
  async discard(id: string, auth: RequiredAuth): Promise<void> {
    const db = getPool();
    const existing = await this.loadAccessibleRow(id, auth);

    if (existing.status !== 'em_edicao') {
      throw httpError(
        409,
        'Artigos publicados ou revogados não podem ser excluídos. Use Revogar.',
        'KB_CANNOT_DELETE',
      );
    }

    const attKeysRes = await db.query<{ storageKey: string }>(
      `SELECT storage_key AS "storageKey" FROM kb_attachments WHERE article_id = $1::uuid`,
      [id],
    );
    const attKeys = attKeysRes.rows.map((r) => r.storageKey);

    await db.query(`DELETE FROM kb_articles WHERE id = $1::uuid`, [id]);

    // Remove o HTML do rascunho no
    await deleteKbStorageObjectSafe(existing.contentStorageKey);

    // Remove anexos do S3 apenas se nenhuma outra revisão ainda os referencia
    for (const key of attKeys) {
      const stillUsed = await db.query(
        `SELECT 1 FROM kb_attachments WHERE storage_key = $1 LIMIT 1`,
        [key],
      );
      if (stillUsed.rowCount === 0) {
        await deleteKbStorageObjectSafe(key);
      }
    }

    // Limpa mídias embutidas no Quill que ficaram órfãs após descartar a revisão
    await cleanupOrphanKbMediaForDocument(existing.documentId).catch(() => undefined);
  }
}
