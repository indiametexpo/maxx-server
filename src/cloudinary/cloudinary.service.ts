import {
  BadRequestException,
  Injectable,
  InternalServerErrorException,
  ServiceUnavailableException,
} from '@nestjs/common';
import { createHash, randomBytes } from 'node:crypto';
import { extname } from 'node:path';

export interface UploadedResumeFile {
  buffer: Buffer;
  originalname: string;
  mimetype: string;
  size: number;
}

export interface CloudinaryUploadResult {
  url: string;
  publicId: string;
  fileName: string;
  mimeType: string;
  size: number;
}

interface CloudinaryCredentials {
  cloudName: string;
  apiKey: string;
  apiSecret: string;
  folder: string;
}

const MAX_ASSET_BYTES = 10 * 1024 * 1024;

const ALLOWED_IMAGE_EXTENSIONS = new Set([
  '.jpg',
  '.jpeg',
  '.png',
  '.webp',
  '.gif',
  '.avif',
  '.svg',
]);

const BLOCKED_EXTENSIONS = new Set([
  '.exe',
  '.bat',
  '.cmd',
  '.com',
  '.msi',
  '.ps1',
  '.sh',
  '.vbs',
  '.js',
  '.mjs',
  '.cjs',
  '.dll',
  '.scr',
]);

@Injectable()
export class CloudinaryService {
  private getCredentials(): CloudinaryCredentials | null {
    const folder = (process.env.CLOUDINARY_UPLOAD_FOLDER || 'maxx-resumes').trim();
    const cloudName = process.env.CLOUDINARY_CLOUD_NAME?.trim();
    const apiKey = process.env.CLOUDINARY_API_KEY?.trim();
    const apiSecret = process.env.CLOUDINARY_API_SECRET?.trim();

    if (cloudName && apiKey && apiSecret) {
      return { cloudName, apiKey, apiSecret, folder };
    }

    const cloudinaryUrl = process.env.CLOUDINARY_URL?.trim();
    if (cloudinaryUrl) {
      try {
        const parsed = new URL(cloudinaryUrl);
        if (parsed.protocol === 'cloudinary:' && parsed.hostname && parsed.username && parsed.password) {
          return {
            cloudName: parsed.hostname,
            apiKey: decodeURIComponent(parsed.username),
            apiSecret: decodeURIComponent(parsed.password),
            folder,
          };
        }
      } catch {
        // Ignore malformed CLOUDINARY_URL and treat as unconfigured
      }
    }

    return null;
  }

  private signParams(params: Record<string, string>, apiSecret: string): string {
    const serialized = Object.keys(params)
      .sort()
      .map((key) => `${key}=${params[key]}`)
      .join('&');

    return createHash('sha1')
      .update(`${serialized}${apiSecret}`)
      .digest('hex');
  }

  private sanitizeBaseName(fileName: string): string {
    const ext = extname(fileName);
    const rawBase = ext ? fileName.slice(0, -ext.length) : fileName;
    const cleaned = rawBase
      .normalize('NFKD')
      .replace(/[\u0300-\u036f]/g, '')
      .toLowerCase()
      .replace(/[^a-z0-9_-]+/g, '-')
      .replace(/^-+|-+$/g, '')
      .slice(0, 60);

    return cleaned || 'resume';
  }

  /** Upload a resume document (PDF, Word, etc.) to Cloudinary as a raw asset. */
  async uploadResume(file: UploadedResumeFile): Promise<CloudinaryUploadResult> {
    if (!file || !file.buffer || file.size === 0) {
      throw new BadRequestException('Please attach a non-empty resume file.');
    }

    if (file.size > MAX_ASSET_BYTES) {
      throw new BadRequestException('Resume file size must be 10 MB or smaller.');
    }

    const originalName = file.originalname?.trim() || 'resume.pdf';
    const ext = extname(originalName).toLowerCase();
    if (BLOCKED_EXTENSIONS.has(ext)) {
      throw new BadRequestException(
        'Executable files are not allowed. Upload PDF, DOC, DOCX, or another document format.',
      );
    }

    return this.uploadSignedAsset(file, {
      resourceType: 'raw',
      includeExtInPublicId: true,
      defaultBaseName: 'resume',
    });
  }

