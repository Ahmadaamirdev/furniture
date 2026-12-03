import type { ProductVariant } from '@furniture/types';

export interface VariantSelectorProps {
  readonly variants: readonly ProductVariant[];
  readonly selectedVariantId: string;
  readonly onSelectVariant: (variant: ProductVariant) => void;
}

export function VariantSelector({
  variants,
  selectedVariantId,
  onSelectVariant,
}: VariantSelectorProps) {
  if (variants.length === 0) {
    return null;
  }

  const activeVariant =
    variants.find((v) => v.id === selectedVariantId) ?? variants[0];

  return (
    <div className="space-y-3">
      <div className="flex items-baseline justify-between gap-2">
        <span className="text-xs font-medium uppercase tracking-[0.14em] text-stone-500">
          Finish
        </span>
        {activeVariant ? (
          <span className="text-sm text-stone-800">{activeVariant.name}</span>
        ) : null}
      </div>

      <div className="flex flex-wrap gap-3">
        {variants.map((variant) => {
          const isSelected = variant.id === activeVariant?.id;
          return (
            <button
              key={variant.id}
              type="button"
              onClick={() => onSelectVariant(variant)}
              aria-pressed={isSelected}
              title={`${variant.name} (${variant.material})`}
              className={`flex items-center gap-2.5 border px-3 py-2 text-left text-xs transition-colors cursor-pointer ${
                isSelected
                  ? 'border-stone-900 bg-white text-stone-900'
                  : 'border-stone-200 bg-transparent text-stone-600 hover:border-stone-400'
              }`}
            >
              <span
                aria-hidden="true"
                className="h-4 w-4 shrink-0 border border-stone-300"
                style={{ backgroundColor: variant.colorHex }}
              />
              <span>{variant.name}</span>
            </button>
          );
        })}
      </div>
    </div>
  );
}
