import type { CurrencyCode } from '@furniture/types';
import { formatPrice } from './formatters';

export interface PriceDisplayProps {
  readonly priceCents: number;
  readonly currency: CurrencyCode;
  readonly className?: string;
}

export function PriceDisplay({
  priceCents,
  currency,
  className = '',
}: PriceDisplayProps) {
  return (
    <span className={`tabular-nums text-stone-900 ${className}`.trim()}>
      {formatPrice(priceCents, currency)}
    </span>
  );
}
