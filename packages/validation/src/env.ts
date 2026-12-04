import { z } from 'zod';

export const storageProviderKindSchema = z.enum([
  'local',
  'r2',
  's3',
  'cloudinary',
  'hybrid',
]);

export const publicEnvSchema = z.object({
  VITE_APP_NAME: z.string().min(1).default('Atelier Nord'),
  VITE_APP_URL: z.string().url().default('http://localhost:5173'),
  VITE_API_BASE_URL: z.string().default(''),
  VITE_ASSET_BASE_URL: z.string().default(''),
  VITE_STORAGE_PROVIDER: storageProviderKindSchema.default('local'),
  VITE_DEMO_MODE: z
    .enum(['true', 'false'])
    .default('false')
    .transform((value) => value === 'true'),
  VITE_ENABLE_AR: z
    .enum(['true', 'false'])
    .default('true')
    .transform((value) => value === 'true'),
});

export const serverEnvSchema = z.object({
  NODE_ENV: z
    .enum(['development', 'test', 'production'])
    .default('development'),
  DATABASE_URL: z.string().min(1).optional(),
  DATABASE_URL_UNPOOLED: z.string().min(1).optional(),
  API_PORT: z.coerce.number().int().min(1).max(65535).default(4000),
  NEXT_PUBLIC_APP_URL: z.string().url().default('http://localhost:5173'),
  ADMIN_APP_URL: z.string().url().default('http://localhost:5174'),
  ASSET_BASE_URL: z.string().default(''),
  STORAGE_PROVIDER: storageProviderKindSchema.default('local'),
  CLOUDINARY_URL: z.string().min(1).optional(),
  CLOUDINARY_MAX_RAW_MB: z.coerce.number().int().min(1).max(500).default(10),
  R2_ACCOUNT_ID: z.string().min(1).optional(),
  R2_BUCKET_NAME: z.string().min(1).optional(),
  R2_PRIVACY_API_TOKEN: z.string().min(1).optional(),
  STORAGE_READINESS_KEY: z.string().min(1).optional(),
  R2_PRIVATE_BUCKET_NAME: z.string().min(1).optional(),
  R2_ACCESS_KEY_ID: z.string().min(1).optional(),
  R2_SECRET_ACCESS_KEY: z.string().min(1).optional(),
  R2_PUBLIC_BASE_URL: z.string().url().optional(),
  ADMIN_API_TOKEN: z.string().min(1).optional(),
  ALLOW_INSECURE_DEMO_ADMIN: z
    .enum(['true', 'false'])
    .default('false')
    .transform((value) => value === 'true'),
  LOCAL_PUBLIC_ASSET_DIR: z.string().min(1).optional(),
  LOCAL_PRIVATE_ASSET_DIR: z.string().min(1).optional(),
  USE_SEED_DATA: z
    .enum(['true', 'false'])
    .default('false')
    .transform((value) => value === 'true'),
});

export interface ValidationSuccess<T> {
  readonly ok: true;
  readonly data: T;
}

export interface ValidationFailure {
  readonly ok: false;
  readonly issues: readonly string[];
}

export type ValidationResult<T> = ValidationSuccess<T> | ValidationFailure;

export function parseWithSchema<
  Output,
  Def extends z.ZodTypeDef = z.ZodTypeDef,
  Input = unknown,
>(
  schema: z.ZodType<Output, Def, Input>,
  input: unknown,
): ValidationResult<Output> {
  const result = schema.safeParse(input);
  if (result.success) {
    return { ok: true, data: result.data };
  }

  return {
    ok: false,
    issues: result.error.issues.map((issue) => {
      const path = issue.path.length > 0 ? `${issue.path.join('.')}: ` : '';
      return `${path}${issue.message}`;
    }),
  };
}
