import path from 'path';
import { randomUUID } from 'crypto';
import { getPool, getRepository } from '@raymondfox/lite-orm';
import slugify from 'slugify';
import { env } from '../../config/env';
import {
  AvailabilityStage,
  SystemEntity,
  SystemType,
  SystemVersion,
} from '../../entities';
import { deleteObject, getObjectData, uploadObject } from '../../infra/storage';
import { httpError } from '../../utils/http-error.util';
import { sanitizeFileName } from '../../utils/media.util';

export const VALID_AVAILABILITIES: AvailabilityStage[] = ['development', 'testing', 'production'];
export const VALID_SYSTEM_TYPES: SystemType[] = [
  'executable',
  'web',
  'api',
  'mobile',
  'library',
  'database',
  'other',
];

export function computeVersionParts(major: number, minor: number, patch: number, build: number) {
  const ma = Math.max(0, Math.floor(Number(major) || 0));
  const mi = Math.max(0, Math.floor(Number(minor) || 0));
  const pa = Math.max(0, Math.floor(Number(patch) || 0));
  const bu = Math.max(0, Math.floor(Number(build) || 0));
  const versionString = `${ma}.${mi}.${pa}.${bu}`;
  const numericVersion = ma * 1_000_000_000 + mi * 1_000_000 + pa * 1_000 + bu;
  return { major: ma, minor: mi, patch: pa, build: bu, versionString, numericVersion };
}

export function isUuid(value: string): boolean {
  return /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(value);
}

export default class SystemUseCase {
  async listSystems(filters?: {
    search?: string;
    availability?: string;
    includeInactive?: boolean;
  }) {
    const db = getPool();
    const params: unknown[] = [];
    const where: string[] = [];

    if (!filters?.includeInactive) {
      where.push('s.is_active = TRUE');
    }
    if (filters?.availability && VALID_AVAILABILITIES.includes(filters.availability as AvailabilityStage)) {
      params.push(filters.availability);
      where.push(`s.availability = $${params.length}`);
    }
    if (filters?.search?.trim()) {
      params.push(`%${filters.search.trim()}%`);
      where.push(`(s.name ILIKE $${params.length} OR s.code ILIKE $${params.length} OR s.description ILIKE $${params.length})`);
    }

    const whereSql = where.length ? `WHERE ${where.join(' AND ')}` : '';

    const res = await db.query(
      `SELECT
         s.id,
         s.legacy_id AS "legacyId",
         s.code,
         s.name,
         s.slug,
         s.type,
         s.parent_system_id AS "parentSystemId",
         ps.name AS "parentSystemName",
         s.is_scripts AS "isScripts",
         s.availability,
         s.color,
         s.description,
         s.is_active AS "isActive",
         s.created_at AS "createdAt",
         s.updated_at AS "updatedAt",
         lv.id AS "latestVersionId",
         lv.version_string AS "latestVersion",
         lv.availability AS "latestVersionAvailability",
         lpv.version_string AS "latestProductionVersion",
         (SELECT COUNT(*)::int FROM system_versions sv WHERE sv.system_id = s.id) AS "versionsCount",
         (SELECT COUNT(*)::int FROM systems ch WHERE ch.parent_system_id = s.id AND ch.is_active = TRUE) AS "childrenCount"
       FROM systems s
       LEFT JOIN systems ps ON ps.id = s.parent_system_id
       LEFT JOIN LATERAL (
         SELECT id, version_string, availability
         FROM system_versions
         WHERE system_id = s.id
         ORDER BY numeric_version DESC
         LIMIT 1
       ) lv ON TRUE
       LEFT JOIN LATERAL (
         SELECT version_string
         FROM system_versions
         WHERE system_id = s.id AND availability = 'production'
         ORDER BY numeric_version DESC
         LIMIT 1
       ) lpv ON TRUE
       ${whereSql}
       ORDER BY (s.parent_system_id IS NOT NULL) ASC, s.name ASC`,
      params,
    );

    return res.rows;
  }

