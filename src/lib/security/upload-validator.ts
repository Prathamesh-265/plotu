import 'server-only';
import crypto from 'node:crypto';
import sharp from 'sharp';

export type AllowedMimeType =
  | 'image/jpeg'
  | 'image/png'
  | 'image/webp'
  | 'application/pdf'
  | 'video/mp4';

const SIZE_CAPS_BYTES: Record<AllowedMimeType, number> = {
  'image/jpeg': 8 * 1024 * 1024,
  'image/png': 8 * 1024 * 1024,
  'image/webp': 8 * 1024 * 1024,
  'application/pdf': 15 * 1024 * 1024,
  'video/mp4': 25 * 1024 * 1024,
};

/**
 * Inspects leading magic bytes (file signature) strictly server-side.
 * Explicitly blocks SVG, HTML, scripts, ZIP, ELF, PE executables regardless of claimed Content-Type.
 */
export function detectMagicMimeType(buf: Buffer): AllowedMimeType | null {
  if (buf.length < 12) return null;

  // Reject XML/SVG/HTML text payloads immediately
  const asciiPrefix = buf.subarray(0, 64).toString('utf8').trimStart().toLowerCase();
  if (
    asciiPrefix.startsWith('<svg') ||
    asciiPrefix.startsWith('<?xml') ||
    asciiPrefix.startsWith('<!doctype') ||
    asciiPrefix.startsWith('<html') ||
    asciiPrefix.startsWith('<script')
  ) {
    return null;
  }

  // JPEG: FF D8 FF
  if (buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) {
    return 'image/jpeg';
  }

  // PNG: 89 50 4E 47 0D 0A 1A 0A
  if (
    buf[0] === 0x89 &&
    buf[1] === 0x50 &&
    buf[2] === 0x4e &&
    buf[3] === 0x47 &&
    buf[4] === 0x0d &&
    buf[5] === 0x0a &&
    buf[6] === 0x1a &&
    buf[7] === 0x0a
  ) {
    return 'image/png';
  }

  // WebP: RIFF....WEBP
  if (
    buf.subarray(0, 4).toString('ascii') === 'RIFF' &&
    buf.subarray(8, 12).toString('ascii') === 'WEBP'
  ) {
    return 'image/webp';
  }

  // PDF: %PDF-
  if (buf.subarray(0, 5).toString('ascii') === '%PDF-') {
    return 'application/pdf';
  }

  // MP4: ....ftyp
  if (buf.subarray(4, 8).toString('ascii') === 'ftyp') {
    return 'video/mp4';
  }

  return null;
}

export interface ValidatedUpload {
  buffer: Buffer;
  mimeType: AllowedMimeType;
  sizeBytes: number;
  sha256Hex: string;
  extension: string;
}

const MIME_TO_EXT: Record<AllowedMimeType, string> = {
  'image/jpeg': 'jpg',
  'image/png': 'png',
  'image/webp': 'webp',
  'application/pdf': 'pdf',
  'video/mp4': 'mp4',
};

/**
 * Validates file signature, enforces per-MIME size caps, and strips EXIF GPS/camera
 * metadata from public land photos via sharp.
 */
export async function validateAndSanitizeUpload(
  rawBuffer: Buffer,
  options: { isPublicPhoto: boolean; allowedMimes?: AllowedMimeType[] }
): Promise<ValidatedUpload> {
  const detectedMime = detectMagicMimeType(rawBuffer);
  if (!detectedMime) {
    throw new Error('Unsupported or unsafe file signature. Allowed: JPEG, PNG, WebP, PDF, MP4.');
  }

  if (options.allowedMimes && !options.allowedMimes.includes(detectedMime)) {
    throw new Error(`File type ${detectedMime} is not permitted for this upload slot.`);
  }

  const maxSize = SIZE_CAPS_BYTES[detectedMime];
  if (rawBuffer.length > maxSize) {
    throw new Error(`File exceeds maximum allowed size of ${Math.round(maxSize / (1024 * 1024))} MB.`);
  }

  let finalBuffer = rawBuffer;
  let finalMime = detectedMime;

  // Strip EXIF & re-encode public land photos to remove GPS/device PII and neutralize polyglots
  if (options.isPublicPhoto) {
    if (!detectedMime.startsWith('image/')) {
      throw new Error('Public land photos must be JPEG, PNG, or WebP images.');
    }
    finalBuffer = await sharp(rawBuffer)
      .rotate() // honors orientation before stripping EXIF
      .resize({ width: 1920, height: 1440, fit: 'inside', withoutEnlargement: true })
      .webp({ quality: 84 })
      .toBuffer();
    finalMime = 'image/webp';
  }

  const sha256Hex = crypto.createHash('sha256').update(finalBuffer).digest('hex');

  return {
    buffer: finalBuffer,
    mimeType: finalMime,
    sizeBytes: finalBuffer.length,
    sha256Hex,
    extension: MIME_TO_EXT[finalMime],
  };
}
