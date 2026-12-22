import { getPool, getRepository } from '@raymondfox/lite-orm';
import { KbCategory } from '../../../entities';
import { httpError } from '../../../utils/http-error.util';
import { AuthContext, buildVisibilitySql, slugifyKb } from '../../../utils/kb.util';
import { CreateKbCategoryDTO, UpdateKbCategoryDTO } from './kbCategoriesDTO';

export interface KbCategoryWithCount {
  id: string;
  name: string;
  slug: string;
  description: string;
  order: number;
  total: number;
  createdAt: Date;
  updatedAt: Date;
}

export default class KbCategoriesUseCase {
  async list(auth?: AuthContext): Promise<KbCategoryWithCount[]> {
    const db = getPool();
    const params: unknown[] = [];
    const visSql = buildVisibilitySql(auth, 'a', params);

    const result = await db.query<KbCategoryWithCount>(
      `SELECT
          c.id,
          c.name,
          c.slug,
          c.description,
          c.sort_order AS "order",
          COALESCE(cnt.total, 0)::int AS total,
          c.created_at AS "createdAt",
          c.updated_at AS "updatedAt"
       FROM kb_categories c
       LEFT JOIN (
         SELECT a.category_id, COUNT(*)::int AS total
         FROM kb_articles a
         WHERE a.status = 'publicado' AND ${visSql}
         GROUP BY a.category_id
       ) cnt ON cnt.category_id = c.id
       ORDER BY c.sort_order ASC, c.name ASC`,
      params,
    );

    // Visitante não vê categorias que só possuem artigos internos
    return auth ? result.rows : result.rows.filter((c) => c.total > 0);
  }

  async create(dto: CreateKbCategoryDTO) {
    const repo = getRepository(KbCategory);
    const slug = await this.uniqueSlug(dto.name);
    const created = await repo.insert({
      name: dto.name.trim(),
      slug,
      description: (dto.description || '').trim(),
      sortOrder: dto.order ?? 0,
    });
    return this.serialize(created, 0);
  }

  async update(id: string, dto: UpdateKbCategoryDTO) {
    const repo = getRepository(KbCategory);
    const existing = await repo.findById(id);
    if (!existing) {
      throw httpError(404, 'Categoria não encontrada.', 'KB_CATEGORY_NOT_FOUND');
    }

    const patch: Partial<KbCategory> = {};
    if (dto.name !== undefined) {
      patch.name = dto.name.trim();
      patch.slug = await this.uniqueSlug(dto.name, id);
    }
    if (dto.description !== undefined) {
      patch.description = dto.description.trim();
    }
    if (dto.order !== undefined) {
      patch.sortOrder = dto.order;
    }

    const [updated] = await repo.update({ id }, patch);
    return this.serialize(updated ?? { ...existing, ...patch });
  }

  async remove(id: string): Promise<void> {
    const db = getPool();
    const repo = getRepository(KbCategory);
    const existing = await repo.findById(id);
    if (!existing) {
      throw httpError(404, 'Categoria não encontrada.', 'KB_CATEGORY_NOT_FOUND');
    }

    const countRes = await db.query<{ total: number }>(
      `SELECT COUNT(*)::int AS total FROM kb_articles WHERE category_id = $1`,
      [id],
    );
    const inUse = countRes.rows[0]?.total ?? 0;
    if (inUse > 0) {
      throw httpError(
        409,
        `Categoria possui ${inUse} revisão(ões) de artigo vinculada(s). Mova os artigos antes de excluir.`,
        'KB_CATEGORY_IN_USE',
      );
    }

    await repo.delete({ id });
  }

  private async uniqueSlug(name: string, excludeId?: string): Promise<string> {
    const db = getPool();
    const base = slugifyKb(name, 'categoria');
    let slug = base;
    for (let i = 2; i < 200; i++) {
      const params: unknown[] = [slug];
      let sql = `SELECT 1 FROM kb_categories WHERE slug = $1`;
      if (excludeId) {
        params.push(excludeId);
        sql += ` AND id <> $2`;
      }
      sql += ` LIMIT 1`;
      const exists = await db.query(sql, params);
      if (exists.rowCount === 0) return slug;
      slug = `${base}-${i}`;
    }
    return `${base}-${Date.now()}`;
  }

  private serialize(cat: KbCategory, total?: number) {
    return {
      id: cat.id,
      name: cat.name,
      slug: cat.slug,
      description: cat.description,
      order: cat.sortOrder,
      ...(total !== undefined ? { total } : {}),
      createdAt: cat.createdAt,
      updatedAt: cat.updatedAt,
    };
  }
}
