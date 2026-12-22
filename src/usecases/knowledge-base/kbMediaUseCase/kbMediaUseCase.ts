import { getPool, getRepository } from '@raymondfox/lite-orm';
import { env } from '../../../config/env';
import { KbAttachment, KbMedia } from '../../../entities';
import { getObjectData, uploadObject } from '../../../infra/storage';
import { isKbEditorRole } from '../../../middleware/auth.middleware';
import { httpError } from '../../../utils/http-error.util';
import {
  AuthContext,
  buildAdminAccessSql,
  buildKbAttachmentStorageKey,
  buildKbMediaStorageKey,
  buildVisibilitySql,
  deleteKbStorageObjectSafe,
  isValidUuid,
} from '../../../utils/kb.util';
import { sanitizeFileName } from '../../../utils/media.util';
import KbAdminArticlesUseCase from '../kbAdminArticlesUseCase/kbAdminArticlesUseCase';

type RequiredAuth = NonNullable<AuthContext>;

export default class KbMediaUseCase {
  private readonly adminArticles = new KbAdminArticlesUseCase();

  async uploadMedia(file: Express.Multer.File | undefined, rawDocumentId: unknown, auth: RequiredAuth) {
    if (!file) {
      throw httpError(400, 'Selecione um arquivo para envio.', 'FILE_REQUIRED');
    }
    if (!env.storage.enabled) {
      throw httpError(503, 'O armazenamento de arquivos (RustFS/S3) não está habilitado.', 'STORAGE_DISABLED');
    }

    const documentId =
      typeof rawDocumentId === 'string' && isValidUuid(rawDocumentId.trim())
        ? rawDocumentId.trim()
        : null;

    const fileName = sanitizeFileName(file.originalname || 'imagem');
    const mimeType = file.mimetype || 'application/octet-stream';
    const storageKey = buildKbMediaStorageKey(fileName);

    await uploadObject({
      key: storageKey,
      body: file.buffer,
      contentType: mimeType,
    });

    const media = await getRepository(KbMedia).insert({
      documentId,
      storageKey,
      fileName,
      mimeType,
      sizeBytes: file.size || file.buffer.length,
      uploadedById: auth.userId,
    });

    return {
      id: media.id,
      url: `/api/kb/media/${media.id}`,
      fileName: media.fileName,
      mimeType: media.mimeType,
      sizeBytes: Number(media.sizeBytes || 0),
    };
  }

  async serveMedia(mediaId: string, auth: AuthContext | undefined, range?: string) {
    if (!env.storage.enabled) {
      throw httpError(503, 'O armazenamento de arquivos não está habilitado.', 'STORAGE_DISABLED');
    }
    const media = await getRepository(KbMedia).findById(mediaId);
    if (!media) {
      throw httpError(404, 'Mídia não encontrada.', 'KB_MEDIA_NOT_FOUND');
    }

    if (media.documentId) {
      const db = getPool();
      const pubCheck = await db.query(
        `SELECT 1 FROM kb_articles WHERE document_id = $1::uuid AND visibility = 'publico' LIMIT 1`,
        [media.documentId],
      );
      if (pubCheck.rowCount === 0) {
        if (!auth) {
          throw httpError(401, 'Autenticação necessária para acessar mídia interna.', 'NO_TOKEN');
        }
        const params: unknown[] = [media.documentId];
        const accessSql = isKbEditorRole(auth.role)
          ? buildAdminAccessSql(auth, 'a', params)
          : buildVisibilitySql(auth, 'a', params);
        const allowed = await db.query(
          `SELECT 1 FROM kb_articles a WHERE a.document_id = $1::uuid AND ${accessSql} LIMIT 1`,
          params,
        );
        if (allowed.rowCount === 0) {
          throw httpError(403, 'Sem permissão para acessar esta mídia.', 'FORBIDDEN');
        }
      }
    }

    const s3Object = await getObjectData(media.storageKey, range);
    return { media, s3Object };
  }

