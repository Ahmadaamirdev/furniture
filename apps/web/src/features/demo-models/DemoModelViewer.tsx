import { ProductViewer } from '../../components/viewer/ProductViewer';
import { publicConfig } from '../../lib/config';
import type { DemoModel } from './DemoModelGallery';

export function DemoModelViewer({ model, androidArUrl }: { readonly model: DemoModel; readonly androidArUrl?: string }) {
  return (
    <div className="aspect-[4/3] min-h-64 border border-stone-300 bg-[#F3F0EB]">
      <ProductViewer
        sources={{ alt: model.title, glbUrl: model.url, posterUrl: model.posterUrl, arScale: 'auto' }}
        androidArUrl={androidArUrl}
        lightweight
        arMode="webxr"
        enableAr={publicConfig.enableAr && window.isSecureContext && Boolean(navigator.xr)}
      />
    </div>
  );
}
