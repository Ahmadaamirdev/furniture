import type { DemoModel } from './DemoModelGallery';
import { useEffect, useState } from 'react';
import { ProductViewer } from '../../components/viewer/ProductViewer';
import { publicConfig } from '../../lib/config';
import { useArCapabilities } from '../ar/useArCapabilities';
import { basisTranscoderPath, meshoptDecoderUrl } from './decoderPaths';
import { DemoQuickLook } from './DemoQuickLook';

// The model-viewer constructor reads decoder settings from the global object.
const viewerWindow = window as Window & {
  ModelViewerElement?: { ktx2TranscoderLocation?: string; meshoptDecoderLocation?: string };
};
Object.assign(viewerWindow.ModelViewerElement ??= {}, {
  ktx2TranscoderLocation: basisTranscoderPath,
  meshoptDecoderLocation: meshoptDecoderUrl,
});

export function CompressedDemoViewer({ title, url, usdzUrl, dimensions }: Omit<DemoModel, 'id'>) {
  const { supportsArQuickLook, supportsSceneViewer: isAndroidChrome } = useArCapabilities();
  const [webXrAvailable, setWebXrAvailable] = useState<boolean | null>(null);
  const checkAndroid = publicConfig.enableAr && isAndroidChrome && window.isSecureContext;

  useEffect(() => {
    if (!checkAndroid) return;
    const xr = (navigator as Navigator & {
      xr?: { isSessionSupported(mode: 'immersive-ar'): Promise<boolean> };
    }).xr;
    let current = true;
    void (xr?.isSessionSupported('immersive-ar') ?? Promise.resolve(false))
      .catch(() => false)
      .then((supported) => {
        if (current) setWebXrAvailable(supported);
      });
    return () => { current = false; };
  }, [checkAndroid]);

  const androidAr = checkAndroid && webXrAvailable === true;
  const iPhoneAr = publicConfig.enableAr && supportsArQuickLook;

  return (
    <div className="space-y-3">
      <div className="aspect-[4/3] min-h-64 border border-stone-300 bg-[#F3F0EB]">
        <ProductViewer
          sources={{ alt: `${title} 3D demo model`, glbUrl: url, arScale: dimensions ? 'fixed' : 'auto' }}
          dimensions={dimensions}
          arMode="webxr"
          enableAr={androidAr}
        />
      </div>
      {iPhoneAr && (usdzUrl ? (
        <a rel="ar" href={usdzUrl + '#allowsContentScaling=0'} aria-label="View in your space"
          className="inline-flex items-center gap-2 bg-stone-900 px-4 py-3 text-sm text-white">
          <img src="/assets/images/sample-sofa.png" alt="" width="48" height="32" />
          View in your space
        </a>
      ) : <DemoQuickLook modelUrl={url} />)}
      {(androidAr || iPhoneAr) && (
        <p className="text-sm text-stone-600">Allow camera access, move your phone over a clear floor and tap to place. {dimensions ? 'The sofa is shown at its actual size.' : 'Pinch to resize the demo.'}</p>
      )}
      {publicConfig.enableAr && isAndroidChrome && !window.isSecureContext && (
        <p className="text-sm text-stone-600">Open this page over HTTPS to enable Android camera placement.</p>
      )}
      {checkAndroid && webXrAvailable === false && (
        <p className="text-sm text-stone-600">Camera placement requires an ARCore-compatible device with Google Play Services for AR enabled.</p>
      )}
      {publicConfig.enableAr && !supportsArQuickLook && !isAndroidChrome && (
        <p className="text-sm text-stone-600">Open 3D Demos in Chrome on a compatible Android phone or Safari on iPhone for camera placement.</p>
      )}
    </div>
  );
}
