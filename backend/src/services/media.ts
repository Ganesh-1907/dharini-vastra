import { randomUUID } from 'node:crypto';
import multer from 'multer';
import sharp from 'sharp';
import { env } from '../env.js';
import { badRequest } from '../lib/errors.js';
import { mediaUrl, storage } from '../providers/storage.js';

/** Every picture is stored at these widths. Its address holds "{w}" where the width goes. */
export const WIDTHS = [400, 800, 1200, 1800] as const;
const FORMATS = new Set(['jpeg', 'png', 'webp', 'heif', 'avif']);

export const uploadImages = multer({ storage: multer.memoryStorage(), limits: { fileSize: env.MAX_FILE_SIZE, files: 12 } }).array('files', 12);
export const uploadVideo = multer({ storage: multer.memoryStorage(), limits: { fileSize: 60 * 1024 * 1024, files: 1 } }).single('file');
export const uploadCsv = multer({ storage: multer.memoryStorage(), limits: { fileSize: 3 * 1024 * 1024, files: 1 } }).single('file');

export async function saveImage(data: Buffer, folder: string): Promise<string> {
  const image = sharp(data, { limitInputPixels: 80_000_000, failOn: 'error' });
  const meta = await image.metadata().catch(() => null);
  if (!meta?.format || !FORMATS.has(meta.format)) throw badRequest('Please upload a JPG, PNG, WebP or AVIF photo.', 'bad_image');
  const id = randomUUID();
  try {
    // Re-encoding also strips camera location data and anything hidden in the file.
    await Promise.all(WIDTHS.map(async (w) => {
      const out = await image.clone().rotate().resize({ width: w, withoutEnlargement: true }).webp({ quality: 80 }).toBuffer();
      await storage.put(`${folder}/${id}-${w}.webp`, out, 'image/webp');
    }));
  } catch {
    throw badRequest('That photo could not be read. Try saving it again as a JPG.', 'bad_image');
  }
  return mediaUrl(`${folder}/${id}-{w}.webp`);
}

export async function saveVideo(data: Buffer): Promise<string> {
  const mp4 = data.subarray(4, 8).toString('latin1') === 'ftyp';
  const webm = data.subarray(0, 4).toString('hex') === '1a45dfa3';
  if (!mp4 && !webm) throw badRequest('Please upload an MP4 or WebM video.', 'bad_video');
  const key = `videos/${randomUUID()}.${mp4 ? 'mp4' : 'webm'}`;
  await storage.put(key, data, mp4 ? 'video/mp4' : 'video/webm');
  return mediaUrl(key);
}
