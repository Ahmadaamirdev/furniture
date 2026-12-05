import type { Metadata } from 'next';
import { DemoModelGallery, type DemoModel } from '../../src/features/demo-models/DemoModelGallery';

export const metadata: Metadata = {
  title: 'Temporary 3D demos',
  robots: { index: false, follow: false },
};

const cdn = 'https://res.cloudinary.com/wtnv6tyq/raw/upload';

// Temporary fixtures for checking 3D and AR without publishing catalogue assets.
const demoModels: readonly DemoModel[] = [
  {
    id: 'sample-sofa',
    title: 'Sample sofa · 210 × 90 × 85 cm',
    url: '/assets/models/sample-sofa.glb',
    usdzUrl: '/assets/models/sample-sofa.usdz',
    dimensionsCm: { width: 210, depth: 90, height: 85 },
    posterUrl: '/assets/images/sample-sofa.png',
  },
  {
    id: 'demo-model-1',
    title: 'Two-seater sofa',
    dimensionsCm: { width: 185, depth: 75.8, height: 73.2 },
    usdzUrl: `${cdn}/v1796489814/models/tripo_pbr_model_934c989f-ef03-4f9c-9733-be46675b020b.usdz`,
    url: `${cdn}/v1796489805/models/tripo_pbr_model_934c989f-ef03-4f9c-9733-be46675b020b_meshopt.glb`,
    posterUrl: '/assets/demo-ar/model-1.jpg',
  },
  {
    id: 'demo-model-2',
    title: 'Mid-century armchair',
    dimensionsCm: { width: 78.7, depth: 85.6, height: 90 },
    usdzUrl: `${cdn}/v1796489825/models/tripo_pbr_model_5f92aca0-452b-440e-a879-34a03a29e54d.usdz`,
    url: `${cdn}/v1796489807/models/tripo_pbr_model_5f92aca0-452b-440e-a879-34a03a29e54d_meshopt.glb`,
    posterUrl: '/assets/demo-ar/model-2.jpg',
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
