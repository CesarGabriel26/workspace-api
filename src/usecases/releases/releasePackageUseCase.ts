import { getPool, getRepository } from '@raymondfox/lite-orm';
import { env } from '../../config/env';
import {
  AvailabilityStage,
  ReleasePackage,
  ReleasePackageItem,
  SystemEntity,
} from '../../entities';
import { deleteObject } from '../../infra/storage';
import { socketEmitter } from '../../services/realtime/socket-emitter.service';
import { httpError } from '../../utils/http-error.util';
import { buildOrGetReleasePackageZip } from './package-zip-builder.service';
import { isUuid, VALID_AVAILABILITIES } from './systemUseCase';

export default class ReleasePackageUseCase {
  async listPackages(filters?: { systemId?: string; availability?: string; search?: string }) {
    const db = getPool();
    const params: unknown[] = [];
    const where: string[] = [];

    if (filters?.systemId && isUuid(filters.systemId)) {
      params.push(filters.systemId);
      where.push(`p.system_id = $${params.length}::uuid`);
    }
    if (filters?.availability && VALID_AVAILABILITIES.includes(filters.availability as AvailabilityStage)) {
      params.push(filters.availability);
      where.push(`p.availability = $${params.length}`);
    }
    if (filters?.search?.trim()) {
      params.push(`%${filters.search.trim()}%`);
      where.push(
        `(p.title ILIKE $${params.length} OR s.name ILIKE $${params.length} OR CAST(p.package_number AS TEXT) = $${params.length + 1})`,
      );
      params.push(filters.search.trim());
    }

    const whereSql = where.length ? `WHERE ${where.join(' AND ')}` : '';
    const res = await db.query(
      `SELECT
         p.id,
         p.package_number AS "packageNumber",
         p.system_id AS "systemId",
         s.name AS "systemName",
         s.code AS "systemCode",
         s.legacy_id AS "systemLegacyId",
         p.title,
         p.description,
         p.availability,
         p.release_date AS "releaseDate",
         p.published_at AS "publishedAt",
         p.release_notes AS "releaseNotes",
         p.checklist,
         p.kb_article_id AS "kbArticleId",
         p.created_by_name AS "createdByName",
         p.created_at AS "createdAt",
         p.updated_at AS "updatedAt",
         main_ver.version_string AS "mainVersion",
         (SELECT COUNT(*)::int FROM release_package_items rpi WHERE rpi.package_id = p.id) AS "systemsCount",
         (SELECT COUNT(*)::int FROM developments d WHERE d.target_package_id = p.id) AS "developmentsCount"
       FROM release_packages p
       INNER JOIN systems s ON s.id = p.system_id
       LEFT JOIN release_package_items main_item
         ON main_item.package_id = p.id AND main_item.system_id = p.system_id
       LEFT JOIN system_versions main_ver ON main_ver.id = main_item.system_version_id
       ${whereSql}
       ORDER BY p.package_number DESC`,
      params,
    );

    return res.rows;
  }

