import {
  GetObjectCommand,
  HeadBucketCommand,
  PutObjectCommand,
  S3Client,
} from '@aws-sdk/client-s3';
import { getSignedUrl } from '@aws-sdk/s3-request-presigner';

export const UPLOADS_BUCKET = 'uploads';

const globalForS3 = globalThis as unknown as {
  s3Client: S3Client | undefined;
};

export function isObjectStorageConfigured(): boolean {
  return Boolean(
    process.env.AWS_ENDPOINT_URL_S3 &&
      process.env.AWS_ACCESS_KEY_ID &&
      process.env.AWS_SECRET_ACCESS_KEY
  );
}

export function getS3Client(): S3Client {
  if (!globalForS3.s3Client) {
    globalForS3.s3Client = new S3Client({
      region: process.env.AWS_REGION || 'us-east-1',
      endpoint: process.env.AWS_ENDPOINT_URL_S3,
      forcePathStyle: true, // Required for Neon Object Storage
      credentials:
        process.env.AWS_ACCESS_KEY_ID && process.env.AWS_SECRET_ACCESS_KEY
          ? {
              accessKeyId: process.env.AWS_ACCESS_KEY_ID,
              secretAccessKey: process.env.AWS_SECRET_ACCESS_KEY,
            }
          : undefined,
    });
  }
  return globalForS3.s3Client;
}

/**
 * Uploads a base64 data-URI selfie image to Neon Object Storage ("uploads" bucket).
 * Falls back to returning the data URI if Object Storage env vars are not configured.
 */
export async function uploadSelfieToStorage(
  key: string,
  dataUrl: string
): Promise<string> {
  if (!isObjectStorageConfigured()) {
    return dataUrl;
  }

  const match = dataUrl.match(/^data:(image\/[a-zA-Z0-9.+-]+);base64,(.+)$/);
  if (!match) {
    throw new Error('Invalid image data URI');
  }

  const contentType = match[1];
  const buffer = Buffer.from(match[2], 'base64');

  const s3 = getS3Client();
  await s3.send(
    new PutObjectCommand({
      Bucket: UPLOADS_BUCKET,
      Key: key,
      Body: buffer,
      ContentType: contentType,
    })
  );

  return key;
}

/**
 * Resolves a stored selfie value (S3 object key or legacy data URI) into a displayable URL.
 */
export async function resolveSelfieUrl(
  storedValue: string | null
): Promise<string | null> {
  if (!storedValue) return null;
  if (storedValue.startsWith('data:') || storedValue.startsWith('http')) {
    return storedValue;
  }
  if (!isObjectStorageConfigured()) {
    return storedValue;
  }

  const s3 = getS3Client();
  return getSignedUrl(
    s3,
    new GetObjectCommand({
      Bucket: UPLOADS_BUCKET,
      Key: storedValue,
    }),
    { expiresIn: 3600 }
  );
}

export async function checkObjectStorageHealth(): Promise<'connected' | 'unconfigured'> {
  if (!isObjectStorageConfigured()) {
    return 'unconfigured';
  }
  const s3 = getS3Client();
  await s3.send(new HeadBucketCommand({ Bucket: UPLOADS_BUCKET }));
  return 'connected';
}