  async createSystem(input: {
    name: string;
    code?: string;
    legacyId?: number | null;
    type?: SystemType;
    parentSystemId?: string | null;
    isScripts?: boolean;
    availability?: AvailabilityStage;
    color?: string;
    description?: string;
  }) {
    const name = (input.name || '').trim();
    if (!name) throw httpError(400, 'Nome do sistema é obrigatório.', 'SYSTEM_NAME_REQUIRED');

    const baseSlug = slugify(name, { lower: true, strict: true }) || 'sistema';
    const code = (input.code?.trim() || baseSlug.toUpperCase().slice(0, 24)).replace(/\s+/g, '_');
    const type: SystemType = VALID_SYSTEM_TYPES.includes(input.type as SystemType)
      ? (input.type as SystemType)
      : 'executable';
    const availability: AvailabilityStage = VALID_AVAILABILITIES.includes(
      input.availability as AvailabilityStage,
    )
      ? (input.availability as AvailabilityStage)
      : 'development';

    const repo = getRepository(SystemEntity);
    let slug = baseSlug;
    const existingSlug = await repo.findOne({ filters: { slug } });
    if (existingSlug) {
      slug = `${baseSlug}-${randomUUID().slice(0, 6)}`;
    }

    const parentSystemId =
      input.parentSystemId && isUuid(input.parentSystemId) ? input.parentSystemId : null;

    const legacyId =
      input.legacyId !== undefined && input.legacyId !== null && Number.isFinite(Number(input.legacyId))
        ? Math.floor(Number(input.legacyId))
        : null;

    try {
      return await repo.insert({
        name,
        code,
        slug,
        legacyId,
        type,
        parentSystemId,
        isScripts: Boolean(input.isScripts),
        availability,
        color: input.color?.trim() || '#6366f1',
        description: (input.description || '').trim(),
        isActive: true,
      });
    } catch (err: any) {
      if (err?.code === '23505') {
        throw httpError(409, 'Já existe um sistema com este código, slug ou ID legado.', 'SYSTEM_DUPLICATE');
      }
      throw err;
    }
  }

  async updateSystem(
    systemId: string,
    input: Partial<{
      name: string;
      code: string;
      legacyId: number | null;
      type: SystemType;
      parentSystemId: string | null;
      isScripts: boolean;
      availability: AvailabilityStage;
      color: string;
      description: string;
      isActive: boolean;
    }>,
  ) {
    const repo = getRepository(SystemEntity);
    const existing = await repo.findById(systemId);
    if (!existing) throw httpError(404, 'Sistema não encontrado.', 'SYSTEM_NOT_FOUND');

    const patch: Record<string, unknown> = {};
    if (input.name !== undefined) {
      const name = input.name.trim();
      if (!name) throw httpError(400, 'Nome do sistema não pode ser vazio.', 'SYSTEM_NAME_REQUIRED');
      patch.name = name;
    }
    if (input.code !== undefined && input.code.trim()) {
      patch.code = input.code.trim().toUpperCase().replace(/\s+/g, '_');
    }
    if (input.legacyId !== undefined) {
      patch.legacyId =
        input.legacyId === null || (input.legacyId as unknown) === ''
          ? null
          : Math.floor(Number(input.legacyId));
    }
    if (input.type !== undefined && VALID_SYSTEM_TYPES.includes(input.type)) {
      patch.type = input.type;
    }
    if (input.parentSystemId !== undefined) {
      if (input.parentSystemId === systemId) {
        throw httpError(400, 'Um sistema não pode ser pai de si mesmo.', 'INVALID_PARENT_SYSTEM');
      }
      patch.parentSystemId =
        input.parentSystemId && isUuid(input.parentSystemId) ? input.parentSystemId : null;
    }
    if (input.isScripts !== undefined) patch.isScripts = Boolean(input.isScripts);
    if (input.availability !== undefined && VALID_AVAILABILITIES.includes(input.availability)) {
      patch.availability = input.availability;
    }
    if (input.color !== undefined) patch.color = input.color.trim() || '#6366f1';
    if (input.description !== undefined) patch.description = input.description.trim();
    if (input.isActive !== undefined) patch.isActive = Boolean(input.isActive);

    try {
      const [updated] = await repo.update({ id: systemId }, patch);
      return updated || existing;
    } catch (err: any) {
      if (err?.code === '23505') {
        throw httpError(409, 'Código ou ID legado já está em uso por outro sistema.', 'SYSTEM_DUPLICATE');
      }
      throw err;
    }
  }

