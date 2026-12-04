import type { GlbBoundingBoxMeters, GlbInspectionMetrics } from '@furniture/types';

interface GltfAccessor {
  readonly type?: string;
  readonly count?: number;
  readonly min?: readonly number[];
  readonly max?: readonly number[];
}

interface GltfPrimitive {
  readonly attributes?: Record<string, number>;
  readonly indices?: number;
  readonly mode?: number;
  readonly extensions?: Record<string, unknown>;
}

interface GltfMesh {
  readonly primitives?: readonly GltfPrimitive[];
}

interface GltfNode {
  readonly mesh?: number;
  readonly children?: readonly number[];
  readonly matrix?: readonly number[];
  readonly translation?: readonly number[];
  readonly rotation?: readonly number[];
  readonly scale?: readonly number[];
}

interface GltfScene {
  readonly nodes?: readonly number[];
}

interface GltfRoot {
  readonly asset?: {
    readonly version?: string;
    readonly generator?: string;
  };
  readonly scene?: number;
  readonly scenes?: readonly GltfScene[];
  readonly extensionsUsed?: readonly string[];
  readonly extensionsRequired?: readonly string[];
  readonly meshes?: readonly GltfMesh[];
  readonly materials?: readonly unknown[];
  readonly nodes?: readonly GltfNode[];
  readonly images?: readonly unknown[];
  readonly textures?: readonly unknown[];
  readonly accessors?: readonly GltfAccessor[];
}

const GLB_MAGIC = 0x46546c67; // "glTF"
const GLB_JSON_CHUNK_TYPE = 0x4e4f534a; // "JSON"
const DRACO_EXTENSION = 'KHR_draco_mesh_compression';

type Mat4 = [
  number, number, number, number,
  number, number, number, number,
  number, number, number, number,
  number, number, number, number,
];

function identityMat4(): Mat4 {
  return [
    1, 0, 0, 0,
    0, 1, 0, 0,
    0, 0, 1, 0,
    0, 0, 0, 1,
  ];
}

function multiplyMat4(a: Mat4, b: Mat4): Mat4 {
  const out = new Array<number>(16).fill(0) as Mat4;
  for (let col = 0; col < 4; col++) {
    for (let row = 0; row < 4; row++) {
      let sum = 0;
      for (let k = 0; k < 4; k++) {
        sum += (a[k * 4 + row] ?? 0) * (b[col * 4 + k] ?? 0);
      }
      out[col * 4 + row] = sum;
    }
  }
  return out;
}

function nodeLocalMatrix(node: GltfNode): Mat4 {
  if (node.matrix && node.matrix.length === 16) {
    return node.matrix as unknown as Mat4;
  }

  const tx = node.translation?.[0] ?? 0;
  const ty = node.translation?.[1] ?? 0;
  const tz = node.translation?.[2] ?? 0;

  const qx = node.rotation?.[0] ?? 0;
  const qy = node.rotation?.[1] ?? 0;
  const qz = node.rotation?.[2] ?? 0;
  const qw = node.rotation?.[3] ?? 1;

  const sx = node.scale?.[0] ?? 1;
  const sy = node.scale?.[1] ?? 1;
  const sz = node.scale?.[2] ?? 1;

  const x2 = qx + qx;
  const y2 = qy + qy;
  const z2 = qz + qz;
  const xx = qx * x2;
  const xy = qx * y2;
  const xz = qx * z2;
  const yy = qy * y2;
  const yz = qy * z2;
  const zz = qz * z2;
  const wx = qw * x2;
  const wy = qw * y2;
  const wz = qw * z2;

  return [
    (1 - (yy + zz)) * sx, (xy + wz) * sx, (xz - wy) * sx, 0,
    (xy - wz) * sy, (1 - (xx + zz)) * sy, (yz + wx) * sy, 0,
    (xz + wy) * sz, (yz - wx) * sz, (1 - (xx + yy)) * sz, 0,
    tx, ty, tz, 1,
  ];
}

function transformPoint(m: Mat4, x: number, y: number, z: number): [number, number, number] {
  return [
    m[0] * x + m[4] * y + m[8] * z + m[12],
    m[1] * x + m[5] * y + m[9] * z + m[13],
    m[2] * x + m[6] * y + m[10] * z + m[14],
  ];
}

function primitiveTriangleCount(
  primitive: GltfPrimitive,
  accessors: readonly GltfAccessor[],
): number {
  const mode = primitive.mode ?? 4; // 4 = TRIANGLES
  let vertexCount = 0;

  if (primitive.indices !== undefined) {
    vertexCount = accessors[primitive.indices]?.count ?? 0;
  } else if (primitive.attributes?.POSITION !== undefined) {
    vertexCount = accessors[primitive.attributes.POSITION]?.count ?? 0;
  }

  switch (mode) {
    case 4: // TRIANGLES
      return Math.floor(vertexCount / 3);
    case 5: // TRIANGLE_STRIP
    case 6: // TRIANGLE_FAN
      return vertexCount >= 3 ? vertexCount - 2 : 0;
    default: // POINTS / LINES
      return 0;
  }
}

