import { rename, mkdir, readFile, unlink, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { randomUUID } from 'node:crypto';
import {
  DeleteObjectCommand,
  GetObjectCommand,
  PutObjectCommand,
  S3Client,
} from '@aws-sdk/client-s3';
import { getSignedUrl } from '@aws-sdk/s3-request-presigner';
import { v2 as cloudinary } from 'cloudinary';
import type {
  StorageProviderKind,
  StorageUploadAdapter,
  StorageUploadRequest,
  StorageUploadTarget,
} from '@furniture/types';
import { isPublicStorageKey, normalizeStorageKey } from './policy';

export interface LocalUploadAdapterOptions {
  readonly publicRootDir: string;
  readonly privateRootDir: string;
}

export interface CloudinaryCredentials {
  readonly cloudName: string;
  readonly apiKey: string;
  readonly apiSecret: string;
}

export interface R2UploadConfig {
  readonly accountId: string;
  readonly bucketName: string;
  readonly privateBucketName?: string;
  readonly privacyApiToken?: string;
  readonly accessKeyId: string;
  readonly secretAccessKey: string;
}

export function parseCloudinaryUrl(
  cloudinaryUrl: string,
): CloudinaryCredentials {
  let parsed: URL;
  try {
    parsed = new URL(cloudinaryUrl);
  } catch {
    throw new Error('Invalid CLOUDINARY_URL format.');
  }

  if (
    parsed.protocol !== 'cloudinary:' ||
    !parsed.hostname ||
    !parsed.username ||
    !parsed.password
  ) {
    throw new Error(
      'CLOUDINARY_URL must follow cloudinary://<api_key>:<api_secret>@<cloud_name>.',
    );
  }

  return {
    cloudName: parsed.hostname,
    apiKey: decodeURIComponent(parsed.username),
    apiSecret: decodeURIComponent(parsed.password),
  };
}

/**
 * Writes uploaded storefront assets (`glb`, `usdz`, images) to `publicRootDir`
 * and internal Blender source archives (`private/...`) to `privateRootDir`,
 * ensuring private geometry can never be served by public web roots.
 */
export class LocalDiskUploadAdapter implements StorageUploadAdapter {
  readonly provider: StorageProviderKind = 'local';
  private readonly publicRoot: string;
  private readonly privateRoot: string;

  constructor(options: LocalUploadAdapterOptions) {
    this.publicRoot = path.resolve(options.publicRootDir);
    this.privateRoot = path.resolve(options.privateRootDir);
    if (this.publicRoot === this.privateRoot || this.privateRoot.startsWith(this.publicRoot + path.sep)) {
      throw new Error('Private asset directory must be outside the public root.');
    }
  }

  async putObject(
    storageKey: string,
    bytes: Uint8Array,
    options: { readonly isPublic: boolean; readonly contentType: string },
  ): Promise<void> {
    const cleanKey = normalizeStorageKey(storageKey);
    if (!cleanKey || cleanKey.includes('..')) {
      throw new Error(`Invalid storage key "${storageKey}".`);
    }

    if (options.isPublic && !isPublicStorageKey(cleanKey)) {
      throw new Error(
        `Refused to write non-public key "${cleanKey}" into public storage root.`,
      );
    }

    const baseRoot = options.isPublic ? this.publicRoot : this.privateRoot;
    const targetPath = path.resolve(baseRoot, cleanKey);
    if (!targetPath.startsWith(baseRoot + path.sep)) {
      throw new Error(`Resolved path escapes storage root for "${cleanKey}".`);
    }

    await mkdir(path.dirname(targetPath), { recursive: true });
    const tempPath = path.join(path.dirname(targetPath), `.${randomUUID()}.upload`);
    try {
      await writeFile(tempPath, bytes, { flag: 'wx' });
      await rename(tempPath, targetPath);
    } finally {
      await unlink(tempPath).catch(() => undefined);
    }
  }

  async readObject(
    storageKey: string,
    options: { readonly isPublic: boolean },
  ): Promise<Uint8Array> {
    const cleanKey = normalizeStorageKey(storageKey);
    if (!cleanKey || cleanKey.includes('..')) {
      throw new Error(`Invalid storage key "${storageKey}".`);
    }
    const baseRoot = options.isPublic ? this.publicRoot : this.privateRoot;
    const targetPath = path.resolve(baseRoot, cleanKey);
    if (!targetPath.startsWith(baseRoot + path.sep)) {
      throw new Error(`Resolved path escapes storage root for "${cleanKey}".`);
    }
    return new Uint8Array(await readFile(targetPath));
  }

  async deleteObject(
    storageKey: string,
    options: { readonly isPublic: boolean },
  ): Promise<void> {
    const cleanKey = normalizeStorageKey(storageKey);
    if (!cleanKey || cleanKey.includes('..')) {
      return;
    }

    const baseRoot = options.isPublic ? this.publicRoot : this.privateRoot;
    const targetPath = path.resolve(baseRoot, cleanKey);
    if (!targetPath.startsWith(baseRoot + path.sep)) {
      return;
    }

    try {
      await unlink(targetPath);
    } catch (err) {
      if ((err as NodeJS.ErrnoException).code !== 'ENOENT') {
        throw err;
      }
    }
  }
}

/**
 * Uploads storefront images (`resource_type: 'image'`) and 3D models (`resource_type: 'raw'`)
 * to Cloudinary, keeping private Blender archives `type: 'authenticated'`.
 */
export class CloudinaryUploadAdapter implements StorageUploadAdapter {
  readonly provider: StorageProviderKind = 'cloudinary';
  private readonly credentials: CloudinaryCredentials;

  constructor(cloudinaryUrl: string) {
    this.credentials = parseCloudinaryUrl(cloudinaryUrl);
    cloudinary.config({
      cloud_name: this.credentials.cloudName,
      api_key: this.credentials.apiKey,
      api_secret: this.credentials.apiSecret,
      secure: true,
    });
  }

  async putObject(
    storageKey: string,
    bytes: Uint8Array,
    options: { readonly isPublic: boolean; readonly contentType: string },
  ): Promise<void> {
    const cleanKey = normalizeStorageKey(storageKey);
    if (!cleanKey || cleanKey.includes('..')) {
      throw new Error(`Invalid storage key "${storageKey}".`);
    }

    if (options.isPublic && !isPublicStorageKey(cleanKey)) {
      throw new Error(
        `Refused to upload non-public key "${cleanKey}" as a public Cloudinary asset.`,
      );
    }

    if (!options.isPublic) {
      throw new Error(
        'Private archives cannot be stored in Cloudinary; configure a dedicated private R2 bucket or local private storage.',
      );
    }

    const isImage = options.isPublic && cleanKey.startsWith('images/');
    const resourceType: 'image' | 'raw' = isImage ? 'image' : 'raw';
    const publicId = isImage ? cleanKey.replace(/\.[^.]+$/, '') : cleanKey;

    await new Promise<void>((resolve, reject) => {
      const uploadStream = cloudinary.uploader.upload_stream(
        {
          resource_type: resourceType,
          public_id: publicId,
          type: 'upload',
          overwrite: true,
          invalidate: true,
          use_filename: false,
          unique_filename: false,
        },
        (err) => {
          if (err) {
            reject(new Error(`Cloudinary upload failed: ${err.message}`));
            return;
          }
          resolve();
        },
      );

      uploadStream.end(Buffer.from(bytes));
    });
  }

  async deleteObject(
    storageKey: string,
    options: { readonly isPublic: boolean },
  ): Promise<void> {
    if (!options.isPublic) return;
    const cleanKey = normalizeStorageKey(storageKey);
    if (!cleanKey || cleanKey.includes('..')) return;
    const isImage = cleanKey.startsWith('images/');
    const resourceType: 'image' | 'raw' = isImage ? 'image' : 'raw';
    const publicId = isImage ? cleanKey.replace(/\.[^.]+$/, '') : cleanKey;
    await cloudinary.uploader.destroy(publicId, {
      resource_type: resourceType,
      invalidate: true,
    });
  }
}

/**
 * Cloudflare R2 upload adapter using the S3-compatible API (`PutObjectCommand`
 * and presigned PUT URLs). Private Blender archives require a distinct
 * `privateBucketName` so private geometry is never written to the public bucket.
 */
export class R2StorageUploadAdapter implements StorageUploadAdapter {
  readonly provider: StorageProviderKind = 'r2';
  private readonly client: S3Client;
  private readonly publicBucket: string;
  private readonly privateBucket?: string;
  private readonly config: R2UploadConfig;

  constructor(config: R2UploadConfig) {
    this.config = config;
    this.publicBucket = config.bucketName;
    this.privateBucket =
      config.privateBucketName && config.privateBucketName !== config.bucketName
        ? config.privateBucketName
        : undefined;
    this.client = new S3Client({
      region: 'auto',
      endpoint: `https://${config.accountId}.r2.cloudflarestorage.com`,
      credentials: {
        accessKeyId: config.accessKeyId,
        secretAccessKey: config.secretAccessKey,
      },
    });
  }

  async assertPrivateStaging(): Promise<void> {
    if (!this.privateBucket || !this.config.privacyApiToken) {
      throw new Error('Separate R2 staging bucket and R2 privacy token are required.');
    }
    const base = `https://api.cloudflare.com/client/v4/accounts/${encodeURIComponent(this.config.accountId)}/r2/buckets/${encodeURIComponent(this.privateBucket)}/domains`;
    interface DomainSettings {
      readonly success?: boolean;
      readonly result?: { readonly enabled?: boolean; readonly domains?: readonly {readonly enabled?: boolean}[] };
    }
    const read = async (route: string): Promise<DomainSettings> => {
      const response = await fetch(base + route, {
        headers: {Authorization: `Bearer ${this.config.privacyApiToken}`},
        signal: AbortSignal.timeout(3000),
      });
      if (!response.ok) throw new Error('R2 staging privacy could not be verified.');
      const result: unknown = await response.json();
      return result as DomainSettings;
    };
    const [managed, custom] = await Promise.all([read('/managed'), read('/custom')]);
    const domains = custom?.result?.domains;
    if (managed?.success !== true || managed.result?.enabled !== false ||
      custom?.success !== true || !Array.isArray(domains) ||
      domains.some((domain: { readonly enabled?: boolean } | null) => domain?.enabled !== false)) {
      throw new Error('R2 staging bucket public access could not be ruled out.');
    }
  }

  private resolveTargetBucket(cleanKey: string, isPublic: boolean): string {
    if (isPublic) {
      if (!isPublicStorageKey(cleanKey)) {
        throw new Error(
          `Refused to upload non-public key "${cleanKey}" into public R2 bucket.`,
        );
      }
      return this.publicBucket;
    }

    if (!this.privateBucket) {
      throw new Error(
        'R2_PRIVATE_BUCKET_NAME must be configured separately from R2_BUCKET_NAME before storing private archives.',
      );
    }

    return this.privateBucket;
  }

  async putObject(
    storageKey: string,
    bytes: Uint8Array,
    options: { readonly isPublic: boolean; readonly contentType: string },
  ): Promise<void> {
    const cleanKey = normalizeStorageKey(storageKey);
    if (!cleanKey || cleanKey.includes('..')) {
      throw new Error(`Invalid storage key "${storageKey}".`);
    }

    const bucket = this.resolveTargetBucket(cleanKey, options.isPublic);
    if (!options.isPublic) await this.assertPrivateStaging();
    await this.client.send(
      new PutObjectCommand({
        Bucket: bucket,
        Key: cleanKey,
        Body: bytes,
        ContentType: options.contentType,
        CacheControl: options.isPublic
          ? 'public, max-age=31536000, immutable'
          : 'private, no-store',
      }),
    );
  }

  async readObject(
    storageKey: string,
    options: { readonly isPublic: boolean },
  ): Promise<Uint8Array> {
    const cleanKey = normalizeStorageKey(storageKey);
    if (!cleanKey || cleanKey.includes('..')) {
      throw new Error(`Invalid storage key "${storageKey}".`);
    }
    const bucket = this.resolveTargetBucket(cleanKey, options.isPublic);
    const response = await this.client.send(
      new GetObjectCommand({
        Bucket: bucket,
        Key: cleanKey,
      }),
    );
    if (!response.Body) {
      throw new Error(`Object "${cleanKey}" has an empty body.`);
    }
    return response.Body.transformToByteArray();
  }

  async deleteObject(
    storageKey: string,
    options: { readonly isPublic: boolean },
  ): Promise<void> {
    const cleanKey = normalizeStorageKey(storageKey);
    if (!cleanKey || cleanKey.includes('..')) return;
    const bucket = this.resolveTargetBucket(cleanKey, options.isPublic);
    await this.client.send(
      new DeleteObjectCommand({
        Bucket: bucket,
        Key: cleanKey,
      }),
    );
  }

  async createPresignedUploadTarget(
    request: StorageUploadRequest,
  ): Promise<StorageUploadTarget> {
    const cleanKey = normalizeStorageKey(request.storageKey);
    if (!cleanKey || cleanKey.includes('..')) {
      throw new Error(`Invalid storage key "${request.storageKey}".`);
    }

    const bucket = this.resolveTargetBucket(cleanKey, request.isPublic);
    if (!request.isPublic) await this.assertPrivateStaging();
    const expiresInSeconds = 900;
    const command = new PutObjectCommand({
      Bucket: bucket,
      Key: cleanKey,
      ContentType: request.contentType,
      ContentLength: request.contentLengthBytes,
    });

    const uploadUrl = await getSignedUrl(this.client, command, {
      expiresIn: expiresInSeconds,
    });

    return {
      provider: 'r2',
      storageKey: cleanKey,
      uploadUrl,
      method: 'PUT',
      headers: {
        'Content-Type': request.contentType,
      },
      expiresAt: new Date(Date.now() + expiresInSeconds * 1000).toISOString(),
    };
  }
}

/**
 * Hybrid upload adapter: uploads studio photography (`images/*`) to Cloudinary
 * and 3D models / private Blender archives (`models/*`, `private/*`) to Cloudflare R2.
 */
export class HybridStorageUploadAdapter implements StorageUploadAdapter {
  readonly provider: StorageProviderKind = 'hybrid';
  private readonly imageUploader: CloudinaryUploadAdapter;
  private readonly modelUploader: R2StorageUploadAdapter;

  constructor(
    imageUploader: CloudinaryUploadAdapter,
    modelUploader: R2StorageUploadAdapter,
  ) {
    this.imageUploader = imageUploader;
    this.modelUploader = modelUploader;
  }

  assertPrivateStaging() {
    return this.modelUploader.assertPrivateStaging();
  }

  async putObject(
    storageKey: string,
    bytes: Uint8Array,
    options: { readonly isPublic: boolean; readonly contentType: string },
  ): Promise<void> {
    const cleanKey = normalizeStorageKey(storageKey);
    if (options.isPublic && cleanKey.startsWith('images/')) {
      return this.imageUploader.putObject(cleanKey, bytes, options);
    }
    return this.modelUploader.putObject(cleanKey, bytes, options);
  }

  async readObject(
    storageKey: string,
    options: { readonly isPublic: boolean },
  ): Promise<Uint8Array> {
    const cleanKey = normalizeStorageKey(storageKey);
    if (options.isPublic && cleanKey.startsWith('images/')) {
      throw new Error('Reading images back from Cloudinary is not required.');
    }
    return this.modelUploader.readObject(cleanKey, options);
  }

  async deleteObject(
    storageKey: string,
    options: { readonly isPublic: boolean },
  ): Promise<void> {
    const cleanKey = normalizeStorageKey(storageKey);
    if (options.isPublic && cleanKey.startsWith('images/')) {
      return this.imageUploader.deleteObject(cleanKey, options);
    }
    return this.modelUploader.deleteObject(cleanKey, options);
  }

  async createPresignedUploadTarget(
    request: StorageUploadRequest,
  ): Promise<StorageUploadTarget> {
    return this.modelUploader.createPresignedUploadTarget(request);
  }
}

/**
 * Placeholder upload adapter for AWS S3 until dedicated S3 credentials are configured.
 */
export class CloudUploadNotConfiguredAdapter implements StorageUploadAdapter {
  readonly provider: StorageProviderKind;

  constructor(provider: StorageProviderKind) {
    this.provider = provider;
  }

  putObject(): Promise<void> {
    return Promise.reject(
      new Error(
        `Direct server upload is not configured for STORAGE_PROVIDER="${this.provider}".`,
      ),
    );
  }

  createPresignedUploadTarget(
    _request: StorageUploadRequest,
  ): Promise<StorageUploadTarget> {
    return Promise.reject(
      new Error(
        `Presigned upload targets are not configured yet for STORAGE_PROVIDER="${this.provider}".`,
      ),
    );
  }
}

export function createStorageUploadAdapter(options: {
  readonly provider: StorageProviderKind;
  readonly publicRootDir: string;
  readonly privateRootDir: string;
  readonly cloudinaryUrl?: string;
  readonly r2?: Partial<R2UploadConfig>;
}): StorageUploadAdapter {
  if (options.provider === 'local') {
    return new LocalDiskUploadAdapter({
      publicRootDir: options.publicRootDir,
      privateRootDir: options.privateRootDir,
    });
  }

  if (options.provider === 'cloudinary') {
    if (!options.cloudinaryUrl) {
      throw new Error(
        'CLOUDINARY_URL must be configured when STORAGE_PROVIDER="cloudinary".',
      );
    }
    return new CloudinaryUploadAdapter(options.cloudinaryUrl);
  }

  if (options.provider === 'r2' || options.provider === 'hybrid') {
    const { accountId, bucketName, accessKeyId, secretAccessKey, privateBucketName, privacyApiToken } =
      options.r2 ?? {};
    if (!accountId || !bucketName || !accessKeyId || !secretAccessKey) {
      throw new Error(
        `R2_ACCOUNT_ID, R2_BUCKET_NAME, R2_ACCESS_KEY_ID, and R2_SECRET_ACCESS_KEY must be configured when STORAGE_PROVIDER="${options.provider}".`,
      );
    }

    const r2Adapter = new R2StorageUploadAdapter({
      accountId,
      bucketName,
      privateBucketName,
      privacyApiToken,
      accessKeyId,
      secretAccessKey,
    });

    if (options.provider === 'r2') {
      return r2Adapter;
    }

    if (!options.cloudinaryUrl) {
      throw new Error(
        'CLOUDINARY_URL must be configured when STORAGE_PROVIDER="hybrid".',
      );
    }

    return new HybridStorageUploadAdapter(
      new CloudinaryUploadAdapter(options.cloudinaryUrl),
      r2Adapter,
    );
  }

  return new CloudUploadNotConfiguredAdapter(options.provider);
}
