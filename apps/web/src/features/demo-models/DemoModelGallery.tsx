'use client';

import { AndroidRoomButton } from './AndroidRoomButton';
import { AppleRoomLink } from './AppleRoomLink';
import dynamic from 'next/dynamic';
import { useEffect, useRef, useState } from 'react';
import { useArCapabilities } from '../ar/useArCapabilities';
import { publicConfig } from '../../lib/config';
import { LoadingSpinner } from '@furniture/ui';

const DemoViewer = dynamic(
  () => import('./DemoModelViewer').then(module => module.DemoModelViewer),
  {
    ssr: false,
    loading: () => (
      <div className="grid aspect-[4/3] min-h-64 place-items-center border border-stone-300 bg-[#F3F0EB]">
        <LoadingSpinner label="Loading 3D viewer..." />
      </div>
    ),
  },
);

export interface DemoModel {
  readonly id: string;
  readonly title: string;
  readonly dimensionsCm?: { width: number; depth: number; height: number };
  readonly url: string;
  readonly usdzUrl: string;
  readonly posterUrl: string;
}

function sceneViewerUrl(model: DemoModel, allowResize: boolean) {
  const file = encodeURIComponent(new URL(model.url, window.location.origin).href);
  const fallbackUrl = new URL(window.location.href);
  fallbackUrl.hash = 'preview-' + model.id;
  const fallback = encodeURIComponent(fallbackUrl.href);
  return `intent://arvr.google.com/scene-viewer/1.0?file=${file}&mode=ar_only&resizable=${allowResize}#Intent;scheme=https;package=com.google.ar.core;S.browser_fallback_url=${fallback};end;`;
}

export function DemoModelGallery({ models }: { readonly models: readonly DemoModel[] }) {
  const [selected, setSelected] = useState<DemoModel | null>(null);
  const [nativeUnavailable, setNativeUnavailable] = useState(false);
  const [allowResize, setAllowResize] = useState(false);
  const [interactive, setInteractive] = useState(false);
  const { supportsArQuickLook } = useArCapabilities();
  const isAndroid = typeof navigator !== 'undefined' && /Android/i.test(navigator.userAgent);
  useEffect(() => {
    function restoreFallback() {
      const model = models.find(item => window.location.hash === '#preview-' + item.id);
      if (model) {
        setSelected(model);
        setInteractive(false);
        setNativeUnavailable(true);
        window.history.replaceState(window.history.state, '', window.location.pathname + window.location.search);
      }
    }
    restoreFallback();
    window.addEventListener('hashchange', restoreFallback);
    return () => window.removeEventListener('hashchange', restoreFallback);
  }, [models]);
  const previewRef = useRef<HTMLElement>(null);

  return (
    <div className="grid gap-6 md:grid-cols-[minmax(0,1fr)_2fr]">
      <ul aria-label="Demo models" className="space-y-2">
        {models.map(model => (
          <li key={model.id}>
            <button
              type="button"
              aria-pressed={selected?.id === model.id}
              aria-controls="demo-preview"
              onClick={() => {
                setNativeUnavailable(false);
                setAllowResize(false);
                setInteractive(false);
                setSelected(model);
                if (window.matchMedia('(max-width: 767px)').matches) {
                  previewRef.current?.scrollIntoView({ block: 'start' });
                }
              }}
              className="block w-full border border-stone-300 bg-white px-4 py-3 text-left text-sm hover:border-stone-700 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-stone-900 aria-pressed:border-stone-900 aria-pressed:bg-stone-900 aria-pressed:text-white"
            >
              {model.title}
            </button>
          </li>
        ))}
      </ul>

      <section
        ref={previewRef}
        id="demo-preview"
        aria-label={selected ? `${selected.title} preview` : '3D demo preview'}
        className="scroll-mt-20"
      >
        {selected ? (
          <div className="space-y-3">
            {selected.dimensionsCm && (
              <p className="text-sm text-stone-700">
                Actual size: {selected.dimensionsCm.width} cm wide × {selected.dimensionsCm.depth} cm deep × {selected.dimensionsCm.height} cm high
              </p>
            )}
            <div className="flex flex-wrap gap-2">
              {publicConfig.enableAr && supportsArQuickLook && (
                <AppleRoomLink key={selected.id} model={selected} allowResize={allowResize} />
              )}
              {publicConfig.enableAr && isAndroid && (
                <AndroidRoomButton key={selected.id} url={selected.url} allowResize={allowResize} onNativeUnavailable={() => setNativeUnavailable(true)} nativeUrl={sceneViewerUrl(selected, allowResize)} />
              )}
              <button type="button" className="min-h-11 border border-stone-400 px-4 text-sm"
                onClick={() => setInteractive(!interactive)}>
                {interactive ? 'Show photo' : 'Explore in 3D'}
              </button>
            </div>
            {publicConfig.enableAr && (supportsArQuickLook || isAndroid) && (
              <div className="space-y-1 text-sm text-stone-700">
                <label className="inline-flex min-h-11 items-center gap-2">
                  <input type="checkbox" checked={allowResize} onChange={event => setAllowResize(event.target.checked)} />
                  Allow pinch to resize in AR
                </label>
                <p>Drag with one finger to move along the floor. Twist with two fingers to rotate. {allowResize ? 'Pinch with two fingers to resize.' : 'Actual size is locked for checking fit.'}</p>
              </div>
            )}
            {nativeUnavailable && (
              <aside className="fixed right-3 top-4 z-50 w-80 max-w-[calc(100vw-1.5rem)] rounded-lg bg-stone-900 p-4 text-sm text-white shadow-lg">
                <p role="status">AR did not open. Check that your browser and Google Play Services for AR support room view, or explore the model in 3D.</p>
                <div className="mt-2 flex gap-4">
                  <button type="button" className="min-h-11 underline" onClick={() => {
                    setInteractive(true);
                    setNativeUnavailable(false);
                  }}>Explore in 3D</button>
                  <button type="button" className="min-h-11" onClick={() => setNativeUnavailable(false)}>Dismiss</button>
                </div>
              </aside>
            )}
            {interactive ? <DemoViewer key={selected.id} model={selected} /> : (
              <img src={selected.posterUrl} alt={selected.title} width="480" height="360"
                className="aspect-[4/3] w-full border border-stone-300 bg-[#F3F0EB] object-contain" />
            )}
          </div>
        ) : (
          <div className="grid aspect-[4/3] min-h-64 place-items-center border border-stone-300 bg-[#F3F0EB] p-6 text-center text-sm text-stone-600">
            Select a demo to load its 3D model.
          </div>
        )}
      </section>
    </div>
  );
}
