import type { ProductDimensions } from '@furniture/types';

export interface DimensionSpecListProps {
  readonly dimensions: ProductDimensions;
  readonly className?: string;
}

export function DimensionSpecList({
  dimensions,
  className = '',
}: DimensionSpecListProps) {
  const rows: Array<{ label: string; value: string }> = [
    { label: 'Width', value: `${dimensions.width} ${dimensions.unit}` },
    { label: 'Depth', value: `${dimensions.depth} ${dimensions.unit}` },
    { label: 'Height', value: `${dimensions.height} ${dimensions.unit}` },
  ];

  if (dimensions.seatHeight !== undefined) {
    rows.push({
      label: 'Seat Height',
      value: `${dimensions.seatHeight} ${dimensions.unit}`,
    });
  }

  if (dimensions.weight !== undefined) {
    rows.push({
      label: 'Weight',
      value: `${dimensions.weight} ${dimensions.weightUnit ?? 'kg'}`,
    });
  }

  return (
    <dl
      className={`divide-y divide-stone-200 border-y border-stone-200 text-sm ${className}`.trim()}
    >
      {rows.map((row) => (
        <div
          key={row.label}
          className="flex items-center justify-between py-2.5"
        >
          <dt className="text-stone-500">{row.label}</dt>
          <dd className="font-medium tabular-nums text-stone-900">
            {row.value}
          </dd>
        </div>
      ))}
    </dl>
  );
}