  /** Upload an image (JPG, PNG, WebP, GIF, AVIF, SVG) to Cloudinary. */
  async uploadImage(
    file: UploadedResumeFile,
    options?: { folder?: string; defaultBaseName?: string },
  ): Promise<CloudinaryUploadResult> {
    if (!file || !file.buffer || file.size === 0) {
      throw new BadRequestException('Please attach a non-empty image file.');
    }

    if (file.size > MAX_ASSET_BYTES) {
      throw new BadRequestException('Image file size must be 10 MB or smaller.');
    }

    const originalName = file.originalname?.trim() || 'image.jpg';
    const ext = extname(originalName).toLowerCase();
    const isImageMime = file.mimetype?.toLowerCase().startsWith('image/');
    if (!isImageMime && !ALLOWED_IMAGE_EXTENSIONS.has(ext)) {
      throw new BadRequestException(
        'Unsupported image format. Please upload JPG, PNG, WebP, GIF, AVIF, or SVG.',
      );
    }

    const targetFolder = (
      options?.folder ||
      process.env.CLOUDINARY_NEWS_FOLDER ||
      'maxx-news'
    ).trim();
    return this.uploadSignedAsset(file, {
      resourceType: 'image',
      folderOverride: targetFolder,
      includeExtInPublicId: false,
      defaultBaseName: options?.defaultBaseName || 'news-cover',
    });
  }

  private async uploadSignedAsset(
    file: UploadedResumeFile,
    options: {
      resourceType: 'raw' | 'image';
      folderOverride?: string;
      includeExtInPublicId: boolean;
      defaultBaseName: string;
    },
  ): Promise<CloudinaryUploadResult> {
    const creds = this.getCredentials();
    if (!creds) {
      throw new ServiceUnavailableException(
        'Cloudinary is not configured. Please add CLOUDINARY_CLOUD_NAME, CLOUDINARY_API_KEY, and CLOUDINARY_API_SECRET in maxx-server/.env.',
      );
    }

    const originalName = file.originalname?.trim() || options.defaultBaseName;
    const ext = extname(originalName).toLowerCase();
    const timestamp = String(Math.floor(Date.now() / 1000));
    const uniqueSuffix = randomBytes(4).toString('hex');
    const safeBase = this.sanitizeBaseName(originalName) || options.defaultBaseName;
    const publicId = options.includeExtInPublicId
      ? `${safeBase}-${timestamp}-${uniqueSuffix}${ext}`
      : `${safeBase}-${timestamp}-${uniqueSuffix}`;
    const folder = options.folderOverride || creds.folder;

    const paramsToSign: Record<string, string> = {
      folder,
      public_id: publicId,
      timestamp,
    };

    const signature = this.signParams(paramsToSign, creds.apiSecret);

    const formData = new FormData();
    const blob = new Blob([new Uint8Array(file.buffer)], {
      type: file.mimetype || 'application/octet-stream',
    });
    formData.append('file', blob, originalName);
    formData.append('api_key', creds.apiKey);
    formData.append('timestamp', timestamp);
    formData.append('folder', folder);
    formData.append('public_id', publicId);
    formData.append('signature', signature);

    const endpoint = `https://api.cloudinary.com/v1_1/${encodeURIComponent(creds.cloudName)}/${options.resourceType}/upload`;

    let response: Response;
    try {
      response = await fetch(endpoint, {
        method: 'POST',
        body: formData,
      });
    } catch (error) {
      const msg = error instanceof Error ? error.message : 'Network error reaching Cloudinary';
      throw new InternalServerErrorException(`Failed to reach Cloudinary: ${msg}`);
    }

    let payload: {
      secure_url?: string;
      public_id?: string;
      bytes?: number;
      error?: { message?: string };
    };
    try {
      payload = (await response.json()) as typeof payload;
    } catch {
      throw new InternalServerErrorException(`Cloudinary returned invalid JSON (HTTP ${response.status}).`);
    }

    if (!response.ok || !payload.secure_url || !payload.public_id) {
      const reason = payload.error?.message || `HTTP ${response.status}`;
      throw new InternalServerErrorException(`Cloudinary upload failed: ${reason}`);
    }

    return {
      url: payload.secure_url,
      publicId: payload.public_id,
      fileName: originalName,
      mimeType: file.mimetype || 'application/octet-stream',
      size: payload.bytes ?? file.size,
    };
  }

