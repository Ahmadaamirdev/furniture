import type { Metadata } from 'next';
import { DemoModelGallery, type DemoModel } from '../../src/features/demo-models/DemoModelGallery';

export const metadata: Metadata = {
  title: 'Temporary 3D demos',
  robots: { index: false, follow: false },
};

// Temporary fixtures for checking 3D and AR without publishing catalogue assets.
const demoModels: readonly DemoModel[] = [
  {
    id: 'demo-model-1',
    title: 'Demo Model 1',
    usdzUrl: '/assets/demo-ar/model-1.usdz',
    url: '/assets/demo-ar/model-1.glb',
    posterUrl: '/assets/demo-ar/model-1.jpg',
  },
  {
    id: 'demo-model-2',
    title: 'Demo Model 2',
    usdzUrl: '/assets/demo-ar/model-2.usdz',
    url: '/assets/demo-ar/model-2.glb',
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
