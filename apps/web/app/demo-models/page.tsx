import type { Metadata } from 'next';
import { DemoModelGallery, type DemoModel } from '../../src/features/demo-models/DemoModelGallery';

export const metadata: Metadata = {
  title: 'Temporary 3D demos',
  robots: { index: false, follow: false },
};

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
    dimensionsCm: { width: 220, depth: 90, height: 85, seatHeight: 45, armrestHeight: 60 },
    usdzUrl: '/assets/demo-ar/model-1-fixed.usdz',
    url: '/assets/demo-ar/model-1-fixed.glb',
    posterUrl: '/assets/demo-ar/model-1.jpg',
  },
  {
    id: 'demo-model-2',
    title: 'Mid-century armchair',
    dimensionsCm: { width: 80, depth: 85, height: 90, seatHeight: 45, armrestHeight: 60 },
    usdzUrl: '/assets/demo-ar/model-2-fixed.usdz',
    url: '/assets/demo-ar/model-2-fixed.glb',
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
