import type { StorefrontProduct } from '@furniture/types';
import { PriceDisplay, ResponsiveImage } from '@furniture/ui';
import {
  hasInteractive3dModel,
  resolveImageUrl,
  selectPrimaryImage,
} from '../../lib/assets/assetSelector';

export interface ProductCardProps {
  readonly product: StorefrontProduct;
  readonly categoryName?: string;
  readonly onSelect: (slug: string) => void;
}

export function ProductCard({
  product,
  categoryName,
  onSelect,
}: ProductCardProps) {
  const primaryImage = selectPrimaryImage(product);
  const resolvedUrl = primaryImage ? resolveImageUrl(primaryImage) : undefined;
  const has3d = hasInteractive3dModel(product);
  const { width, depth, height, unit } = product.dimensions;

  return (
    <article className="group flex flex-col">
      <button
        type="button"
        onClick={() => onSelect(product.slug)}
        className="block w-full text-left cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-stone-900"
      >
        <div className="relative overflow-hidden border border-stone-200 bg-[#F3F0EB]">
          <ResponsiveImage
            image={primaryImage}
            resolvedUrl={resolvedUrl}
            altFallback={product.name}
            aspectClassName="aspect-[4/3]"
            className="group-hover:[&_img]:scale-[1.02]"
          />
          {has3d ? (
            <span className="absolute top-3 left-3 border border-stone-900/15 bg-white/90 px-2.5 py-1 text-[10px] font-medium uppercase tracking-[0.14em] text-stone-800">
              3D / AR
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
      </button>
    </article>
  );
}