  async getPackageDetail(packageId: string) {
    const db = getPool();
    const pkgRes = await db.query(
      `SELECT
         p.id,
         p.package_number AS "packageNumber",
         p.system_id AS "systemId",
         s.name AS "systemName",
         s.code AS "systemCode",
         s.legacy_id AS "systemLegacyId",
         p.title,
         p.description,
         p.availability,
         p.release_date AS "releaseDate",
         p.published_at AS "publishedAt",
         p.release_notes AS "releaseNotes",
         p.checklist,
         p.kb_article_id AS "kbArticleId",
         p.created_by_id AS "createdById",
         p.created_by_name AS "createdByName",
         p.created_at AS "createdAt",
         p.updated_at AS "updatedAt"
       FROM release_packages p
       INNER JOIN systems s ON s.id = p.system_id
       WHERE p.id = $1::uuid
       LIMIT 1`,
      [packageId],
    );
    const pkg = pkgRes.rows[0];
    if (!pkg) throw httpError(404, 'Pacote não encontrado.', 'PACKAGE_NOT_FOUND');

    const [itemsRes, devsRes] = await Promise.all([
      db.query(
        `SELECT
           rpi.id,
           rpi.system_id AS "systemId",
           s.name AS "systemName",
           s.code AS "systemCode",
           s.type AS "systemType",
           s.is_scripts AS "isScripts",
           rpi.system_version_id AS "systemVersionId",
           v.major, v.minor, v.patch, v.build,
           v.version_string AS "versionString",
           v.availability AS "versionAvailability",
           v.artifact_file_name AS "artifactFileName",
           v.artifact_size_bytes AS "artifactSizeBytes",
           v.artifact_storage_key IS NOT NULL AS "hasArtifact",
           rpi.notes
         FROM release_package_items rpi
         INNER JOIN systems s ON s.id = rpi.system_id
         INNER JOIN system_versions v ON v.id = rpi.system_version_id
         WHERE rpi.package_id = $1::uuid
         ORDER BY (s.id = $2::uuid) DESC, s.is_scripts ASC, s.name ASC`,
        [packageId, pkg.systemId],
      ),
      db.query(
        `SELECT
           d.id,
           d.dev_code AS "devCode",
           d.title,
           d.type,
           d.priority,
           d.status,
           d.assigned_to_name AS "assignedToName",
           s.name AS "systemName",
           (SELECT COUNT(DISTINCT COALESCE(dr.company_id::text, dr.client_id::text, dr.id::text))::int
            FROM dev_requests dr WHERE dr.development_id = d.id) AS "clientsCount"
         FROM developments d
         INNER JOIN systems s ON s.id = d.system_id
         WHERE d.target_package_id = $1::uuid
         ORDER BY d.created_at DESC`,
        [packageId],
      ),
    ]);

    return {
      ...pkg,
      items: itemsRes.rows.map((r) => ({
        ...r,
        artifactSizeBytes: Number(r.artifactSizeBytes || 0),
      })),
      developments: devsRes.rows,
    };
  }

  /**
   * Simulação de pacote (evolução de Packages::simulate do Chamados):
   * sugere a versão mais recente do sistema pai + todos os sistemas filhos
   * e lista demandas prontas ainda não vinculadas a nenhum pacote.
   */
  async simulatePackage(systemId: string) {
    const system = await getRepository(SystemEntity).findById(systemId);
    if (!system) throw httpError(404, 'Sistema não encontrado.', 'SYSTEM_NOT_FOUND');

    const db = getPool();
    const [systemsRes, pendingDevsRes] = await Promise.all([
      db.query(
        `SELECT
           s.id AS "systemId",
           s.name AS "systemName",
           s.code AS "systemCode",
           s.type AS "systemType",
           s.is_scripts AS "isScripts",
           lv.id AS "systemVersionId",
           lv.version_string AS "versionString",
           lv.availability AS "versionAvailability",
           lv.artifact_file_name AS "artifactFileName",
           lv.artifact_storage_key IS NOT NULL AS "hasArtifact"
         FROM systems s
         LEFT JOIN LATERAL (
           SELECT id, version_string, availability, artifact_file_name, artifact_storage_key
           FROM system_versions
           WHERE system_id = s.id
           ORDER BY numeric_version DESC
           LIMIT 1
         ) lv ON TRUE
         WHERE s.is_active = TRUE AND (s.id = $1::uuid OR s.parent_system_id = $1::uuid)
         ORDER BY (s.id = $1::uuid) DESC, s.is_scripts ASC, s.name ASC`,
        [systemId],
      ),
      db.query(
        `SELECT
           d.id,
           d.dev_code AS "devCode",
           d.title,
           d.type,
           d.status,
           s.name AS "systemName",
           (SELECT COUNT(DISTINCT COALESCE(dr.company_id::text, dr.client_id::text, dr.id::text))::int
            FROM dev_requests dr WHERE dr.development_id = d.id) AS "clientsCount"
         FROM developments d
         INNER JOIN systems s ON s.id = d.system_id
         WHERE d.target_package_id IS NULL
           AND (s.id = $1::uuid OR s.parent_system_id = $1::uuid)
           AND d.status IN ('a_liberar', 'em_producao', 'conferido', 'entregas_versoes')
         ORDER BY d.updated_at DESC`,
        [systemId],
      ),
    ]);

    return {
      systemId: system.id,
      systemName: system.name,
      suggestedItems: systemsRes.rows,
      pendingDevelopments: pendingDevsRes.rows,
    };
  }

