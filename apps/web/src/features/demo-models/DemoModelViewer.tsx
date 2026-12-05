import { ProductViewer } from '../../components/viewer/ProductViewer';
import type { DemoModel } from './DemoModelGallery';

export function DemoModelViewer({ model }: { readonly model: DemoModel }) {
  const dimensions = model.dimensionsCm
    ? {
        width: model.dimensionsCm.width,
        depth: model.dimensionsCm.depth,
        height: model.dimensionsCm.height,
        unit: 'cm' as const,
      }
    : undefined;

  return (
    <div className="aspect-[4/3] min-h-64 border border-stone-300 bg-[#F3F0EB]">
      <ProductViewer
        sources={{ alt: model.title, glbUrl: model.url, posterUrl: model.posterUrl, arScale: 'fixed' }}
        dimensions={dimensions}
        lightweight
        enableAr={false}
      />
    </div>
  );
}
