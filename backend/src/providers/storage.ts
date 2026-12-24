import { mkdir, writeFile } from 'node:fs/promises';
import path from 'node:path';
import type { Readable } from 'node:stream';
import { pipeline } from 'node:stream/promises';
import { GetObjectCommand, PutObjectCommand, S3Client } from '@aws-sdk/client-s3';
import express, { type RequestHandler } from 'express';
import { env, isTest } from '../env.js';
import { AppError } from '../lib/errors.js';

export interface StorageProvider {
  put(key: string, data: Buffer, contentType: string): Promise<void>;
  /** Answers GET /media/<key>. */
  serve: RequestHandler;
}
export const LOCAL_ROOT = path.resolve(isTest ? 'storage/test' : process.env.STORAGE_DIR || 'storage/media');
const FOREVER = 'public, max-age=31536000, immutable';
const missing = () => new AppError(404, 'not_found', 'This file was not found.');

const local: StorageProvider = {
  async put(key, data) {
    const file = path.join(LOCAL_ROOT, key);
    await mkdir(path.dirname(file), { recursive: true });
    await writeFile(file, data);
  },
  serve: express.static(LOCAL_ROOT, { immutable: true, maxAge: '365d', index: false, dotfiles: 'deny', fallthrough: false }),
};

/** Cloudflare R2. It understands the S3 protocol, so the S3 client talks to it. Nothing goes to AWS. */
export function r2(): StorageProvider {
  const client = new S3Client({ region: 'auto', endpoint: env.R2_ENDPOINT, forcePathStyle: true, credentials: { accessKeyId: env.R2_ACCESS_KEY, secretAccessKey: env.R2_SECRET_KEY } });
  // The bucket may hold other projects, so every address stays inside our own folder.
  const at = (key: string) => ({ Bucket: env.R2_BUCKET, Key: `${env.R2_FOLDER}/${key}` });
  return {
    async put(key, data, contentType) {
      await client.send(new PutObjectCommand({ ...at(key), Body: data, ContentType: contentType, CacheControl: FOREVER }));
    },
    async serve(req, res) {
      const key = req.path.slice(1);
      if (!/^[\w-]+(\/[\w-]+)*\.\w+$/.test(key)) throw missing();
      if (env.R2_PUBLIC_URL) return res.redirect(301, `${env.R2_PUBLIC_URL}/${env.R2_FOLDER}/${key}`);
      // Phones ask for videos in pieces.
      const file = await client.send(new GetObjectCommand({ ...at(key), Range: req.headers.range })).catch((e: { name?: string; $metadata?: { httpStatusCode?: number } }) => {
        throw e.name === 'NoSuchKey' ? missing() : e.$metadata?.httpStatusCode === 416 ? new AppError(416, 'bad_range', 'This part of the file does not exist.') : e;
      });
      res.status(file.ContentRange ? 206 : 200).set({ 'Content-Type': file.ContentType, 'Cache-Control': FOREVER, 'Accept-Ranges': 'bytes', ...(file.ContentLength !== undefined && { 'Content-Length': String(file.ContentLength) }), ...(file.ContentRange && { 'Content-Range': file.ContentRange }), ...(file.ETag && { ETag: file.ETag }) });
      const body = file.Body as Readable;
      if (req.method === 'HEAD') { body.destroy(); return res.end(); }
      // A visitor who leaves half way closes the stream. That is not an error worth reporting.
      await pipeline(body, res).catch(() => res.destroy());
    },
  };
}
/** Saved in the database. The API answers it from whichever storage is in use, so moving the files changes no records. */
export const mediaUrl = (key: string) => `/media/${key}`;
export const storage: StorageProvider = env.STORAGE_PROVIDER === 'r2' ? r2() : local;
