export interface AudioStorage {
  upload(
    data: Buffer,
    mime: string,
    publicId: string,
  ): Promise<{ assetId: string; publicId: string }>;
  download(assetId: string): Promise<Buffer>;
  remove(publicId: string): Promise<void>;
}

export function audioStorageConfigured(env: NodeJS.ProcessEnv = process.env) {
  return [
    'CLOUDINARY_CLOUD_NAME',
    'CLOUDINARY_API_KEY',
    'CLOUDINARY_API_SECRET',
  ].every((key) => Boolean(env[key]?.trim()));
}
