import {
  S3Client,
  HeadBucketCommand,
  CreateBucketCommand,
  PutObjectCommand,
  DeleteObjectCommand,
  GetObjectCommand,
} from '@aws-sdk/client-s3';
import { getSignedUrl } from '@aws-sdk/s3-request-presigner';
import { env } from '../config/env';
import logger from '../logger';

const log = logger.scope('Storage');

let s3Client: S3Client | null = null;

export function getStorageClient(): S3Client {
  if (!s3Client) {
    s3Client = new S3Client({
      region: env.storage.region,
      endpoint: env.storage.endpoint || undefined,
      forcePathStyle: env.storage.forcePathStyle,
      credentials:
        env.storage.accessKeyId && env.storage.secretAccessKey
          ? {
              accessKeyId: env.storage.accessKeyId,
              secretAccessKey: env.storage.secretAccessKey,
            }
          : undefined,
    });
  }
  return s3Client;
}

export async function ensureStorageBucket(): Promise<void> {
  if (!env.storage.enabled) {
    log.info('Object Storage desabilitado via STORAGE_ENABLED=false');
    return;
  }

  const client = getStorageClient();
  try {
    await client.send(new HeadBucketCommand({ Bucket: env.storage.bucket }));
    log.success(`Bucket "${env.storage.bucket}" disponível em ${env.storage.endpoint}`);
  } catch (error: any) {
    const statusCode = error?.$metadata?.httpStatusCode;
    if (statusCode === 404 || error?.name === 'NotFound' || error?.name === 'NoSuchBucket') {
      await client.send(new CreateBucketCommand({ Bucket: env.storage.bucket }));
      log.success(`Bucket "${env.storage.bucket}" criado automaticamente`);
      return;
    }
    throw error;
  }
}

export async function uploadObject(params: {
  key: string;
  body: Buffer | Uint8Array | string;
  contentType?: string;
}): Promise<{ key: string; bucket: string }> {
  const client = getStorageClient();
  await client.send(
    new PutObjectCommand({
      Bucket: env.storage.bucket,
      Key: params.key,
      Body: params.body,
      ContentType: params.contentType,
    }),
  );

  return { key: params.key, bucket: env.storage.bucket };
}

export async function getObjectPresignedUrl(key: string, expiresInSeconds = 3600): Promise<string> {
  const client = getStorageClient();
  return getSignedUrl(
    client,
    new GetObjectCommand({
      Bucket: env.storage.bucket,
      Key: key,
    }),
    { expiresIn: expiresInSeconds },
  );
}

export async function getObjectData(key: string, range?: string) {
  const client = getStorageClient();
  return client.send(
    new GetObjectCommand({
      Bucket: env.storage.bucket,
      Key: key,
      Range: range,
    }),
  );
}

export async function deleteObject(key: string): Promise<void> {
  const client = getStorageClient();
  await client.send(
    new DeleteObjectCommand({
      Bucket: env.storage.bucket,
      Key: key,
    }),
  );
}

export async function getStorageHealthStatus() {
  if (!env.storage.enabled) {
    return { status: 'UP' as const, latencyMs: 0 };
  }

  const startedAt = Date.now();
  try {
    await getStorageClient().send(new HeadBucketCommand({ Bucket: env.storage.bucket }));
    return {
      status: 'UP' as const,
      latencyMs: Date.now() - startedAt,
    };
  } catch (error: any) {
    return {
      status: 'DOWN' as const,
      latencyMs: Date.now() - startedAt,
      error: error?.message || String(error),
    };
  }
}
