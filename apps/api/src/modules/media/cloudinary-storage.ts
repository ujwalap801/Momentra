import { createHash } from 'node:crypto';
import { z } from 'zod';
import type { AudioStorage } from './audio-storage';

const uploadedSchema = z.object({
  asset_id: z.string().min(1),
  public_id: z.string().min(1),
});

export class CloudinaryAudioStorage implements AudioStorage {
  private readonly cloudName: string;
  private readonly apiKey: string;
  private readonly apiSecret: string;

  constructor(env: NodeJS.ProcessEnv = process.env) {
    this.cloudName = env.CLOUDINARY_CLOUD_NAME?.trim() ?? '';
    this.apiKey = env.CLOUDINARY_API_KEY?.trim() ?? '';
    this.apiSecret = env.CLOUDINARY_API_SECRET?.trim() ?? '';
    if (!this.cloudName || !this.apiKey || !this.apiSecret)
      throw new Error('Cloudinary audio storage is not configured');
  }

  private sign(params: Record<string, string>) {
    const payload = Object.entries(params)
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([key, value]) => `${key}=${value}`)
      .join('&');
    return createHash('sha1')
      .update(payload + this.apiSecret)
      .digest('hex');
  }

  private signed(params: Record<string, string>) {
    return { ...params, api_key: this.apiKey, signature: this.sign(params) };
  }

  private endpoint(path: string) {
    return `https://api.cloudinary.com/v1_1/${encodeURIComponent(this.cloudName)}/${path}`;
  }

  async upload(data: Buffer, mime: string, publicId: string) {
    const params = {
      overwrite: 'false',
      public_id: publicId,
      timestamp: String(Math.floor(Date.now() / 1000)),
      type: 'authenticated',
    };
    const form = new FormData();
    const extension =
      mime === 'audio/mp4' ? 'm4a' : mime === 'audio/ogg' ? 'ogg' : 'webm';
    form.set(
      'file',
      new Blob([new Uint8Array(data)], { type: mime }),
      `recording.${extension}`,
    );
    for (const [key, value] of Object.entries(this.signed(params)))
      form.set(key, value);
    const response = await fetch(this.endpoint('video/upload'), {
      method: 'POST',
      body: form,
      signal: AbortSignal.timeout(30000),
    });
    if (!response.ok) {
      const detail = await response
        .json()
        .then((body: unknown) => {
          const message =
            typeof body === 'object' &&
            body !== null &&
            'error' in body &&
            typeof body.error === 'object' &&
            body.error !== null &&
            'message' in body.error &&
            typeof body.error.message === 'string'
              ? body.error.message
                  .replaceAll(this.apiSecret, '[redacted]')
                  .replaceAll(this.apiKey, '[redacted]')
                  .trim()
                  .slice(0, 200)
              : '';
          return message ? `: ${message}` : '';
        })
        .catch(() => '');
      throw new Error(
        `Private audio upload failed (${response.status}${detail})`,
      );
    }
    const result = uploadedSchema.parse(await response.json());
    if (result.public_id !== publicId)
      throw new Error('Unexpected audio asset identifier');
    return { assetId: result.asset_id, publicId: result.public_id };
  }

  async download(assetId: string) {
    const params = this.signed({
      asset_id: assetId,
      timestamp: String(Math.floor(Date.now() / 1000)),
    });
    const url = new URL(this.endpoint('asset/download'));
    for (const [key, value] of Object.entries(params))
      url.searchParams.set(key, value);
    const response = await fetch(url, { signal: AbortSignal.timeout(30000) });
    if (!response.ok) throw new Error('Private audio download failed');
    if (Number(response.headers.get('content-length') ?? 0) > 5_000_000)
      throw new Error('Audio asset is too large');
    const data = Buffer.from(await response.arrayBuffer());
    if (data.length > 5_000_000) throw new Error('Audio asset is too large');
    return data;
  }

  async remove(publicId: string) {
    const params = {
      invalidate: 'true',
      public_id: publicId,
      timestamp: String(Math.floor(Date.now() / 1000)),
      type: 'authenticated',
    };
    const form = new URLSearchParams(this.signed(params));
    const response = await fetch(this.endpoint('video/destroy'), {
      method: 'POST',
      body: form,
      signal: AbortSignal.timeout(30000),
    });
    if (!response.ok) throw new Error('Private audio deletion failed');
    const result = z
      .object({ result: z.string() })
      .parse(await response.json());
    if (result.result !== 'ok' && result.result !== 'not found')
      throw new Error('Private audio deletion failed');
  }
}