  async uploadAttachment(
    articleId: string,
    file: Express.Multer.File | undefined,
    auth: RequiredAuth,
  ) {
    if (!file) {
      throw httpError(400, 'Selecione um arquivo para anexar.', 'FILE_REQUIRED');
    }
    if (!env.storage.enabled) {
      throw httpError(503, 'O armazenamento de arquivos (RustFS/S3) não está habilitado.', 'STORAGE_DISABLED');
    }

    const article = await this.adminArticles.loadAccessibleRow(articleId, auth);
    if (article.status !== 'em_edicao') {
      throw httpError(
        409,
        'Só é possível anexar arquivos em uma revisão em edição.',
        'KB_NOT_EDITABLE',
      );
    }

    const fileName = sanitizeFileName(file.originalname || 'anexo');
    const mimeType = file.mimetype || 'application/octet-stream';
    const storageKey = buildKbAttachmentStorageKey(article.documentId, article.revision, fileName);

    await uploadObject({
      key: storageKey,
      body: file.buffer,
      contentType: mimeType,
    });

    const created = await getRepository(KbAttachment).insert({
      articleId: article.id,
      documentId: article.documentId,
      storageKey,
      fileName,
      mimeType,
      sizeBytes: file.size || file.buffer.length,
      uploadedById: auth.userId,
      uploadedByName: auth.username,
    });

    return {
      id: created.id,
      fileName: created.fileName,
      mimeType: created.mimeType,
      sizeBytes: Number(created.sizeBytes || 0),
      url: `/api/kb/attachments/${created.id}`,
      uploadedByName: created.uploadedByName,
      createdAt: created.createdAt,
    };
  }

  async deleteAttachment(articleId: string, attachmentId: string, auth: RequiredAuth): Promise<void> {
    const article = await this.adminArticles.loadAccessibleRow(articleId, auth);
    if (article.status !== 'em_edicao') {
      throw httpError(
        409,
        'Só é possível remover anexos de uma revisão em edição.',
        'KB_NOT_EDITABLE',
      );
    }

    const repo = getRepository(KbAttachment);
    const attachment = await repo.findOne({ filters: { id: attachmentId, articleId } });
    if (!attachment) {
      throw httpError(404, 'Anexo não encontrado.', 'KB_ATTACHMENT_NOT_FOUND');
    }

    await repo.delete({ id: attachmentId });

    const db = getPool();
    const stillUsed = await db.query(
      `SELECT 1 FROM kb_attachments WHERE storage_key = $1 LIMIT 1`,
      [attachment.storageKey],
    );
    if (stillUsed.rowCount === 0) {
      await deleteKbStorageObjectSafe(attachment.storageKey);
    }
  }

  async downloadAttachment(attachmentId: string, auth: AuthContext | undefined, range?: string) {
    if (!env.storage.enabled) {
      throw httpError(503, 'O armazenamento de arquivos não está habilitado.', 'STORAGE_DISABLED');
    }
    const db = getPool();
    const attRes = await db.query<{
      id: string;
      articleId: string;
      storageKey: string;
      fileName: string;
      mimeType: string;
      status: string;
    }>(
      `SELECT att.id, att.article_id AS "articleId", att.storage_key AS "storageKey",
              att.file_name AS "fileName", att.mime_type AS "mimeType", a.status
       FROM kb_attachments att
       JOIN kb_articles a ON a.id = att.article_id
       WHERE att.id = $1::uuid
       LIMIT 1`,
      [attachmentId],
    );
    const att = attRes.rows[0];
    if (!att) {
      throw httpError(404, 'Anexo não encontrado.', 'KB_ATTACHMENT_NOT_FOUND');
    }

    const params: unknown[] = [att.articleId];
    let canRead = false;

    if (att.status === 'publicado') {
      const visSql = buildVisibilitySql(auth, 'a', params);
      const check = await db.query(
        `SELECT 1 FROM kb_articles a WHERE a.id = $1::uuid AND ${visSql} LIMIT 1`,
        params,
      );
      canRead = (check.rowCount ?? 0) > 0;
    }

    if (!canRead && auth && isKbEditorRole(auth.role)) {
      const adminParams: unknown[] = [att.articleId];
      const adminSql = buildAdminAccessSql(auth, 'a', adminParams);
      const check = await db.query(
        `SELECT 1 FROM kb_articles a WHERE a.id = $1::uuid AND ${adminSql} LIMIT 1`,
        adminParams,
      );
      canRead = (check.rowCount ?? 0) > 0;
    }

    if (!canRead) {
      throw httpError(
        auth ? 403 : 401,
        auth ? 'Sem permissão para baixar este anexo.' : 'Autenticação necessária.',
        auth ? 'FORBIDDEN' : 'NO_TOKEN',
      );
    }

    const s3Object = await getObjectData(att.storageKey, range);
    return { attachment: att, s3Object };
  }
}