  async createPackage(
    input: {
      systemId: string;
      title: string;
      description?: string;
      availability?: AvailabilityStage;
      releaseDate?: string;
      releaseNotes?: string;
      checklist?: Array<{ id: string; label: string; done: boolean }>;
      items?: Array<{ systemId: string; systemVersionId: string; notes?: string }>;
      developmentIds?: string[];
    },
    actor: { userId: string; username: string },
  ) {
    const title = (input.title || '').trim();
    if (!title) throw httpError(400, 'Título do pacote é obrigatório.', 'PACKAGE_TITLE_REQUIRED');

    const system = await getRepository(SystemEntity).findById(input.systemId);
    if (!system) throw httpError(404, 'Sistema principal não encontrado.', 'SYSTEM_NOT_FOUND');

    const availability: AvailabilityStage = VALID_AVAILABILITIES.includes(
      input.availability as AvailabilityStage,
    )
      ? (input.availability as AvailabilityStage)
      : 'development';

    const checklistValue = Array.isArray(input.checklist)
      ? input.checklist
      : [
          { id: 'scripts', label: 'Scripts de banco validados', done: false },
          { id: 'artifacts', label: 'Executáveis/artefatos anexados', done: false },
          { id: 'notes', label: 'Release notes revisado', done: false },
        ];

    const pkg = await getRepository(ReleasePackage).insert({
      systemId: system.id,
      title,
      description: (input.description || '').trim(),
      availability,
      releaseDate: input.releaseDate || new Date().toISOString().slice(0, 10),
      publishedAt: availability === 'production' ? new Date() : null,
      releaseNotes: (input.releaseNotes || '').trim(),
      checklist: JSON.stringify(checklistValue) as any,
      kbArticleId: null,
      createdById: actor.userId,
      createdByName: actor.username,
    });

    if (input.items?.length) {
      await this.replacePackageItems(pkg.id, input.items);
    }

    if (input.developmentIds?.length) {
      await getPool().query(
        `UPDATE developments SET target_package_id = $1::uuid WHERE id = ANY($2::uuid[])`,
        [pkg.id, input.developmentIds],
      );
    }

    if (availability === 'production') {
      await this.syncProductionPackageSideEffects(pkg.id);
    }

    socketEmitter.emitToTickets('release:updated', { packageId: pkg.id, packageNumber: pkg.packageNumber });
    return this.getPackageDetail(pkg.id);
  }

  async updatePackage(
    packageId: string,
    input: Partial<{
      title: string;
      description: string;
      availability: AvailabilityStage;
      releaseDate: string;
      releaseNotes: string;
      checklist: Array<{ id: string; label: string; done: boolean }>;
      kbArticleId: string | null;
      items: Array<{ systemId: string; systemVersionId: string; notes?: string }>;
    }>,
  ) {
    const repo = getRepository(ReleasePackage);
    const existing = await repo.findById(packageId);
    if (!existing) throw httpError(404, 'Pacote não encontrado.', 'PACKAGE_NOT_FOUND');

    const patch: Record<string, unknown> = {};
    if (input.title !== undefined) {
      const title = input.title.trim();
      if (!title) throw httpError(400, 'Título do pacote não pode ser vazio.', 'PACKAGE_TITLE_REQUIRED');
      patch.title = title;
    }
    if (input.description !== undefined) patch.description = input.description.trim();
    if (input.releaseDate !== undefined && input.releaseDate) patch.releaseDate = input.releaseDate;
    if (input.releaseNotes !== undefined) patch.releaseNotes = input.releaseNotes;
    if (input.checklist !== undefined) patch.checklist = JSON.stringify(input.checklist);
    if (input.kbArticleId !== undefined) patch.kbArticleId = input.kbArticleId || null;

    let promotedToProduction = false;
    if (input.availability !== undefined && VALID_AVAILABILITIES.includes(input.availability)) {
      patch.availability = input.availability;
      if (input.availability === 'production' && existing.availability !== 'production') {
        patch.publishedAt = new Date();
        promotedToProduction = true;
      }
    }

    if (Object.keys(patch).length > 0) {
      await repo.update({ id: packageId }, patch);
    }

    if (input.items !== undefined) {
      await this.replacePackageItems(packageId, input.items);
      // Invalida cache do zip próprio deste pacote no S3
      if (env.storage.enabled) {
        await deleteObject(`releases/zips/${existing.packageNumber}-${existing.packageNumber}.zip`).catch(
          () => undefined,
        );
      }
    }

    if (promotedToProduction) {
      await this.syncProductionPackageSideEffects(packageId);
    }

    socketEmitter.emitToTickets('release:updated', {
      packageId: existing.id,
      packageNumber: existing.packageNumber,
    });
    return this.getPackageDetail(packageId);
  }

