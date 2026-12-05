'use client';

import type { ProductDimensions } from '@furniture/types';
import dynamic from 'next/dynamic';
import { useRef, useState } from 'react';
import { LoadingSpinner } from '@furniture/ui';

const DemoViewer = dynamic(
  () => import('./CompressedDemoViewer').then(module => module.CompressedDemoViewer),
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
  readonly url: string;
  readonly usdzUrl?: string;
  readonly dimensions?: ProductDimensions;
}

export function DemoModelGallery({ models }: { readonly models: readonly DemoModel[] }) {
  const [selected, setSelected] = useState<DemoModel | null>(null);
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
          <DemoViewer key={selected.id} {...selected} />
        ) : (
          <div className="grid aspect-[4/3] min-h-64 place-items-center border border-stone-300 bg-[#F3F0EB] p-6 text-center text-sm text-stone-600">
            Select a demo to load its 3D model.
          </div>
        )}
      </section>
    </div>
  );
}
