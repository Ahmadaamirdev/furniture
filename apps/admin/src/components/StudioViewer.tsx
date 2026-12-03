import '@google/model-viewer';
import { useEffect, useRef, useState } from 'react';
import { LoadingSpinner } from '@furniture/ui';

export interface StudioViewerProps {
  readonly glbUrl?: string;
  readonly alt: string;
}

/**
 * Isolated 3D verification preview inside `apps/admin`.
 * Lets studio engineers orbit newly uploaded GLB exports before publishing.
 */
export function StudioViewer({ glbUrl, alt }: StudioViewerProps) {
  const viewerRef = useRef<HTMLElement | null>(null);
  const [status, setStatus] = useState<'idle' | 'loading' | 'ready' | 'error'>(
    glbUrl ? 'loading' : 'idle',
  );

  useEffect(() => {
    setStatus(glbUrl ? 'loading' : 'idle');
  }, [glbUrl]);

  useEffect(() => {
    const el = viewerRef.current;
    if (!el || !glbUrl) return;

    const onLoad = () => setStatus('ready');
    const onError = () => setStatus('error');

    el.addEventListener('load', onLoad);
    el.addEventListener('error', onError);
    return () => {
      el.removeEventListener('load', onLoad);
      el.removeEventListener('error', onError);
    };
  }, [glbUrl]);

  if (!glbUrl) {
    return (
      <div className="flex aspect-[4/3] w-full flex-col items-center justify-center border border-dashed border-stone-300 bg-[#F3F0EB] p-6 text-center">
        <p className="text-xs font-medium uppercase tracking-[0.15em] text-stone-500">
          No Public GLB Asset
        </p>
        <p className="mt-1.5 text-sm text-stone-600">
          Upload an optimized `.glb` export to verify geometry in the studio
          viewer.
        </p>
      </div>
    );
  }

  return (
    <div className="relative aspect-[4/3] w-full overflow-hidden border border-stone-200 bg-[#F3F0EB]">
      {status === 'loading' ? (
        <div className="absolute inset-0 z-10 flex items-center justify-center bg-[#F3F0EB]/85">
          <LoadingSpinner label="Loading 3D preview..." />
        </div>
      ) : null}

      {status === 'error' ? (
        <div className="flex h-full items-center justify-center p-6 text-center text-sm text-stone-700">
          Failed to render GLB from {glbUrl}.
        </div>
      ) : (
        <model-viewer
          key={glbUrl}
          ref={viewerRef}
          src={glbUrl}
          alt={alt}
          camera-controls
          auto-rotate
          shadow-intensity="0.8"
          touch-action="pan-y"
        />
      )}
    </div>
  );
}