  async deletePackage(packageId: string) {
    const repo = getRepository(ReleasePackage);
    const existing = await repo.findById(packageId);
    if (!existing) throw httpError(404, 'Pacote não encontrado.', 'PACKAGE_NOT_FOUND');

    await repo.delete({ id: packageId });
    socketEmitter.emitToTickets('release:deleted', { packageId });
  }

  async replacePackageItems(
    packageId: string,
    items: Array<{ systemId: string; systemVersionId: string; notes?: string }>,
  ) {
    const db = getPool();
    await db.query(`DELETE FROM release_package_items WHERE package_id = $1::uuid`, [packageId]);

    const itemRepo = getRepository(ReleasePackageItem);
    const seenSystems = new Set<string>();
    for (const item of items) {
      if (!item.systemId || !item.systemVersionId || seenSystems.has(item.systemId)) continue;
      seenSystems.add(item.systemId);
      await itemRepo.insert({
        packageId,
        systemId: item.systemId,
        systemVersionId: item.systemVersionId,
        notes: (item.notes || '').trim(),
      });
    }
  }

  private async syncProductionPackageSideEffects(packageId: string) {
    const db = getPool();
    // Promove versões incluídas no pacote para production se ainda não estiverem
    await db.query(
      `UPDATE system_versions
       SET availability = 'production', released_at = COALESCE(released_at, NOW())
       WHERE id IN (SELECT system_version_id FROM release_package_items WHERE package_id = $1::uuid)
         AND availability <> 'production'`,
      [packageId],
    );
    // Marca demandas vinculadas em 'a_liberar' como 'em_producao' e solicitações como 'concluida'
    await db.query(
      `UPDATE developments
       SET status = 'em_producao', completed_at = COALESCE(completed_at, NOW())
       WHERE target_package_id = $1::uuid AND status = 'a_liberar'`,
      [packageId],
    );
    await db.query(
      `UPDATE dev_requests
       SET status = 'concluida'
       WHERE development_id IN (
         SELECT id FROM developments WHERE target_package_id = $1::uuid
       ) AND status = 'aprovada'`,
      [packageId],
    );
  }

  // ---------- Rotas compatíveis com o atualizador do Chamados ----------

  /**
   * GET /packages/latest?id=<systemId|legacyId|code>
   * Retorna EXCLUSIVAMENTE pacotes com availability = 'production'.
   */
  async getLatestProductionPackage(systemIdentifier?: string) {
    const db = getPool();
    let systemId: string | null = null;

    if (systemIdentifier?.trim()) {
      const idStr = systemIdentifier.trim();
      if (isUuid(idStr)) {
        systemId = idStr;
      } else if (/^\d+$/.test(idStr)) {
        const res = await db.query<{ id: string }>(
          `SELECT id FROM systems WHERE legacy_id = $1::int LIMIT 1`,
          [Number(idStr)],
        );
        systemId = res.rows[0]?.id ?? null;
      } else {
        const res = await db.query<{ id: string }>(
          `SELECT id FROM systems WHERE UPPER(code) = UPPER($1) OR LOWER(slug) = LOWER($1) LIMIT 1`,
          [idStr],
        );
        systemId = res.rows[0]?.id ?? null;
      }
      if (!systemId) {
        return null;
      }
    }

    const params: unknown[] = [];
    const sysSql = systemId ? `AND p.system_id = $1::uuid` : '';
    if (systemId) params.push(systemId);

    const res = await db.query<{
      id: string;
      packageNumber: number;
      title: string;
      systemId: string;
      systemName: string;
      publishedAt: Date | null;
      releaseDate: string;
    }>(
      `SELECT
         p.id,
         p.package_number AS "packageNumber",
         p.title,
         p.system_id AS "systemId",
         s.name AS "systemName",
         p.published_at AS "publishedAt",
         p.release_date AS "releaseDate"
       FROM release_packages p
       INNER JOIN systems s ON s.id = p.system_id
       WHERE p.availability = 'production' ${sysSql}
       ORDER BY p.package_number DESC
       LIMIT 1`,
      params,
    );

    return res.rows[0] || null;
  }

