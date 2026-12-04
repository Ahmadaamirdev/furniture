import type { Metadata } from 'next';
import { DemoModelGallery, type DemoModel } from '../../src/features/demo-models/DemoModelGallery';

export const metadata: Metadata = {
  title: 'Temporary 3D demos',
  robots: { index: false, follow: false },
};

const cdn = 'https://res.cloudinary.com/wtnv6tyq/raw/upload/models';
// Temporary fixtures for checking 3D and AR without publishing catalogue assets.
const demoModels: readonly DemoModel[] = [
  {
    id: 'demo-model-1',
    title: 'Demo Model 1',
    usdzUrl: '/assets/demo-ar/model-1.usdz',
    url: `${cdn}/tripo_pbr_model_934c989f-ef03-4f9c-9733-be46675b020b_meshopt.glb`,
  },
  {
    id: 'demo-model-2',
    title: 'Demo Model 2',
    usdzUrl: '/assets/demo-ar/model-2.usdz',
    url: `${cdn}/tripo_pbr_model_5f92aca0-452b-440e-a879-34a03a29e54d_meshopt.glb`,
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
