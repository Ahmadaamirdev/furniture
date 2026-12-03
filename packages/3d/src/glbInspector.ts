export interface GlbBoundingBoxMeters {
  readonly min: readonly [number, number, number];
  readonly max: readonly [number, number, number];
  readonly width: number;
  readonly height: number;
  readonly depth: number;
}

export interface GlbInspectionMetrics {
  readonly gltfVersion: number;
  readonly generator?: string;
  readonly meshCount: number;
  readonly materialCount: number;
  readonly nodeCount: number;
  readonly triangleCount: number;
  readonly textureCount: number;
  readonly usesDracoCompression: boolean;
  readonly minYOffsetMeters?: number;
  readonly boundingBox?: GlbBoundingBoxMeters;
}

interface GltfAccessor {
  readonly type?: string;
  readonly count?: number;
  readonly min?: readonly number[];
  readonly max?: readonly number[];
}

interface GltfPrimitive {
  readonly attributes?: Record<string, number>;
  readonly indices?: number;
}

interface GltfMesh {
  readonly primitives?: readonly GltfPrimitive[];
}

interface GltfRoot {
  readonly asset?: {
    readonly version?: string;
    readonly generator?: string;
  };
  readonly extensionsUsed?: readonly string[];
  readonly extensionsRequired?: readonly string[];
  readonly meshes?: readonly GltfMesh[];
  readonly materials?: readonly unknown[];
  readonly nodes?: readonly unknown[];
  readonly images?: readonly unknown[];
  readonly textures?: readonly unknown[];
  readonly accessors?: readonly GltfAccessor[];
}

const GLB_MAGIC = 0x46546c67; // "glTF"
const GLB_JSON_CHUNK_TYPE = 0x4e4f534a; // "JSON"
const DRACO_EXTENSION = 'KHR_draco_mesh_compression';

/**
 * Inspects a binary glTF 2.0 (`.glb`) buffer without external WebGL dependencies.
 * Extracts geometry counts, Draco compression usage, texture counts, floor-origin
 * alignment (`minYOffsetMeters`), and real-world bounding-box dimensions (in meters).
 */
export function inspectGlbBytes(bytes: Uint8Array): GlbInspectionMetrics {
  if (bytes.byteLength < 20) {
    throw new Error('GLB file is too small to contain a valid header.');
  }

  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const magic = view.getUint32(0, true);
  if (magic !== GLB_MAGIC) {
    throw new Error('Invalid GLB header magic; expected binary glTF ("glTF").');
  }

  const version = view.getUint32(4, true);
  if (version !== 2) {
    throw new Error(`Unsupported glTF version ${version}; expected glTF 2.0.`);
  }

  const declaredLength = view.getUint32(8, true);
  if (declaredLength > bytes.byteLength) {
    throw new Error(
      `Truncated GLB buffer: header declares ${declaredLength} bytes, received ${bytes.byteLength}.`,
    );
  }

  const jsonChunkLength = view.getUint32(12, true);
  const jsonChunkType = view.getUint32(16, true);
  if (jsonChunkType !== GLB_JSON_CHUNK_TYPE) {
    throw new Error('First GLB chunk must be JSON.');
  }
  if (20 + jsonChunkLength > bytes.byteLength) {
    throw new Error('GLB JSON chunk exceeds file length.');
  }

  const jsonSlice = bytes.subarray(20, 20 + jsonChunkLength);
  const jsonText = new TextDecoder('utf-8').decode(jsonSlice);
  const gltf = JSON.parse(jsonText) as GltfRoot;

  const meshes = gltf.meshes ?? [];
  const accessors = gltf.accessors ?? [];

  let triangleCount = 0;
  const minBounds: [number, number, number] = [Infinity, Infinity, Infinity];
  const maxBounds: [number, number, number] = [-Infinity, -Infinity, -Infinity];
  let hasBounds = false;

  for (const mesh of meshes) {
    for (const primitive of mesh.primitives ?? []) {
      if (primitive.indices !== undefined) {
        const indexAccessor = accessors[primitive.indices];
        if (indexAccessor?.count !== undefined) {
          triangleCount += Math.floor(indexAccessor.count / 3);
        }
      } else if (primitive.attributes?.POSITION !== undefined) {
        const posAccessor = accessors[primitive.attributes.POSITION];
        if (posAccessor?.count !== undefined) {
          triangleCount += Math.floor(posAccessor.count / 3);
        }
      }

      const posIndex = primitive.attributes?.POSITION;
      if (posIndex !== undefined) {
        const posAccessor = accessors[posIndex];
        if (
          posAccessor?.min &&
          posAccessor.max &&
          posAccessor.min.length >= 3 &&
          posAccessor.max.length >= 3
        ) {
          hasBounds = true;
          for (let axis = 0; axis < 3; axis++) {
            const lo = posAccessor.min[axis];
            const hi = posAccessor.max[axis];
            const curMin = minBounds[axis];
            const curMax = maxBounds[axis];
            if (
              lo !== undefined &&
              hi !== undefined &&
              curMin !== undefined &&
              curMax !== undefined
            ) {
              minBounds[axis] = Math.min(curMin, lo);
              maxBounds[axis] = Math.max(curMax, hi);
            }
          }
        }
      }
    }
  }

  const boundingBox: GlbBoundingBoxMeters | undefined = hasBounds
    ? {
        min: minBounds,
        max: maxBounds,
        width: roundTo(maxBounds[0] - minBounds[0], 4),
        height: roundTo(maxBounds[1] - minBounds[1], 4),
        depth: roundTo(maxBounds[2] - minBounds[2], 4),
      }
    : undefined;

  const usesDracoCompression =
    (gltf.extensionsUsed ?? []).includes(DRACO_EXTENSION) ||
    (gltf.extensionsRequired ?? []).includes(DRACO_EXTENSION);

  const textureCount = Math.max(
    gltf.images?.length ?? 0,
    gltf.textures?.length ?? 0,
  );

  return {
    gltfVersion: version,
    generator: gltf.asset?.generator,
    meshCount: meshes.length,
    materialCount: gltf.materials?.length ?? 0,
    nodeCount: gltf.nodes?.length ?? 0,
    triangleCount,
    textureCount,
    usesDracoCompression,
    minYOffsetMeters: boundingBox ? roundTo(boundingBox.min[1], 4) : undefined,
    boundingBox,
  };
}

function roundTo(value: number, decimals: number): number {
  const factor = 10 ** decimals;
  return Math.round(value * factor) / factor;
}
