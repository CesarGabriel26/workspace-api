import { Router } from 'express';
import requestValidator from '../middleware/request-validator.middleware';
import {
  authMiddleware,
  kbEditorMiddleware,
  optionalAuthMiddleware,
} from '../middleware/auth.middleware';
import { createRateLimiter } from '../middleware/rate-limit.middleware';
import { mediaUploadMiddleware } from '../utils/media.util';
import kbCategoriesController, {
  createKbCategorySchema,
  kbCategoryIdSchema,
  updateKbCategorySchema,
} from '../usecases/knowledge-base/kbCategoriesUseCase';
import kbPublicArticlesController, {
  getKbArticleBySlugSchema,
  searchKbArticlesSchema,
} from '../usecases/knowledge-base/kbPublicArticlesUseCase';
import kbAdminArticlesController, {
  createKbArticleSchema,
  kbArticleIdSchema,
  listKbAdminArticlesSchema,
  revokeKbArticleSchema,
  updateKbArticleSchema,
  updateKbPermissionsSchema,
} from '../usecases/knowledge-base/kbAdminArticlesUseCase';
import kbMediaController, {
  kbArticleAttachmentParamsSchema,
  kbAttachmentIdSchema,
  kbMediaIdSchema,
} from '../usecases/knowledge-base/kbMediaUseCase';

const router = Router();
const kbPublicRateLimiter = createRateLimiter({
  windowMs: 60_000,
  max: 120,
  keyPrefix: 'kb-public',
});

// ---------- Categorias ----------
router.get('/categories', kbPublicRateLimiter, optionalAuthMiddleware, kbCategoriesController.list);
router.post(
  '/categories',
  authMiddleware,
  kbEditorMiddleware,
  requestValidator(createKbCategorySchema),
  kbCategoriesController.create,
);
router.put(
  '/categories/:id',
  authMiddleware,
  kbEditorMiddleware,
  requestValidator(updateKbCategorySchema),
  kbCategoriesController.update,
);
router.delete(
  '/categories/:id',
  authMiddleware,
  kbEditorMiddleware,
  requestValidator(kbCategoryIdSchema),
  kbCategoriesController.remove,
);

// ---------- Leitura e Busca (público + equipe autenticada) ----------
router.get(
  '/articles',
  kbPublicRateLimiter,
  optionalAuthMiddleware,
  requestValidator(searchKbArticlesSchema),
  kbPublicArticlesController.search,
);
router.get(
  '/articles/:slug',
  kbPublicRateLimiter,
  optionalAuthMiddleware,
  requestValidator(getKbArticleBySlugSchema),
  kbPublicArticlesController.getBySlug,
);

// ---------- Mídias embutidas e Anexos no ----------
router.post(
  '/media',
  authMiddleware,
  kbEditorMiddleware,
  mediaUploadMiddleware.single('file'),
  kbMediaController.uploadMedia,
);
router.get(
  '/media/:mediaId',
  optionalAuthMiddleware,
  requestValidator(kbMediaIdSchema),
  kbMediaController.serveMedia,
);
router.get(
  '/attachments/:attachmentId',
  optionalAuthMiddleware,
  requestValidator(kbAttachmentIdSchema),
  kbMediaController.downloadAttachment,
);

// ---------- Painel Editorial e Ciclo de Revisões ----------
router.get(
  '/admin/articles',
  authMiddleware,
  kbEditorMiddleware,
  requestValidator(listKbAdminArticlesSchema),
  kbAdminArticlesController.list,
);
router.get(
  '/admin/articles/:id',
  authMiddleware,
  kbEditorMiddleware,
  requestValidator(kbArticleIdSchema),
  kbAdminArticlesController.getById,
);
router.get(
  '/admin/articles/:id/revisions',
  authMiddleware,
  kbEditorMiddleware,
  requestValidator(kbArticleIdSchema),
  kbAdminArticlesController.listRevisions,
);
router.post(
  '/admin/articles',
  authMiddleware,
  kbEditorMiddleware,
  requestValidator(createKbArticleSchema),
  kbAdminArticlesController.create,
);
router.put(
  '/admin/articles/:id',
  authMiddleware,
  kbEditorMiddleware,
  requestValidator(updateKbArticleSchema),
  kbAdminArticlesController.update,
);
router.put(
  '/admin/articles/:id/permissions',
  authMiddleware,
  kbEditorMiddleware,
  requestValidator(updateKbPermissionsSchema),
  kbAdminArticlesController.updatePermissions,
);
router.post(
  '/admin/articles/:id/publish',
  authMiddleware,
  kbEditorMiddleware,
  requestValidator(kbArticleIdSchema),
  kbAdminArticlesController.publish,
);
router.post(
  '/admin/articles/:id/revoke',
  authMiddleware,
  kbEditorMiddleware,
  requestValidator(revokeKbArticleSchema),
  kbAdminArticlesController.revoke,
);
router.post(
  '/admin/articles/:id/revisions',
  authMiddleware,
  kbEditorMiddleware,
  requestValidator(kbArticleIdSchema),
  kbAdminArticlesController.createRevision,
);
router.delete(
  '/admin/articles/:id',
  authMiddleware,
  kbEditorMiddleware,
  requestValidator(kbArticleIdSchema),
  kbAdminArticlesController.discard,
);
router.post(
  '/admin/articles/:id/attachments',
  authMiddleware,
  kbEditorMiddleware,
  requestValidator(kbArticleIdSchema),
  mediaUploadMiddleware.single('file'),
  kbMediaController.uploadAttachment,
);
router.delete(
  '/admin/articles/:id/attachments/:attachmentId',
  authMiddleware,
  kbEditorMiddleware,
  requestValidator(kbArticleAttachmentParamsSchema),
  kbMediaController.deleteAttachment,
);

export default router;
