import '@google/model-viewer';
import { useEffect, useRef, useState } from 'react';
import { Button, LoadingSpinner } from '@furniture/ui';
import { fetchStudioProtectedAssetBlobUrl } from '../lib/apiClient';

export interface StudioViewerProps {
  readonly glbUrl?: string;
  readonly adminToken?: string;
  readonly alt: string;
}

/**
 * Isolated 3D verification preview inside `apps/admin`.
 * Supports both public CDN GLBs and authenticated staged GLBs via blob URLs.
 */
export function StudioViewer({ glbUrl, adminToken, alt }: StudioViewerProps) {
  const viewerRef = useRef<HTMLElement | null>(null);
  const [resolvedSrc, setResolvedSrc] = useState<string | undefined>(undefined);
  const [status, setStatus] = useState<'idle' | 'loading' | 'ready' | 'error'>(
    glbUrl ? 'loading' : 'idle',
  );
  const [retryKey, setRetryKey] = useState(0);

  useEffect(() => {
    if (!glbUrl) {
      setResolvedSrc(undefined);
      setStatus('idle');
      return;
    }

    let cancelled = false;
    let objectUrlToRevoke: string | null = null;
    setStatus('loading');

    const isProtectedAdminRoute = glbUrl.includes('/api/v1/admin/');
    if (isProtectedAdminRoute) {
      fetchStudioProtectedAssetBlobUrl(glbUrl, adminToken)
        .then((blobUrl) => {
          if (cancelled) {
            URL.revokeObjectURL(blobUrl);
            return;
          }
          objectUrlToRevoke = blobUrl;
          setResolvedSrc(blobUrl);
        })
        .catch(() => {
          if (!cancelled) {
            setResolvedSrc(undefined);
            setStatus('error');
          }
        });
    } else {
      setResolvedSrc(glbUrl);
    }

    return () => {
      cancelled = true;
      if (objectUrlToRevoke) {
        URL.revokeObjectURL(objectUrlToRevoke);
      }
    };
  }, [glbUrl, adminToken, retryKey]);

  useEffect(() => {
    if (status === 'error' || !resolvedSrc) return;
    const el = viewerRef.current;
    if (!el) return;

    const onLoad = () => setStatus('ready');
    const onError = () => setStatus('error');

    el.addEventListener('load', onLoad);
    el.addEventListener('error', onError);
    return () => {
      el.removeEventListener('load', onLoad);
      el.removeEventListener('error', onError);
    };
  }, [resolvedSrc, retryKey, status]);

  if (!glbUrl) {
    return (
      <div className="flex aspect-[4/3] w-full flex-col items-center justify-center border border-dashed border-stone-300 bg-[#F3F0EB] p-6 text-center">
        <p className="text-xs font-medium uppercase tracking-[0.15em] text-stone-500">
          No GLB Asset Yet
        </p>
        <p className="mt-1.5 text-sm text-stone-600">
          Upload a `.glb` export to inspect geometry before AR approval.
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
        <div className="flex h-full flex-col items-center justify-center gap-3 p-6 text-center text-sm text-stone-700">
          <p>Failed to render GLB preview.</p>
          <Button
            variant="outline"
            size="sm"
            onClick={() => setRetryKey((prev) => prev + 1)}
          >
            Retry Preview
          </Button>
        </div>
      ) : resolvedSrc ? (
        <model-viewer
          key={`${resolvedSrc}-${retryKey}`}
          ref={viewerRef}
          src={resolvedSrc}
          alt={alt}
          camera-controls
          auto-rotate
          shadow-intensity="0.8"
          touch-action="pan-y"
        />
      ) : null}
    </div>
  );
}