  /** Download a raw resume asset from Cloudinary using signed API credentials. */
  async downloadRawAsset(
    publicId?: string | null,
    fallbackUrl?: string | null,
  ): Promise<{ buffer: Buffer; contentType: string }> {
    const creds = this.getCredentials();
    const resolvedPublicId =
      publicId?.trim() || this.extractPublicIdFromUrl(fallbackUrl);

    if (creds && resolvedPublicId) {
      const timestamp = String(Math.floor(Date.now() / 1000));
      const paramsToSign: Record<string, string> = {
        public_id: resolvedPublicId,
        timestamp,
        type: 'upload',
      };
      const signature = this.signParams(paramsToSign, creds.apiSecret);
      const signedUrl =
        `https://api.cloudinary.com/v1_1/${encodeURIComponent(creds.cloudName)}/raw/download?` +
        new URLSearchParams({
          public_id: resolvedPublicId,
          type: 'upload',
          timestamp,
          api_key: creds.apiKey,
          signature,
        });

      const res = await fetch(signedUrl);
      if (res.ok) {
        const arrayBuf = await res.arrayBuffer();
        return {
          buffer: Buffer.from(arrayBuf),
          contentType: res.headers.get('content-type') || 'application/octet-stream',
        };
      }
    }

    if (fallbackUrl?.trim()) {
      const res = await fetch(fallbackUrl.trim());
      if (res.ok) {
        const arrayBuf = await res.arrayBuffer();
        return {
          buffer: Buffer.from(arrayBuf),
          contentType: res.headers.get('content-type') || 'application/octet-stream',
        };
      }
      throw new InternalServerErrorException(
        `Unable to download resume from Cloudinary (HTTP ${res.status}).`,
      );
    }

    throw new ServiceUnavailableException(
      'Cloudinary credentials or resume URL are unavailable for download.',
    );
  }

  private extractPublicIdFromUrl(url?: string | null): string | null {
    if (!url) return null;
    const match = url.match(/\/raw\/upload\/(?:v\d+\/)?(.+)$/);
    return match?.[1] ? decodeURIComponent(match[1]) : null;
  }

  /** Best-effort deletion of a raw asset from Cloudinary when an application is removed. */
  async deleteRawAsset(publicId: string): Promise<void> {
    return this.deleteAsset(publicId, 'raw');
  }

  /** Best-effort deletion of an image asset from Cloudinary when a record is removed. */
  async deleteImageAsset(publicId: string): Promise<void> {
    return this.deleteAsset(publicId, 'image');
  }

  private async deleteAsset(
    publicId: string,
    resourceType: 'raw' | 'image',
  ): Promise<void> {
    const creds = this.getCredentials();
    if (!creds || !publicId.trim()) return;

    const timestamp = String(Math.floor(Date.now() / 1000));
    const paramsToSign: Record<string, string> = {
      public_id: publicId,
      timestamp,
    };
    const signature = this.signParams(paramsToSign, creds.apiSecret);

    const body = new URLSearchParams({
      public_id: publicId,
      timestamp,
      api_key: creds.apiKey,
      signature,
    });

    try {
      await fetch(
        `https://api.cloudinary.com/v1_1/${encodeURIComponent(creds.cloudName)}/${resourceType}/destroy`,
        {
          method: 'POST',
          body,
        },
      );
    } catch {
      // Best-effort cleanup; ignore network failures when deleting DB record
    }
  }
}
