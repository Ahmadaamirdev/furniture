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
    dimensionsCm: { width: 185, depth: 90, height: 85 },
    usdzUrl: '/assets/demo-ar/model-1.usdz?size=185x90x85',
    url: '/assets/demo-ar/model-1.glb?size=185x90x85',
    posterUrl: '/assets/demo-ar/model-1.jpg',
  },
  {
    id: 'demo-model-2',
    title: 'Mid-century armchair',
    dimensionsCm: { width: 80, depth: 85, height: 90 },
    usdzUrl: '/assets/demo-ar/model-2.usdz?size=80x85x90',
    url: '/assets/demo-ar/model-2.glb?size=80x85x90',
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
