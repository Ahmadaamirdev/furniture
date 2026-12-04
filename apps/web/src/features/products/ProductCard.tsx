import Link from 'next/link';
import type { CatalogueCard } from '@furniture/types';
import { PriceDisplay, ResponsiveImage } from '@furniture/ui';
import { buildProductUrl } from '../../lib/routes';
import {
  resolveImageUrl,
} from '../../lib/assets/assetSelector';
import { assetStorage } from '../../lib/assets/storageAdapter';

export interface ProductCardProps {
  readonly product: CatalogueCard;
  readonly categoryName?: string;
  readonly catalogueUrl: string;
}

export function ProductCard({
  product,
  categoryName,
  catalogueUrl,
}: ProductCardProps) {
  const primaryImage = product.thumbnail;
  const resolvedUrl = primaryImage
    ? resolveImageUrl(primaryImage, assetStorage, { width: 640, quality: 82 })
    : undefined;
  const srcSet =
    primaryImage &&
    assetStorage.provider === 'cloudinary' &&
    primaryImage.storageKey.startsWith('images/')
      ? `${resolveImageUrl(primaryImage, assetStorage, { width: 480, quality: 80 })} 480w, ${resolveImageUrl(primaryImage, assetStorage, { width: 800, quality: 82 })} 800w`
      : undefined;
  const has3d = product.hasModel;
  const { width, depth, height, unit } = product.dimensions;
  const href = buildProductUrl(product.slug, undefined, catalogueUrl);

  return (
    <article className="group flex flex-col">
      <Link href={href} prefetch={false}
        className="block w-full text-left focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-stone-900"
      >
        <div className="relative overflow-hidden border border-stone-200 bg-[#F3F0EB]">
          <ResponsiveImage
            image={primaryImage}
            resolvedUrl={resolvedUrl}
            srcSet={srcSet}
            sizes="(min-width: 1024px) 33vw, (min-width: 768px) 50vw, 100vw"
            altFallback={product.name}
            aspectClassName="aspect-[4/3]"
            className="group-hover:[&_img]:scale-[1.02]"
          />
          {has3d ? (
            <span className="absolute top-3 left-3 border border-stone-900/15 bg-white/90 px-2.5 py-1 text-[10px] font-medium uppercase tracking-[0.14em] text-stone-800">
              3D Preview
            </span>
          ) : null}
        </div>

        <div className="mt-4 flex items-start justify-between gap-4">
          <div className="min-w-0">
            {categoryName ? (
              <p className="text-[11px] uppercase tracking-[0.15em] text-stone-400">
                {categoryName}
              </p>
            ) : null}
            <h3 className="mt-1 font-serif text-xl font-normal text-stone-900 group-hover:underline group-hover:underline-offset-4">
              {product.name}
            </h3>
            <p className="mt-0.5 truncate text-sm text-stone-600">
              {product.subtitle}
            </p>
          </div>
          <PriceDisplay
            priceCents={product.priceCents}
            currency={product.currency}
            className="shrink-0 pt-1 text-sm font-medium"
          />
        </div>

        <p className="mt-2.5 text-xs tabular-nums text-stone-400">
          W {width} × D {depth} × H {height} {unit}
        </p>
      </Link>
    </article>
  );
}
