import { createHash } from 'node:crypto';
import { z } from 'zod';

const uploadedSchema = z.object({
  asset_id: z.string().min(1),
  public_id: z.string().min(1),
});

export class CloudinaryDocumentStorage {
  private readonly cloudName: string;
  private readonly apiKey: string;
  private readonly apiSecret: string;

  constructor(env: NodeJS.ProcessEnv = process.env) {
    this.cloudName = env.CLOUDINARY_CLOUD_NAME?.trim() ?? '';
    this.apiKey = env.CLOUDINARY_API_KEY?.trim() ?? '';
    this.apiSecret = env.CLOUDINARY_API_SECRET?.trim() ?? '';
    if (!this.cloudName || !this.apiKey || !this.apiSecret)
      throw new Error('Cloudinary document storage is not configured');
  }

  private endpoint(path: string) {
    return `https://api.cloudinary.com/v1_1/${encodeURIComponent(this.cloudName)}/${path}`;
  }

  private signed(params: Record<string, string>) {
    const payload = Object.entries(params)
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([key, value]) => `${key}=${value}`)
      .join('&');
    const signature = createHash('sha1')
      .update(payload + this.apiSecret)
      .digest('hex');
    return { ...params, api_key: this.apiKey, signature };
  }

  async upload(data: Buffer, mime: string, publicId: string) {
    const params = this.signed({
      overwrite: 'false',
      public_id: publicId,
      timestamp: String(Math.floor(Date.now() / 1000)),
      type: 'authenticated',
    });
    const form = new FormData();
    form.set(
      'file',
      new Blob([new Uint8Array(data)], { type: mime }),
      mime === 'application/pdf' ? 'document.pdf' : 'document.txt',
    );
    for (const [key, value] of Object.entries(params)) form.set(key, value);
    const response = await fetch(this.endpoint('raw/upload'), {
      method: 'POST',
      body: form,
      signal: AbortSignal.timeout(30000),
    });
    if (!response.ok)
      throw new Error(`Private document upload failed (${response.status})`);
    const result = uploadedSchema.parse(await response.json());
    if (result.public_id !== publicId)
      throw new Error('Unexpected document asset identifier');
    return { assetId: result.asset_id, publicId: result.public_id };
  }

  async download(assetId: string) {
    const url = new URL(this.endpoint('asset/download'));
    for (const [key, value] of Object.entries(
      this.signed({
        asset_id: assetId,
        timestamp: String(Math.floor(Date.now() / 1000)),
      }),
    ))
      url.searchParams.set(key, value);
    const response = await fetch(url, { signal: AbortSignal.timeout(30000) });
    if (!response.ok) throw new Error('Private document download failed');
    if (Number(response.headers.get('content-length') ?? 0) > 5_000_000)
      throw new Error('Document asset is too large');
    const data = Buffer.from(await response.arrayBuffer());
    if (data.length > 5_000_000) throw new Error('Document asset is too large');
    return data;
  }

  async remove(publicId: string) {
    const params = this.signed({
      invalidate: 'true',
      public_id: publicId,
      timestamp: String(Math.floor(Date.now() / 1000)),
      type: 'authenticated',
    });
    const response = await fetch(this.endpoint('raw/destroy'), {
      method: 'POST',
      body: new URLSearchParams(params),
      signal: AbortSignal.timeout(30000),
    });
    if (!response.ok) throw new Error('Private document deletion failed');
    const result = z
      .object({ result: z.string() })
      .parse(await response.json());
    if (result.result !== 'ok' && result.result !== 'not found')
      throw new Error('Private document deletion failed');
  }
}