/**
 * Inspects a binary glTF 2.0 (`.glb`) buffer without external WebGL dependencies.
 * Computes scene/world-space bounding boxes using node transforms, handles all
 * glTF primitive modes, checks actual Draco primitive extensions, and reports
 * floor-origin alignment (`minYOffsetMeters`).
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
  const nodes = gltf.nodes ?? [];

  let triangleCount = 0;
  let hasPrimitiveDraco = false;

  for (const mesh of meshes) {
    for (const primitive of mesh.primitives ?? []) {
      triangleCount += primitiveTriangleCount(primitive, accessors);
      if (primitive.extensions && DRACO_EXTENSION in primitive.extensions) {
        hasPrimitiveDraco = true;
      }
    }
  }

  const minBounds: [number, number, number] = [Infinity, Infinity, Infinity];
  const maxBounds: [number, number, number] = [-Infinity, -Infinity, -Infinity];
  let hasBounds = false;
  let usedSceneSpace = false;

  const accumulateTransformedMesh = (meshIndex: number, worldMatrix: Mat4) => {
    const mesh = meshes[meshIndex];
    if (!mesh) return;
    for (const primitive of mesh.primitives ?? []) {
      const posIndex = primitive.attributes?.POSITION;
      if (posIndex === undefined) continue;
      const posAccessor = accessors[posIndex];
      if (
        !posAccessor?.min ||
        !posAccessor.max ||
        posAccessor.min.length < 3 ||
        posAccessor.max.length < 3
      ) {
        continue;
      }

      hasBounds = true;
      const xs = [posAccessor.min[0]!, posAccessor.max[0]!];
      const ys = [posAccessor.min[1]!, posAccessor.max[1]!];
      const zs = [posAccessor.min[2]!, posAccessor.max[2]!];

      for (const x of xs) {
        for (const y of ys) {
          for (const z of zs) {
            const [wx, wy, wz] = transformPoint(worldMatrix, x, y, z);
            minBounds[0] = Math.min(minBounds[0], wx);
            minBounds[1] = Math.min(minBounds[1], wy);
            minBounds[2] = Math.min(minBounds[2], wz);
            maxBounds[0] = Math.max(maxBounds[0], wx);
            maxBounds[1] = Math.max(maxBounds[1], wy);
            maxBounds[2] = Math.max(maxBounds[2], wz);
          }
        }
      }
    }
  };

  if (nodes.length > 0) {
    usedSceneSpace = true;
    const activeSceneIndex = gltf.scene ?? 0;
    const activeScene = gltf.scenes?.[activeSceneIndex];

    let rootNodeIndices: readonly number[];
    if (activeScene?.nodes && activeScene.nodes.length > 0) {
      rootNodeIndices = activeScene.nodes;
    } else {
      const referencedChildren = new Set<number>();
      for (const node of nodes) {
        for (const childIdx of node.children ?? []) {
          referencedChildren.add(childIdx);
        }
      }
      rootNodeIndices = nodes
        .map((_, idx) => idx)
        .filter((idx) => !referencedChildren.has(idx));
    }

    const visited = new Set<number>();
    const visitNode = (nodeIndex: number, parentWorld: Mat4) => {
      if (visited.has(nodeIndex)) return;
      const node = nodes[nodeIndex];
      if (!node) return;
      visited.add(nodeIndex);

      const world = multiplyMat4(parentWorld, nodeLocalMatrix(node));
      if (node.mesh !== undefined) {
        accumulateTransformedMesh(node.mesh, world);
      }
      for (const childIdx of node.children ?? []) {
        visitNode(childIdx, world);
      }
    };

    const identity = identityMat4();
    for (const rootIdx of rootNodeIndices) {
      visitNode(rootIdx, identity);
    }
  } else {
    const identity = identityMat4();
    for (let i = 0; i < meshes.length; i++) {
      accumulateTransformedMesh(i, identity);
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

  const declaredDraco =
    (gltf.extensionsUsed ?? []).includes(DRACO_EXTENSION) ||
    (gltf.extensionsRequired ?? []).includes(DRACO_EXTENSION);
  const usesDracoCompression = declaredDraco && hasPrimitiveDraco;

  const textureCount = Math.max(
    gltf.images?.length ?? 0,
    gltf.textures?.length ?? 0,
  );

  return {
    gltfVersion: version,
    generator: gltf.asset?.generator,
    meshCount: meshes.length,
    materialCount: gltf.materials?.length ?? 0,
    nodeCount: nodes.length,
    triangleCount,
    textureCount,
    usesDracoCompression,
    minYOffsetMeters: boundingBox ? roundTo(boundingBox.min[1], 4) : undefined,
    boundingBox,
    boundsSpace: usedSceneSpace ? 'scene_world' : 'accessor_local',
  };
}

function roundTo(value: number, decimals: number): number {
  const factor = 10 ** decimals;
  return Math.round(value * factor) / factor;
}