  async deleteSystem(systemId: string) {
    const repo = getRepository(SystemEntity);
    const existing = await repo.findById(systemId);
    if (!existing) throw httpError(404, 'Sistema não encontrado.', 'SYSTEM_NOT_FOUND');

    const db = getPool();
    const used = await db.query<{ cnt: number }>(
      `SELECT (
         (SELECT COUNT(*) FROM release_packages WHERE system_id = $1::uuid) +
         (SELECT COUNT(*) FROM release_package_items WHERE system_id = $1::uuid) +
         (SELECT COUNT(*) FROM dev_requests WHERE system_id = $1::uuid) +
         (SELECT COUNT(*) FROM developments WHERE system_id = $1::uuid)
       )::int AS cnt`,
      [systemId],
    );
    if ((used.rows[0]?.cnt ?? 0) > 0) {
      await repo.update({ id: systemId }, { isActive: false });
      return { archived: true };
    }

    await repo.delete({ id: systemId });
    return { deleted: true };
  }

  // ---------- Versões (MAJOR.MINOR.PATCH.BUILD) ----------

  async listVersions(systemId: string, availability?: string) {
    const db = getPool();
    const params: unknown[] = [systemId];
    let availSql = '';
    if (availability && VALID_AVAILABILITIES.includes(availability as AvailabilityStage)) {
      params.push(availability);
      availSql = `AND v.availability = $${params.length}`;
    }

    const res = await db.query(
      `SELECT
         v.id,
         v.system_id AS "systemId",
         s.name AS "systemName",
         s.is_scripts AS "isScripts",
         v.major,
         v.minor,
         v.patch,
         v.build,
         v.version_string AS "versionString",
         v.numeric_version::text AS "numericVersion",
         v.availability,
         v.summary,
         v.released_at AS "releasedAt",
         v.artifact_storage_key AS "artifactStorageKey",
         v.artifact_file_name AS "artifactFileName",
         v.artifact_size_bytes::bigint AS "artifactSizeBytes",
         v.artifact_mime_type AS "artifactMimeType",
         v.created_by_id AS "createdById",
         v.created_by_name AS "createdByName",
         v.created_at AS "createdAt",
         v.updated_at AS "updatedAt",
         (SELECT COUNT(*)::int FROM release_package_items rpi WHERE rpi.system_version_id = v.id) AS "packagesCount"
       FROM system_versions v
       INNER JOIN systems s ON s.id = v.system_id
       WHERE v.system_id = $1::uuid ${availSql}
       ORDER BY v.numeric_version DESC`,
      params,
    );

    return res.rows.map((r) => ({
      ...r,
      artifactSizeBytes: Number(r.artifactSizeBytes || 0),
    }));
  }

  async createVersion(
    systemId: string,
    input: {
      major: number;
      minor: number;
      patch: number;
      build?: number;
      availability?: AvailabilityStage;
      summary?: string;
    },
    actor: { userId: string; username: string },
  ) {
    const system = await getRepository(SystemEntity).findById(systemId);
    if (!system) throw httpError(404, 'Sistema não encontrado.', 'SYSTEM_NOT_FOUND');

    const parts = computeVersionParts(input.major, input.minor, input.patch, input.build ?? 0);
    const availability: AvailabilityStage = VALID_AVAILABILITIES.includes(
      input.availability as AvailabilityStage,
    )
      ? (input.availability as AvailabilityStage)
      : 'development';

    try {
      return await getRepository(SystemVersion).insert({
        systemId,
        ...parts,
        availability,
        summary: (input.summary || '').trim(),
        releasedAt: availability === 'production' ? new Date() : null,
        artifactStorageKey: null,
        artifactFileName: null,
        artifactSizeBytes: 0,
        artifactMimeType: null,
        createdById: actor.userId,
        createdByName: actor.username,
      });
    } catch (err: any) {
      if (err?.code === '23505') {
        throw httpError(
          409,
          `A versão ${parts.versionString} já existe para ${system.name}.`,
          'VERSION_DUPLICATE',
        );
      }
      throw err;
    }
  }

