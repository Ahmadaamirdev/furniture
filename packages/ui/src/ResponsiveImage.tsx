'use client';

import { useState } from 'react';
import type { ProductImage } from '@furniture/types';

export interface ResponsiveImageProps {
  readonly image?: ProductImage;
  readonly resolvedUrl?: string;
  readonly srcSet?: string;
  readonly sizes?: string;
  readonly altFallback?: string;
  readonly aspectClassName?: string;
  readonly className?: string;
  readonly priority?: boolean;
}

export function ResponsiveImage({
  image,
  resolvedUrl,
  srcSet,
  sizes,
  altFallback = 'Furniture piece',
  aspectClassName = 'aspect-[4/3]',
  className = '',
  priority = false,
}: ResponsiveImageProps) {
  const [errorSrc, setErrorSrc] = useState<string | null>(null);
  const src = resolvedUrl ?? image?.url ?? '';
  const hasError = Boolean(src) && errorSrc === src;
  const alt = image?.alt ?? altFallback;

  return (
    <div
      className={`relative overflow-hidden bg-stone-100 ${aspectClassName} ${className}`.trim()}
    >
      {src && !hasError ? (
        <img
          src={src}
          srcSet={srcSet}
          sizes={sizes}
          alt={alt}
          width={image?.width}
          height={image?.height}
          loading={priority ? 'eager' : 'lazy'}
          decoding="async"
          onError={() => setErrorSrc(src)}
          className="h-full w-full object-cover transition-transform duration-500 ease-out"
        />
      ) : (
        <div className="flex h-full w-full flex-col items-center justify-center gap-1.5 px-4 text-center text-xs tracking-wide text-stone-400">
          <span className="uppercase tracking-[0.14em]">{altFallback}</span>
          <span>Image preview unavailable</span>
        </div>
      )}
    </div>
  );
}
