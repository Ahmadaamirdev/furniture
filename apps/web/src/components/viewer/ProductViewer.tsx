import '@google/model-viewer';
import { useEffect, useRef, useState } from 'react';
import type {
  ProductDimensions,
  ProductViewerSources,
  ViewerLoadState,
} from '@furniture/types';
import { ViewerError } from './ViewerError';
import { ViewerLoading } from './ViewerLoading';
import type { ModelViewerElement } from './model-viewer';

export interface ProductViewerProps {
  readonly sources: ProductViewerSources;
  readonly dimensions?: ProductDimensions;
  readonly enableAr?: boolean;
  readonly lightweight?: boolean;
  readonly androidArUrl?: string;
  readonly arMode?: 'scene-viewer' | 'webxr';
  readonly className?: string;
}

type LightingPreset = 'daylight' | 'warm';

function prefersReducedMotion(): boolean {
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') {
    return false;
  }
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

/**
 * Isolated 3D & AR viewer wrapper around Google `<model-viewer>`.
 * Only this module imports `@google/model-viewer`; the rest of the application
 * communicates solely via the technology-agnostic `ProductViewerSources` contract.
 */
export function ProductViewer({
  sources,
  dimensions,
  enableAr = true,
  lightweight = false,
  androidArUrl,
  arMode = 'scene-viewer',
  className = '',
}: ProductViewerProps) {
  const viewerRef = useRef<ModelViewerElement | null>(null);
  const [loadState, setLoadState] = useState<ViewerLoadState>(
    sources.glbUrl ? 'loading' : 'idle',
  );
  const [loadNotice, setLoadNotice] = useState<string>();
  const [retryKey, setRetryKey] = useState(0);
  const [showDimensions, setShowDimensions] = useState(false);
  const [lighting, setLighting] = useState<LightingPreset>('daylight');
  const [arStatusError, setArStatusError] = useState<string | null>(null);
  const reducedMotion = prefersReducedMotion();
  const roomAction = arMode === 'webxr' ? 'View in your space' : 'View in Your Room (Android AR)';

  useEffect(() => {
    setLoadState(sources.glbUrl ? 'loading' : 'idle');
    setArStatusError(null);
  }, [sources.glbUrl, retryKey]);

  useEffect(() => {
    if (loadState === 'error' || !sources.glbUrl) {
      return;
    }

    const element = viewerRef.current;
    if (!element) {
      return;
    }

    const handleLoad = () => setLoadState('ready');
    if (element.loaded) handleLoad();
    const handleError = () => setLoadState('error');
    const handleArStatus = (event: Event) => {
      const detail = (event as CustomEvent<{ status?: string }>).detail;
      if (detail?.status === 'failed') {
        setArStatusError(
          androidArUrl
            ? 'Browser AR could not start. Open Android AR and allow camera access if prompted.'
            : 'Camera placement could not start. Check camera permission and device AR support.',
        );
      } else if (
        detail?.status === 'session-started' ||
        detail?.status === 'object-placed'
      ) {
        setArStatusError(null);
      }
    };

    element.addEventListener('load', handleLoad);
    element.addEventListener('error', handleError);
    element.addEventListener('ar-status', handleArStatus);

    return () => {
      element.removeEventListener('load', handleLoad);
      element.removeEventListener('error', handleError);
      element.removeEventListener('ar-status', handleArStatus);
    };
  }, [sources.glbUrl, retryKey, loadState, androidArUrl]);

  useEffect(() => {
    setLoadNotice(undefined);
    if (loadState !== 'loading') return;
    const offline = () => setLoadNotice('Network disconnected. Reconnect to load the model.');
    const online = () => setLoadNotice('Connection restored. Loading the model…');
    if (!navigator.onLine) offline();
    const timer = window.setTimeout(() => {
      if (navigator.onLine) setLoadNotice('Loading is taking longer than usual. Your connection may be slow.');
    }, 6000);
    window.addEventListener('offline', offline);
    window.addEventListener('online', online);
    return () => {
      clearTimeout(timer);
      window.removeEventListener('offline', offline);
      window.removeEventListener('online', online);
    };
  }, [loadState, sources.glbUrl, retryKey]);

  const handleResetCamera = () => {
    const el = viewerRef.current;
    if (!el) return;
    el.cameraOrbit = '0deg 75deg 105%';
    el.setAttribute('camera-orbit', '0deg 75deg 105%');
    el.resetTurntableRotation?.();
    el.jumpCameraToGoal?.();
  };

  if (!sources.glbUrl) {
    return (
      <div
        className={`relative flex h-full w-full flex-col items-center justify-center border border-stone-200 bg-[#F3F0EB] p-8 text-center ${className}`.trim()}
      >
        {sources.posterUrl ? (
          <img
            src={sources.posterUrl}
            alt={sources.alt}
            className="mb-5 max-h-52 w-auto object-contain opacity-85"
          />
        ) : null}
        <p className="text-xs font-medium uppercase tracking-[0.16em] text-stone-500">
          3D Export Pending
        </p>
        <p className="mt-2 max-w-sm text-sm text-stone-600">
          This piece does not yet have an approved, scale-verified 3D model for
          interactive preview. Review the studio photography and measurements.
        </p>
      </div>
    );
  }

  return (
    <div
      className={`relative h-full w-full overflow-hidden border border-stone-200 ${
        lighting === 'warm' ? 'bg-[#EFE8DC]' : 'bg-[#F3F0EB]'
      } ${className}`.trim()}
    >
      {loadState === 'loading' ? <ViewerLoading label={loadNotice} showScaleHint={Boolean(dimensions)} /> : null}
      {enableAr && loadState === 'loading' && <p role="status" className="sr-only">Preparing camera placement</p>}

      {loadState === 'error' ? (
        <ViewerError
          message="The 3D geometry could not be loaded. Check your connection or try reloading."
          onRetry={() => {
            setArStatusError(null);
            setRetryKey((prev) => prev + 1);
          }}
        />
      ) : (
        <model-viewer
          key={`${sources.glbUrl}-${retryKey}`}
          ref={viewerRef}
          src={sources.glbUrl}
          ios-src={sources.usdzUrl}
          poster={sources.posterUrl}
          alt={sources.alt}
          ar={enableAr || undefined}
          ar-modes={arMode}
          ar-scale={sources.arScale ?? 'fixed'}
          camera-controls
          auto-rotate={(!lightweight && !reducedMotion) || undefined}
          shadow-intensity={lightweight ? '0' : lighting === 'warm' ? '1.05' : '0.75'}
          exposure={lighting === 'warm' ? '1.18' : '1.0'}
          touch-action="pan-y"
          loading="eager"
          style={
            lighting === 'warm'
              ? { backgroundColor: '#efe8dc' }
              : { backgroundColor: '#f3f0eb' }
          }
        >
          <div className="pointer-events-none absolute top-3 left-3 right-3 z-10 flex flex-wrap items-center justify-between gap-2">
            <div className="pointer-events-auto flex flex-wrap items-center gap-1.5">
              {dimensions ? (
                <button
                  type="button"
                  aria-pressed={showDimensions}
                  onClick={() => setShowDimensions((prev) => !prev)}
                  className={`border px-2.5 py-1 text-[11px] font-medium uppercase tracking-[0.12em] transition-colors cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-stone-900 ${
                    showDimensions
                      ? 'border-stone-900 bg-stone-900 text-stone-50'
                      : 'border-stone-300 bg-white/90 text-stone-700 hover:border-stone-900'
                  }`}
                >
                  {showDimensions ? 'Hide Dimensions' : 'Dimensions'}
                </button>
              ) : null}

              <button
                type="button"
                aria-pressed={lighting === 'warm'}
                onClick={() =>
                  setLighting((prev) =>
                    prev === 'daylight' ? 'warm' : 'daylight',
                  )
                }
                className="border border-stone-300 bg-white/90 px-2.5 py-1 text-[11px] font-medium uppercase tracking-[0.12em] text-stone-700 transition-colors hover:border-stone-900 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-stone-900"
              >
                {lighting === 'daylight' ? 'Daylight' : 'Warm Studio'}
              </button>

              <button
                type="button"
                onClick={handleResetCamera}
                className="border border-stone-300 bg-white/90 px-2.5 py-1 text-[11px] font-medium uppercase tracking-[0.12em] text-stone-700 transition-colors hover:border-stone-900 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-stone-900"
              >
                Reset View
              </button>
            </div>
          </div>

          {showDimensions && dimensions ? (
            <div className="pointer-events-none absolute bottom-4 left-4 z-10 border border-stone-900/15 bg-white/95 px-3.5 py-2 text-xs tabular-nums text-stone-900 shadow-xs">
              <span className="mr-2 text-[10px] font-medium uppercase tracking-[0.14em] text-stone-500">
                Catalogue Spec
              </span>
              W {dimensions.width} × D {dimensions.depth} × H {dimensions.height}{' '}
              {dimensions.unit}
            </div>
          ) : null}

          {arStatusError ? (
            <div
              role="alert"
              className="absolute right-4 bottom-16 left-4 z-20 flex items-center justify-between gap-3 border border-amber-300 bg-amber-50/95 px-3.5 py-2.5 text-xs text-amber-950"
            >
              <div>
                <span>{arStatusError}</span>
                {androidArUrl && (
                  <a className="mt-2 block font-medium underline" href={androidArUrl}>Open Android AR</a>
                )}
              </div>
              <button
                type="button"
                onClick={() => setArStatusError(null)}
                className="shrink-0 font-medium underline cursor-pointer"
              >
                Dismiss
              </button>
            </div>
          ) : null}

          {enableAr ? (
            <button
              slot="ar-button"
              disabled={loadState !== 'ready'}
              type="button"
              className="absolute right-4 bottom-4 inline-flex h-10 items-center gap-2 border border-stone-900 bg-stone-900 px-4 text-xs font-medium uppercase tracking-[0.14em] text-stone-50 transition-colors hover:bg-stone-800 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-stone-900"
            >
              {loadState === 'ready' ? roomAction : 'Preparing camera placement…'}
            </button>
          ) : null}
        </model-viewer>
      )}
    </div>
  );
}
