import type { Metadata } from 'next';
import { DemoModelGallery, type DemoModel } from '../../src/features/demo-models/DemoModelGallery';

export const metadata: Metadata = {
  title: 'Temporary 3D demos',
  robots: { index: false, follow: false },
};

const cdn = 'https://res.cloudinary.com/nol4eyyl/raw/upload';
// Temporary fixtures for checking 3D and AR without publishing catalogue assets.
const demoModels: readonly DemoModel[] = [
  {
    id: 'DISD-TB210',
    title: 'Triangular Hydraulic Breaker',
    url: `${cdn}/v1789235002/disd_assets/tripo_pbr_model_4be6fa61-73bb-4da0-b263-fd93bf51e0cc_meshopt_ktx2.glb`,
  },
  {
    id: 'DISD-FL500-4WD',
    title: 'Heavy-Duty All-Terrain Forklift',
    url: `${cdn}/v1789235018/disd_assets/tripo_pbr_model_ee9cdc69-76a0-42b8-8eea-c47ed3342c9a_meshopt_ktx2.glb`,
  },
  {
    id: 'DISD-VC80',
    title: 'High-Frequency Vibrating Compactor',
    url: `${cdn}/v1789235019/disd_assets/tripo_pbr_model_003af8d7-9e6e-4ee6-a122-b9971804e582_meshopt_ktx2.glb`,
  },
  {
    id: 'DISD-EX360HD',
    title: 'Heavy Crawler Hydraulic Excavator',
    url: `${cdn}/v1789235021/disd_assets/tripo_pbr_model_056f077c-e0e5-4fc8-9e06-1e2d0d78fbd2_meshopt_ktx2.glb`,
  },
  {
    id: 'DISD-WG360',
    title: 'Industrial Hydraulic Wood & Stone Grapple',
    url: `${cdn}/v1789235022/disd_assets/tripo_pbr_model_67a24335-d80a-4bef-978a-3c607204e711_meshopt_ktx2.glb`,
  },
  {
    id: 'base-model',
    title: 'Base Model',
    url: `${cdn}/v1789133433/disd_assets/tripo_base_model_384f6ea7-7cd5-40dd-8e0f-d5c22654ab44_meshopt_v2.glb`,
  },
];

export default function DemoModelsPage() {
  return (
    <div className="space-y-6">
      <h1 className="font-serif text-3xl sm:text-4xl">Temporary 3D demos</h1>
      <DemoModelGallery models={demoModels} />
    </div>
  );
}