  async updateVersion(
    systemId: string,
    versionId: string,
    input: Partial<{
      major: number;
      minor: number;
      patch: number;
      build: number;
      availability: AvailabilityStage;
      summary: string;
    }>,
  ) {
    const repo = getRepository(SystemVersion);
    const existing = await repo.findOne({ filters: { id: versionId, systemId } });
    if (!existing) throw httpError(404, 'Versão não encontrada.', 'VERSION_NOT_FOUND');

    const patch: Record<string, unknown> = {};
    if (
      input.major !== undefined ||
      input.minor !== undefined ||
      input.patch !== undefined ||
      input.build !== undefined
    ) {
      const parts = computeVersionParts(
        input.major ?? existing.major,
        input.minor ?? existing.minor,
        input.patch ?? existing.patch,
        input.build ?? existing.build,
      );
      Object.assign(patch, parts);
    }

    if (input.availability !== undefined && VALID_AVAILABILITIES.includes(input.availability)) {
      patch.availability = input.availability;
      if (input.availability === 'production' && !existing.releasedAt) {
        patch.releasedAt = new Date();
      }
    }
    if (input.summary !== undefined) {
      patch.summary = input.summary.trim();
    }

    try {
      const [updated] = await repo.update({ id: versionId }, patch);
      return updated || existing;
    } catch (err: any) {
      if (err?.code === '23505') {
        throw httpError(409, 'Já existe outra versão com essa mesma numeração.', 'VERSION_DUPLICATE');
      }
      throw err;
    }
  }

  async deleteVersion(systemId: string, versionId: string) {
    const repo = getRepository(SystemVersion);
    const existing = await repo.findOne({ filters: { id: versionId, systemId } });
    if (!existing) throw httpError(404, 'Versão não encontrada.', 'VERSION_NOT_FOUND');

    const db = getPool();
    const used = await db.query<{ cnt: number }>(
      `SELECT COUNT(*)::int AS cnt FROM release_package_items WHERE system_version_id = $1::uuid`,
      [versionId],
    );
    if ((used.rows[0]?.cnt ?? 0) > 0) {
      throw httpError(
        409,
        'Esta versão está vinculada a um ou mais pacotes e não pode ser excluída.',
        'VERSION_IN_USE',
      );
    }

    await repo.delete({ id: versionId });
    if (existing.artifactStorageKey && env.storage.enabled) {
      await deleteObject(existing.artifactStorageKey).catch(() => undefined);
    }
  }

  async uploadVersionArtifact(
    systemId: string,
    versionId: string,
    file: Express.Multer.File | undefined,
  ) {
    if (!file) throw httpError(400, 'Selecione um arquivo para envio.', 'FILE_REQUIRED');
    if (!env.storage.enabled) {
      throw httpError(503, 'Armazenamento RustFS/S3 desabilitado.', 'STORAGE_DISABLED');
    }

    const repo = getRepository(SystemVersion);
    const existing = await repo.findOne({ filters: { id: versionId, systemId } });
    if (!existing) throw httpError(404, 'Versão não encontrada.', 'VERSION_NOT_FOUND');

    const safeName = sanitizeFileName(file.originalname || `artifact${path.extname(file.originalname || '')}`);
    const storageKey = `releases/artifacts/${systemId}/${existing.versionString}/${randomUUID().slice(0, 8)}-${safeName}`;
    const mimeType = file.mimetype || 'application/octet-stream';

    await uploadObject({
      key: storageKey,
      body: file.buffer,
      contentType: mimeType,
    });

    const oldKey = existing.artifactStorageKey;
    const [updated] = await repo.update(
      { id: versionId },
      {
        artifactStorageKey: storageKey,
        artifactFileName: safeName,
        artifactSizeBytes: file.size || file.buffer.length,
        artifactMimeType: mimeType,
      },
    );

    if (oldKey && oldKey !== storageKey) {
      await deleteObject(oldKey).catch(() => undefined);
    }

    return updated || existing;
  }

  async downloadVersionArtifact(systemId: string, versionId: string) {
    if (!env.storage.enabled) {
      throw httpError(503, 'Armazenamento RustFS/S3 desabilitado.', 'STORAGE_DISABLED');
    }
    const version = await getRepository(SystemVersion).findOne({
      filters: { id: versionId, systemId },
    });
    if (!version || !version.artifactStorageKey) {
      throw httpError(404, 'Arquivo da versão não encontrado.', 'ARTIFACT_NOT_FOUND');
    }
    const s3Object = await getObjectData(version.artifactStorageKey);
    return { version, s3Object };
  }
}
