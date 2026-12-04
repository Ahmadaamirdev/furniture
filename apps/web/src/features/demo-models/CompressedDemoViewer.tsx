import { useEffect, useState } from 'react';
import { ProductViewer } from '../../components/viewer/ProductViewer';
import { publicConfig } from '../../lib/config';
import { useArCapabilities } from '../ar/useArCapabilities';
import { basisTranscoderPath, meshoptDecoderUrl } from './decoderPaths';

// The model-viewer constructor reads decoder settings from the global object.
const viewerWindow = window as Window & {
  ModelViewerElement?: { ktx2TranscoderLocation?: string; meshoptDecoderLocation?: string };
};
Object.assign(viewerWindow.ModelViewerElement ??= {}, {
  ktx2TranscoderLocation: basisTranscoderPath,
  meshoptDecoderLocation: meshoptDecoderUrl,
});

export function CompressedDemoViewer({ title, url, usdzUrl }: {
  readonly title: string;
  readonly url: string;
  readonly usdzUrl: string;
}) {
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
      {iPhoneAr && (
        <a
          href={usdzUrl}
          rel="ar"
          aria-label="View in your room"
          className="inline-flex min-h-11 items-center justify-center bg-stone-900 px-4 py-2 text-sm font-medium text-white after:content-[attr(aria-label)]"
        >
          <img alt="" src="data:image/gif;base64,R0lGODlhAQABAAD/ACwAAAAAAQABAAACADs=" width="1" height="1" />
        </a>
      )}
      <div className="aspect-[4/3] min-h-64 border border-stone-300 bg-[#F3F0EB]">
        <ProductViewer
          sources={{ alt: `${title} 3D demo model`, glbUrl: url, arScale: 'auto' }}
          arMode="webxr"
          enableAr={androidAr}
        />
      </div>
      {(androidAr || iPhoneAr) && (
        <p className="text-sm text-stone-600">Allow camera access, move your phone over a clear floor and tap to place. Pinch to resize the demo.</p>
      )}
      {publicConfig.enableAr && isAndroidChrome && !window.isSecureContext && (
        <p className="text-sm text-stone-600">Open this page over HTTPS to enable Android camera placement.</p>
      )}
      {checkAndroid && webXrAvailable === false && (
        <p className="text-sm text-stone-600">Camera placement requires an ARCore-compatible device with Google Play Services for AR enabled.</p>
      )}
      {publicConfig.enableAr && !supportsArQuickLook && !isAndroidChrome && (
        <p className="text-sm text-stone-600">Open 3D Demos in Chrome on a compatible Android phone or Chrome or Safari on iPhone for camera placement.</p>
      )}
    </div>
  );
}
