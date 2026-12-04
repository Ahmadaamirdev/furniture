import sharp from 'sharp';
import { copyFileSync, mkdirSync, mkdtempSync, rmSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createServerConfig } from '@furniture/config';
import { createApiApp } from '../../apps/api/src/app';
import { createApiDependencies } from '../../apps/api/src/container';

export function createTestApiHarness(overrides: Record<string, string> = {}) {
  const tempDir = mkdtempSync(path.join(os.tmpdir(), 'furniture-test-'));
  const publicDir = path.join(tempDir, 'public');
  const privateDir = path.join(tempDir, 'private');
  const probe = 'images/soren-bench-primary.svg';
  mkdirSync(path.join(publicDir, 'images'), { recursive: true });
  copyFileSync(path.resolve(import.meta.dirname, '../../apps/web/public/assets', probe), path.join(publicDir, probe));


  const config = createServerConfig({
    NODE_ENV: 'test',
    USE_SEED_DATA: 'true',
    STORAGE_PROVIDER: 'local',
    ADMIN_API_TOKEN: 'test-admin-secret-token-1234',
    LOCAL_PUBLIC_ASSET_DIR: publicDir,
    LOCAL_PRIVATE_ASSET_DIR: privateDir,
    NEXT_PUBLIC_APP_URL: 'https://shop.example.com',
    ADMIN_APP_URL: 'https://studio.example.com',
    ASSET_BASE_URL: 'https://api.example.com',
    ...overrides,
  });

  const deps = createApiDependencies(config);
  const app = createApiApp(deps);

  return {
    app,
    deps,
    tempDir,
    publicDir,
    privateDir,
    cleanup() {
      rmSync(tempDir, { recursive: true, force: true });
    },
  };
}

/** Encodes complete raster data for publication-path validation. */
export async function makeTestPng(width: number, height: number) {
  return sharp({create: {width, height, channels: 3, background: '#bbbbbb'}}).png().toBuffer();
}

/** Creates a minimal valid JPEG with SOF0 frame dimensions. */
export function makeTestJpeg(width: number, height: number): Uint8Array {
  const buf = new Uint8Array(20);
  const view = new DataView(buf.buffer);
  // SOI
  buf[0] = 0xff;
  buf[1] = 0xd8;
  // SOF0 marker
  buf[2] = 0xff;
  buf[3] = 0xc0;
  view.setUint16(4, 11, false); // segment length
  buf[6] = 8; // precision
  view.setUint16(7, height, false);
  view.setUint16(9, width, false);
  buf[11] = 3;
  // EOI
  buf[15] = 0xff;
  buf[16] = 0xd9;
  return buf.subarray(0, 17);
}

/** Creates a minimal valid GLB 2.0 buffer with optional node transform and bounds. */
export function makeTestGlb(options: {
  readonly min?: [number, number, number];
  readonly max?: [number, number, number];
  readonly nodeScale?: [number, number, number];
  readonly nodeTranslation?: [number, number, number];
  readonly primitiveMode?: number;
  readonly indexCount?: number;
  readonly draco?: boolean;
} = {}): Uint8Array {
  const min = options.min ?? [-0.75, 0, -0.21];
  const max = options.max ?? [0.75, 0.45, 0.21];
  const gltf: Record<string, unknown> = {
    asset: { version: '2.0', generator: 'test-fixture' },
    scene: 0,
    scenes: [{ nodes: [0] }],
    nodes: [
      {
        mesh: 0,
        ...(options.nodeScale ? { scale: options.nodeScale } : {}),
        ...(options.nodeTranslation
          ? { translation: options.nodeTranslation }
          : {}),
      },
    ],
    meshes: [
      {
        primitives: [
          {
            attributes: { POSITION: 0 },
            indices: 1,
            ...(options.primitiveMode !== undefined
              ? { mode: options.primitiveMode }
              : {}),
            ...(options.draco
              ? { extensions: { KHR_draco_mesh_compression: { bufferView: 0 } } }
              : {}),
          },
        ],
      },
    ],
    accessors: [
      {
        type: 'VEC3',
        count: 24,
        min,
        max,
      },
      {
        type: 'SCALAR',
        count: options.indexCount ?? 36,
      },
    ],
    ...(options.draco
      ? { extensionsUsed: ['KHR_draco_mesh_compression'] }
      : {}),
  };

  const jsonBytes = new TextEncoder().encode(JSON.stringify(gltf));
  const paddedLen = Math.ceil(jsonBytes.byteLength / 4) * 4;
  const totalLen = 12 + 8 + paddedLen;
  const out = new Uint8Array(totalLen);
  const view = new DataView(out.buffer);
  view.setUint32(0, 0x46546c67, true); // glTF
  view.setUint32(4, 2, true); // version 2
  view.setUint32(8, totalLen, true);
  view.setUint32(12, paddedLen, true);
  view.setUint32(16, 0x4e4f534a, true); // JSON
  out.set(jsonBytes, 20);
  for (let i = jsonBytes.byteLength; i < paddedLen; i++) {
    out[20 + i] = 0x20; // space padding
  }
  return out;
}

/** Creates a minimal valid uncompressed ZIP/USDZ archive containing a root `.usdc` file. */
export function makeTestUsdz(options: {
  readonly filename?: string;
  readonly compressionMethod?: number;
  readonly align64?: boolean;
} = {}): Uint8Array {
  const filename = options.filename ?? 'scene.usdc';
  const compression = options.compressionMethod ?? 0;
  const nameBytes = new TextEncoder().encode(filename);
  const payload = new TextEncoder().encode('PXR-USDC-TEST');
  const baseHeaderLen = 30 + nameBytes.byteLength;
  const extraLen = options.align64
    ? (64 - (baseHeaderLen % 64)) % 64
    : 0;
  const dataOffset = baseHeaderLen + extraLen;
  const centralDirOffset = dataOffset + payload.byteLength;
  const centralEntryLen = 46 + nameBytes.byteLength;
  const eocdOffset = centralDirOffset + centralEntryLen;
  const totalLen = eocdOffset + 22;

  const out = new Uint8Array(totalLen);
  const view = new DataView(out.buffer);

  // Local file header
  view.setUint32(0, 0x04034b50, true);
  view.setUint16(4, 20, true);
  view.setUint16(8, compression, true);
  view.setUint32(18, payload.byteLength, true);
  view.setUint32(22, payload.byteLength, true);
  view.setUint16(26, nameBytes.byteLength, true);
  view.setUint16(28, extraLen, true);
  out.set(nameBytes, 30);
  out.set(payload, dataOffset);

  // Central directory header
  view.setUint32(centralDirOffset, 0x02014b50, true);
  view.setUint16(centralDirOffset + 4, 20, true);
  view.setUint16(centralDirOffset + 6, 20, true);
  view.setUint16(centralDirOffset + 10, compression, true);
  view.setUint32(centralDirOffset + 20, payload.byteLength, true);
  view.setUint32(centralDirOffset + 24, payload.byteLength, true);
  view.setUint16(centralDirOffset + 28, nameBytes.byteLength, true);
  view.setUint32(centralDirOffset + 42, 0, true);
  out.set(nameBytes, centralDirOffset + 46);

  // End of central directory
  view.setUint32(eocdOffset, 0x06054b50, true);
  view.setUint16(eocdOffset + 8, 1, true);
  view.setUint16(eocdOffset + 10, 1, true);
  view.setUint32(eocdOffset + 12, centralEntryLen, true);
  view.setUint32(eocdOffset + 16, centralDirOffset, true);

  return out;
}
