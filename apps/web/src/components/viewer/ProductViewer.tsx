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
  readonly className?: string;
}

type LightingPreset = 'daylight' | 'warm';

/**
 * Isolated 3D & AR viewer wrapper around Google `<model-viewer>`.
 * Only this module imports `@google/model-viewer`; the rest of the application
 * communicates solely via the technology-agnostic `ProductViewerSources` contract.
 */
export function ProductViewer({
  sources,
  dimensions,
  enableAr = true,
  className = '',
}: ProductViewerProps) {
  const viewerRef = useRef<ModelViewerElement | null>(null);
  const [loadState, setLoadState] = useState<ViewerLoadState>(
    sources.glbUrl ? 'loading' : 'idle',
  );
  const [retryKey, setRetryKey] = useState(0);
  const [showDimensions, setShowDimensions] = useState(false);
  const [lighting, setLighting] = useState<LightingPreset>('daylight');

  useEffect(() => {
    setLoadState(sources.glbUrl ? 'loading' : 'idle');
  }, [sources.glbUrl, retryKey]);

  useEffect(() => {
    const element = viewerRef.current;
    if (!element || !sources.glbUrl) {
      return;
    }

    const handleLoad = () => setLoadState('ready');
    const handleError = () => setLoadState('error');

    element.addEventListener('load', handleLoad);
    element.addEventListener('error', handleError);

    return () => {
      element.removeEventListener('load', handleLoad);
      element.removeEventListener('error', handleError);
    };
  }, [sources.glbUrl, retryKey]);

  const handleResetCamera = () => {
    const el = viewerRef.current;
    if (!el) return;
    el['camera-orbit'] = '0deg 75deg 105%';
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
          This piece is currently undergoing Blender dimension verification and
          GLB/USDZ optimization before AR release.
        </p>
      </div>
    );
  }

  return (
    <div
      className={`relative h-full w-full overflow-hidden border border-stone-200 bg-[#F3F0EB] ${className}`.trim()}
    >
      {loadState === 'loading' ? <ViewerLoading /> : null}

      {loadState === 'error' ? (
        <ViewerError
          message="The 3D geometry could not be loaded. Check your connection or try reloading."
          onRetry={() => setRetryKey((prev) => prev + 1)}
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
          ar-modes="webxr scene-viewer quick-look"
          ar-scale={sources.arScale ?? 'fixed'}
          camera-controls
          auto-rotate
          shadow-intensity={lighting === 'warm' ? '1.0' : '0.75'}
          exposure={lighting === 'warm' ? '1.2' : '1.0'}
          touch-action="pan-y"
          loading="eager"
        >
          <div className="pointer-events-none absolute top-3 left-3 right-3 z-10 flex flex-wrap items-center justify-between gap-2">
            <div className="pointer-events-auto flex flex-wrap items-center gap-1.5">
              {dimensions ? (
                <button
                  type="button"
                  onClick={() => setShowDimensions((prev) => !prev)}
                  className={`border px-2.5 py-1 text-[11px] font-medium uppercase tracking-[0.12em] transition-colors cursor-pointer ${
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
                onClick={() =>
                  setLighting((prev) =>
                    prev === 'daylight' ? 'warm' : 'daylight',
                  )
                }
                className="border border-stone-300 bg-white/90 px-2.5 py-1 text-[11px] font-medium uppercase tracking-[0.12em] text-stone-700 transition-colors hover:border-stone-900 cursor-pointer"
              >
                {lighting === 'daylight' ? 'Daylight' : 'Warm Studio'}
              </button>

              <button
                type="button"
                onClick={handleResetCamera}
                className="border border-stone-300 bg-white/90 px-2.5 py-1 text-[11px] font-medium uppercase tracking-[0.12em] text-stone-700 transition-colors hover:border-stone-900 cursor-pointer"
              >
                Reset View
              </button>
            </div>
          </div>

          {showDimensions && dimensions ? (
            <div className="pointer-events-none absolute bottom-4 left-4 z-10 border border-stone-900/15 bg-white/95 px-3.5 py-2 text-xs tabular-nums text-stone-900 shadow-xs">
              <span className="mr-2 text-[10px] font-medium uppercase tracking-[0.14em] text-stone-400">
                1:1 Scale
              </span>
              W {dimensions.width} × D {dimensions.depth} × H {dimensions.height}{' '}
              {dimensions.unit}
            </div>
          ) : null}

          {enableAr ? (
            <button
              slot="ar-button"
              type="button"
              className="absolute right-4 bottom-4 inline-flex h-10 items-center gap-2 border border-stone-900 bg-stone-900 px-4 text-xs font-medium uppercase tracking-[0.14em] text-stone-50 transition-colors hover:bg-stone-800 cursor-pointer"
            >
              View in Your Room
            </button>
          ) : null}
        </model-viewer>
      )}
    </div>
  );
}
