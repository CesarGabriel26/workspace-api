import path from 'path';
import { PassThrough, Readable } from 'stream';
// eslint-disable-next-line @typescript-eslint/no-var-requires
const { ZipArchive } = require('archiver') as {
  ZipArchive: new (options?: { zlib?: { level?: number } }) => {
    pipe: (dest: PassThrough) => void;
    append: (data: Buffer, meta: { name: string }) => void;
    finalize: () => Promise<void>;
    on: (event: string, listener: (err: Error) => void) => void;
  };
};
import { getPool } from '@raymondfox/lite-orm';
import { env } from '../../config/env';
import { AvailabilityStage } from '../../entities';
import { getObjectData, uploadObject } from '../../infra/storage';
import { httpError } from '../../utils/http-error.util';

async function readableToBuffer(body: any): Promise<Buffer> {
  if (!body) return Buffer.alloc(0);
  if (Buffer.isBuffer(body)) return body;
  if (typeof body.transformToByteArray === 'function') {
    return Buffer.from(await body.transformToByteArray());
  }
  const chunks: Buffer[] = [];
  for await (const chunk of body as Readable) {
    chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk));
  }
  return Buffer.concat(chunks);
}

/**
 * Monta (ou recupera do cache S3) o ZIP compatível com o atualizador do Chamados:
 * - oldPackNumber === newPackNumber: pacote completo (versoes/<Sistema>.<ext> + versoes/scripts/<versao>.<ext>)
 * - oldPackNumber < newPackNumber: atualização incremental (scripts entre old e new + binários de new)
 * Somente pacotes em 'production' são liberados sem autenticação.
 */