  /**
   * GET /packages/:oldPackId/:newPackId
   * - oldPackId === newPackId: pacote recente completo (versoes/<Sistema>.<ext> + versoes/scripts/<versao>.<ext>)
   * - oldPackId < newPackId: atualização incremental (scripts entre oldPackId e newPackId + binários do newPackId)
   * Somente pacotes em 'production' são servidos publicamente; usuários autenticados podem baixar qualquer disponibilidade.
   */
  async buildOrGetPackageZip(
    oldPackNumber: number,
    newPackNumber: number,
    isAuthenticated: boolean,
  ): Promise<{ buffer: Buffer; fileName: string }> {
    return buildOrGetReleasePackageZip(oldPackNumber, newPackNumber, isAuthenticated);
  }

  async listImpactedClients(packageId: string) {
    if (!isUuid(packageId)) {
      throw httpError(404, 'Pacote de versão não encontrado.', 'PACKAGE_NOT_FOUND');
    }
    const db = getPool();
    const pkgRes = await db.query<{
      id: string;
      packageNumber: number;
      title: string;
      availability: string;
      systemName: string;
    }>(
      `SELECT rp.id, rp.package_number AS "packageNumber", rp.title, rp.availability, s.name AS "systemName"
       FROM release_packages rp
       INNER JOIN systems s ON s.id = rp.system_id
       WHERE rp.id = $1::uuid
       LIMIT 1`,
      [packageId],
    );
    const pkg = pkgRes.rows[0];
    if (!pkg) throw httpError(404, 'Pacote de versão não encontrado.', 'PACKAGE_NOT_FOUND');

    const rowsRes = await db.query<{
      requestId: string;
      requestCode: string;
      requestTitle: string;
      devCode: string;
      devTitle: string;
      companyId: string | null;
      companyName: string | null;
      ticketId: string | null;
      ticketCode: number | null;
      clientName: string | null;
      clientPhone: string | null;
    }>(
      `SELECT
         dr.id AS "requestId",
         dr.request_code AS "requestCode",
         dr.title AS "requestTitle",
         d.dev_code AS "devCode",
         d.title AS "devTitle",
         dr.company_id AS "companyId",
         COALESCE(c.trade_name, c.name, dr.company_name) AS "companyName",
         dr.ticket_id AS "ticketId",
         t.code AS "ticketCode",
         cl.name AS "clientName",
         cl.phone AS "clientPhone"
       FROM developments d
       INNER JOIN dev_requests dr ON dr.development_id = d.id
       LEFT JOIN companies c ON c.id = dr.company_id
       LEFT JOIN tickets t ON t.id = dr.ticket_id
       LEFT JOIN clients cl ON cl.id = dr.client_id
       WHERE d.target_package_id = $1::uuid
       ORDER BY c.trade_name ASC NULLS LAST, dr.created_at DESC`,
      [packageId],
    );

    const items = rowsRes.rows.map((r) => ({
      ...r,
      suggestedMessage: `Olá${r.clientName ? ` ${r.clientName}` : ''}! A atualização referente à sua solicitação "${r.requestTitle}" (${r.requestCode}) foi liberada no pacote #${pkg.packageNumber} (${pkg.title}) do sistema ${pkg.systemName}. Qualquer dúvida para atualizar, estamos à disposição!`,
    }));

    return { package: pkg, items };
  }
}
