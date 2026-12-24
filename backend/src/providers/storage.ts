import { mkdir, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { DeleteObjectsCommand, PutObjectCommand, S3Client } from '@aws-sdk/client-s3';
import { rm } from 'node:fs/promises';
import { env, isTest } from '../env.js';

export interface StorageProvider {
  put(key: string, data: Buffer, contentType: string): Promise<void>;
  remove(keys: string[]): Promise<void>;
  /** Address saved in the database. Relative ones are served by this API. */
  url(key: string): string;
}
export const LOCAL_ROOT = path.resolve(isTest ? 'storage/test' : process.env.STORAGE_DIR || 'storage/media');

const local: StorageProvider = {
  async put(key, data) {
    const file = path.join(LOCAL_ROOT, key);
    await mkdir(path.dirname(file), { recursive: true });
    await writeFile(file, data);
  },
  async remove(keys) { await Promise.all(keys.map((k) => rm(path.join(LOCAL_ROOT, k), { force: true }))); },
  url: (key) => `/media/${key}`,
};
function s3(): StorageProvider {
  const client = new S3Client({
    region: env.S3_REGION,
    ...(env.S3_ENDPOINT && { endpoint: env.S3_ENDPOINT, forcePathStyle: true }),
    credentials: { accessKeyId: env.S3_ACCESS_KEY_ID, secretAccessKey: env.S3_SECRET_ACCESS_KEY },
  });
  return {
    async put(key, data, contentType) {
      await client.send(new PutObjectCommand({
        Bucket: env.S3_BUCKET, Key: key, Body: data, ContentType: contentType, CacheControl: 'public, max-age=31536000, immutable',
      }));
    },
    async remove(keys) {
      if (keys.length) await client.send(new DeleteObjectsCommand({ Bucket: env.S3_BUCKET, Delete: { Objects: keys.map((Key) => ({ Key })) } }));
    },
    url: (key) => `${env.S3_PUBLIC_URL}/${key}`,
  };
}
export const storage: StorageProvider = env.STORAGE_PROVIDER === 's3' ? s3() : local;
