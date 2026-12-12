import { HttpStatus } from '@nestjs/common';
import { memoryStorage } from 'multer';
import { config } from '../config.js';
import { AppError, badRequest } from './errors.js';

/** Multer options for a single photo kept in memory only: photos are never written to disk. */
export const photoUpload = {
  storage: memoryStorage(),
  limits: { fileSize: config.MAX_UPLOAD_MB * 1024 * 1024, files: 1, fields: 8 },
};

/** Gemini-supported image types, identified by magic bytes (never trust the client's mimetype). */
export function sniffImageType(buf: Buffer): string | null {
  if (buf.length < 12) return null;
  if (buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) return 'image/jpeg';
  if (buf.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))) return 'image/png';
  if (buf.toString('ascii', 0, 4) === 'RIFF' && buf.toString('ascii', 8, 12) === 'WEBP') return 'image/webp';
  if (buf.toString('ascii', 4, 8) === 'ftyp' && /^(heic|heix|mif1|msf1|heif)$/.test(buf.toString('ascii', 8, 12))) return 'image/heic';
  return null;
}

/** Validate an uploaded photo and turn it into a Gemini inline-data part. */
export function photoPart(file: Express.Multer.File) {
  const mimeType = sniffImageType(file.buffer);
  if (!mimeType) throw badRequest('That file is not a photo we can read. Please upload a JPG or PNG picture.', 'invalid_image');
  return { inlineData: { mimeType, data: file.buffer.toString('base64') } };
}

/** The model could not read the photo well enough to help without guessing. Never charged. */
export const unclearPhoto = (reason?: string) =>
  new AppError(
    HttpStatus.UNPROCESSABLE_ENTITY,
    'unclear_image',
    `${reason?.trim() || "We couldn't read the maths in that photo clearly."} Please send a clearer photo: good light, phone held steady, and the whole question in the picture. You haven't been charged.`,
  );