export async function buildOrGetReleasePackageZip(
  oldPackNumber: number,
  newPackNumber: number,
  isAuthenticated: boolean,
): Promise<{ buffer: Buffer; fileName: string }> {
  if (
    !Number.isInteger(oldPackNumber) ||
    !Number.isInteger(newPackNumber) ||
    oldPackNumber <= 0 ||
    newPackNumber <= 0
  ) {
    throw httpError(400, 'IDs de pacote inválidos.', 'INVALID_PACKAGE_ID');
  }
  if (oldPackNumber > newPackNumber) {
    throw httpError(
      400,
      'O pacote de origem não pode ser mais recente que o pacote de destino.',
      'INVALID_PACKAGE_RANGE',
    );
  }

  const db = getPool();
  const targetRes = await db.query<{
    id: string;
    packageNumber: number;
    systemId: string;
    availability: AvailabilityStage;
    title: string;
  }>(
    `SELECT id, package_number AS "packageNumber", system_id AS "systemId", availability, title
     FROM release_packages
     WHERE package_number = $1
     LIMIT 1`,
    [newPackNumber],
  );
  const targetPkg = targetRes.rows[0];
  if (!targetPkg) {
    throw httpError(404, `Pacote #${newPackNumber} não encontrado.`, 'PACKAGE_NOT_FOUND');
  }

  if (targetPkg.availability !== 'production' && !isAuthenticated) {
    throw httpError(
      403,
      'Somente pacotes em produção estão disponíveis para download público.',
      'PACKAGE_NOT_IN_PRODUCTION',
    );
  }

  const fileName = `${newPackNumber}-${oldPackNumber}.zip`;
  const cacheKey = `releases/zips/${fileName}`;

  if (env.storage.enabled && targetPkg.availability === 'production') {
    try {
      const cached = await getObjectData(cacheKey);
      const buf = await readableToBuffer(cached.Body);
      if (buf.length > 0) {
        return { buffer: buf, fileName };
      }
    } catch {
      // Cache miss -> gera abaixo
    }
  }

  let scriptRows: Array<{
    versionString: string;
    artifactStorageKey: string;
    artifactFileName: string;
  }> = [];

  if (oldPackNumber === newPackNumber) {
    const r = await db.query(
      `SELECT DISTINCT v.version_string AS "versionString",
              v.artifact_storage_key AS "artifactStorageKey",
              v.artifact_file_name AS "artifactFileName",
              v.numeric_version
       FROM release_package_items rpi
       INNER JOIN systems s ON s.id = rpi.system_id AND s.is_active = TRUE AND s.is_scripts = TRUE
       INNER JOIN system_versions v ON v.id = rpi.system_version_id
       WHERE rpi.package_id = $1::uuid AND v.artifact_storage_key IS NOT NULL
       ORDER BY v.numeric_version ASC`,
      [targetPkg.id],
    );
    scriptRows = r.rows;
  } else {
    const r = await db.query(
      `SELECT DISTINCT v.version_string AS "versionString",
              v.artifact_storage_key AS "artifactStorageKey",
              v.artifact_file_name AS "artifactFileName",
              v.numeric_version
       FROM release_packages rp
       INNER JOIN release_package_items rpi ON rpi.package_id = rp.id
       INNER JOIN systems s ON s.id = rpi.system_id AND s.is_active = TRUE AND s.is_scripts = TRUE
       INNER JOIN system_versions v ON v.id = rpi.system_version_id
       WHERE rp.system_id = $1::uuid
         AND rp.package_number > $2
         AND rp.package_number <= $3
         AND v.artifact_storage_key IS NOT NULL
         AND NOT EXISTS (
           SELECT 1
           FROM release_packages rp_old
           INNER JOIN release_package_items rpi_old ON rpi_old.package_id = rp_old.id
           WHERE rp_old.package_number = $2
             AND rpi_old.system_id = rpi.system_id
             AND rpi_old.system_version_id = rpi.system_version_id
         )
       ORDER BY v.numeric_version ASC`,
      [targetPkg.systemId, oldPackNumber, newPackNumber],
    );
    scriptRows = r.rows;
  }

  const appRowsRes = await db.query<{
    systemName: string;
    artifactStorageKey: string;
    artifactFileName: string;
  }>(
    `SELECT s.name AS "systemName",
            v.artifact_storage_key AS "artifactStorageKey",
            v.artifact_file_name AS "artifactFileName"
     FROM release_package_items rpi
     INNER JOIN systems s ON s.id = rpi.system_id AND s.is_active = TRUE AND s.is_scripts = FALSE
     INNER JOIN system_versions v ON v.id = rpi.system_version_id
     WHERE rpi.package_id = $1::uuid AND v.artifact_storage_key IS NOT NULL
     ORDER BY s.name ASC`,
    [targetPkg.id],
  );

  const buffer = await new Promise<Buffer>(async (resolve, reject) => {
    const archive = new ZipArchive({ zlib: { level: 6 } });
    const stream = new PassThrough();
    const chunks: Buffer[] = [];

    stream.on('data', (chunk) => chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk)));
    stream.on('end', () => resolve(Buffer.concat(chunks)));
    stream.on('error', reject);
    archive.on('error', reject);

    archive.pipe(stream);

    try {
      archive.append(Buffer.alloc(0), { name: 'versoes/' });
      archive.append(Buffer.alloc(0), { name: 'versoes/scripts/' });

      if (env.storage.enabled) {
        for (const sc of scriptRows) {
          const obj = await getObjectData(sc.artifactStorageKey);
          const data = await readableToBuffer(obj.Body);
          const ext = path.extname(sc.artifactFileName || sc.artifactStorageKey) || '.sql';
          archive.append(data, { name: `versoes/scripts/${sc.versionString}${ext}` });
        }

        for (const app of appRowsRes.rows) {
          const obj = await getObjectData(app.artifactStorageKey);
          const data = await readableToBuffer(obj.Body);
          const ext = path.extname(app.artifactFileName || app.artifactStorageKey) || '.exe';
          archive.append(data, { name: `versoes/${app.systemName}${ext}` });
        }
      }

      await archive.finalize();
    } catch (err) {
      reject(err);
    }
  });

  if (env.storage.enabled && targetPkg.availability === 'production' && buffer.length > 0) {
    await uploadObject({
      key: cacheKey,
      body: buffer,
      contentType: 'application/zip',
    }).catch(() => undefined);
  }

  return { buffer, fileName };
}
