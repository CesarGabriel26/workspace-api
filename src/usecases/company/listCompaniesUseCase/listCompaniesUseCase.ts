import { getPool } from '@raymondfox/lite-orm';
import { ListCompaniesUseCaseDTO } from './listCompaniesUseCaseDTO';

export default class ListCompaniesUseCase {
  async execute(dto: ListCompaniesUseCaseDTO) {
    const pool = getPool();
    const page = Math.max(1, Number(dto.page) || 1);
    const pageSize = Math.min(200, Math.max(1, Number(dto.pageSize) || 50));
    const offset = (page - 1) * pageSize;

    const conditions: string[] = [];
    const params: unknown[] = [];

    if (dto.isActive !== undefined) {
      params.push(dto.isActive);
      conditions.push(`is_active = $${params.length}`);
    }

    if (dto.hasCnpj === true) {
      conditions.push(`cnpj IS NOT NULL AND BTRIM(cnpj) <> ''`);
    } else if (dto.hasCnpj === false) {
      conditions.push(`(cnpj IS NULL OR BTRIM(cnpj) = '')`);
    }

    const search = dto.search?.trim();
    if (search) {
      const pattern = `%${search}%`;
      params.push(pattern);
      const textIdx = params.length;

      const digits = search.replace(/\D/g, '');
      if (digits.length >= 2) {
        params.push(`%${digits}%`);
        const digitIdx = params.length;
        conditions.push(
          `(
            name ILIKE $${textIdx}
            OR trade_name ILIKE $${textIdx}
            OR code ILIKE $${textIdx}
            OR cnpj ILIKE $${textIdx}
            OR REGEXP_REPLACE(COALESCE(cnpj, ''), '\\D', '', 'g') ILIKE $${digitIdx}
            OR REGEXP_REPLACE(COALESCE(code, ''), '\\D', '', 'g') ILIKE $${digitIdx}
          )`,
        );
      } else {
        conditions.push(
          `(
            name ILIKE $${textIdx}
            OR trade_name ILIKE $${textIdx}
            OR code ILIKE $${textIdx}
            OR cnpj ILIKE $${textIdx}
          )`,
        );
      }
    }

    const whereClause = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';

    const countRes = await pool.query<{ total: string }>(
      `SELECT COUNT(*)::text AS total FROM companies ${whereClause}`,
      params,
    );
    const total = Number(countRes.rows[0]?.total || 0);

    const dataParams = [...params, pageSize, offset];
    const rowsRes = await pool.query<{
      id: string;
      legacy_mongo_id: string | null;
      code: string | null;
      name: string;
      trade_name: string | null;
      cnpj: string | null;
      address: string | null;
      contacts: string[] | null;
      technical_sheet: string | null;
      technical_sheet_updated_by: string | null;
      technical_sheet_updated_at: Date | null;
      external_system_data: Record<string, unknown> | null;
      is_active: boolean;
      created_at: Date;
      updated_at: Date;
    }>(
      `
      SELECT
        id,
        legacy_mongo_id,
        code,
        name,
        trade_name,
        cnpj,
        address,
        contacts,
        technical_sheet,
        technical_sheet_updated_by,
        technical_sheet_updated_at,
        external_system_data,
        is_active,
        created_at,
        updated_at
      FROM companies
      ${whereClause}
      ORDER BY LOWER(COALESCE(NULLIF(BTRIM(trade_name), ''), name)) ASC, code ASC NULLS LAST
      LIMIT $${params.length + 1} OFFSET $${params.length + 2}
      `,
      dataParams,
    );

    const items = rowsRes.rows.map((r) => ({
      id: r.id,
      legacyMongoId: r.legacy_mongo_id,
      code: r.code,
      name: r.name,
      tradeName: r.trade_name,
      cnpj: r.cnpj,
      address: r.address,
      contacts: r.contacts || [],
      technicalSheet: r.technical_sheet,
      technicalSheetUpdatedBy: r.technical_sheet_updated_by,
      technicalSheetUpdatedAt: r.technical_sheet_updated_at,
      externalSystemData: r.external_system_data || {},
      isActive: r.is_active,
      createdAt: r.created_at,
      updatedAt: r.updated_at,
    }));

    return {
      items,
      pagination: {
        pageIndex: page,
        pageSize,
        totalItems: total,
        totalPages: Math.max(1, Math.ceil(total / pageSize)),
      },
    };
  }
}
