import { Mesh, Texture, WebGLRenderer } from 'three';
import { USDZExporter } from 'three/addons/exporters/USDZExporter.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { KTX2Loader } from 'three/addons/loaders/KTX2Loader.js';
import { decompress } from 'three/addons/utils/WebGLTextureUtils.js';
import { basisTranscoderPath } from './decoderPaths';

const textureLimit = 1024;

export async function prepareQuickLook(url: string): Promise<Blob> {
  const renderer = new WebGLRenderer({ antialias: false });
  const textures = new Set<Texture>();
  const ktx2 = new KTX2Loader().setTranscoderPath(basisTranscoderPath).setWorkerLimit(2);
  const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);

  try {
    loader.setKTX2Loader(ktx2.detectSupport(renderer));
    const { scene } = await loader.loadAsync(url);
    try {
      // Quick Look needs USDZ. The supplied GLBs use GPU-compressed textures,
      // so the exporter must decode them before writing its PNG textures.
      const exporter = new USDZExporter();
      exporter.textureUtils = {
        decompress(texture: Texture) {
          const decoded = decompress(texture, textureLimit, renderer);
          textures.add(decoded);
          return decoded;
        },
      };
      const bytes = await exporter.parseAsync(scene, { maxTextureSize: textureLimit });
      return new Blob([new Uint8Array(bytes)], { type: 'model/vnd.usdz+zip' });
    } finally {
      scene.traverse((object) => {
        if (!(object instanceof Mesh)) return;
        const mesh = object as Mesh;
        mesh.geometry.dispose();
        const materials = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
        for (const material of materials) {
          for (const value of Object.values(material)) {
            if (value instanceof Texture) textures.add(value);
          }
          material.dispose();
        }
      });
    }
  } finally {
    for (const texture of textures) texture.dispose();
    ktx2.dispose();
    renderer.dispose();
    renderer.forceContextLoss();
  }
}
