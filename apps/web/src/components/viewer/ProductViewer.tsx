import '@google/model-viewer';
import { useEffect, useRef, useState } from 'react';
import type { ProductViewerSources, ViewerLoadState } from '@furniture/types';
import { ViewerError } from './ViewerError';
import { ViewerLoading } from './ViewerLoading';
import type { ModelViewerElement } from './model-viewer';

export interface ProductViewerProps {
  readonly sources: ProductViewerSources;
  readonly enableAr?: boolean;
  readonly className?: string;
}

/**
 * Isolated 3D & AR viewer wrapper around Google `<model-viewer>`.
 * Only this module imports `@google/model-viewer`; the rest of the application
 * communicates solely via the technology-agnostic `ProductViewerSources` contract.
 */
export function ProductViewer({
  sources,
  enableAr = true,
  className = '',
}: ProductViewerProps) {
  const viewerRef = useRef<ModelViewerElement | null>(null);
  const [loadState, setLoadState] = useState<ViewerLoadState>(
    sources.glbUrl ? 'loading' : 'idle',
  );
  const [retryKey, setRetryKey] = useState(0);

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
          shadow-intensity="0.8"
          exposure="1"
          touch-action="pan-y"
          loading="eager"
        >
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
