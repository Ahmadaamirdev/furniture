import type { Category, StudioProductRow, ProductStatus } from '@furniture/types';
import { Badge, Button, PriceDisplay, Surface } from '@furniture/ui';

export interface ProductListTableProps {
  readonly products: readonly StudioProductRow[];
  readonly categories: readonly Category[];
  readonly selectedProductId?: string;
  readonly busyProductIds?: ReadonlySet<string>;
  readonly rowErrors?: Readonly<Record<string, string>>;
  readonly onSelectProduct: (product: StudioProductRow) => void;
  readonly onStatusChange: (productId: string, status: ProductStatus) => void;
}

function hasApprovedFormat(
  product: StudioProductRow,
  format: 'glb' | 'usdz',
): boolean {
  return product.assets.some(
    (asset) =>
      asset.format === format &&
      asset.status === 'ready' &&
      asset.stage === 'ar_ready' &&
      asset.isPublic,
  );
}

function hasStagedFormat(
  product: StudioProductRow,
  format: 'glb' | 'usdz' | 'blender_source',
): boolean {
  return product.assets.some(
    (asset) => asset.format === format && asset.status === 'ready',
  );
}

export function ProductListTable({
  products,
  categories,
  selectedProductId,
  busyProductIds,
  rowErrors,
  onSelectProduct,
  onStatusChange,
}: ProductListTableProps) {
  const categoryMap = new Map(categories.map((c) => [c.id, c.name]));

  return (
    <Surface className="overflow-x-auto">
      <table className="w-full border-collapse text-left text-sm">
        <thead>
          <tr className="border-b border-stone-200 bg-stone-50 text-[11px] font-medium uppercase tracking-[0.14em] text-stone-500">
            <th className="px-4 py-3">Piece</th>
            <th className="px-4 py-3">Category</th>
            <th className="px-4 py-3">Dimensions</th>
            <th className="px-4 py-3">3D Pipeline</th>
            <th className="px-4 py-3">Photos</th>
            <th className="px-4 py-3">Price</th>
            <th className="px-4 py-3">Status</th>
            <th className="px-4 py-3 text-right">Actions</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-stone-200">
          {products.map((product) => {
            const isSelected = product.id === selectedProductId;
            const isBusy = Boolean(busyProductIds?.has(product.id));
            const rowError = rowErrors?.[product.id];
            const glbApproved = hasApprovedFormat(product, 'glb');
            const glbStaged = hasStagedFormat(product, 'glb');
            const usdzApproved = hasApprovedFormat(product, 'usdz');
            const usdzStaged = hasStagedFormat(product, 'usdz');
            const blendOk = hasStagedFormat(product, 'blender_source');

            return (
              <tr
                key={product.id}
                className={isSelected ? 'bg-stone-100/70' : 'hover:bg-stone-50'}
              >
                <td className="px-4 py-3.5">
                  <button
                    type="button"
                    onClick={() => onSelectProduct(product)}
                    className="text-left cursor-pointer hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-stone-900"
                  >
                    <p className="font-serif text-base text-stone-900">
                      {product.name}
                    </p>
                    <p className="text-xs text-stone-500">{product.sku}</p>
                  </button>
                  {rowError ? (
                    <p role="alert" className="mt-1 max-w-xs text-xs text-red-800">
                      {rowError}
                    </p>
                  ) : null}
                </td>
                <td className="px-4 py-3.5 text-stone-600">
                  {categoryMap.get(product.categoryId) ?? '—'}
                </td>
                <td className="px-4 py-3.5 tabular-nums text-xs text-stone-600">
                  {product.dimensions.width} × {product.dimensions.depth} ×{' '}
                  {product.dimensions.height} {product.dimensions.unit}
                </td>
                <td className="px-4 py-3.5">
                  <div className="flex flex-wrap gap-1.5 text-[11px]">
                    <span
                      title={
                        glbApproved
                          ? 'Approved for AR'
                          : glbStaged
                            ? 'Staged pending approval'
                            : 'Missing'
                      }
                      className={`border px-1.5 py-0.5 ${
                        glbApproved
                          ? 'border-stone-900 bg-stone-900 text-stone-50'
                          : glbStaged
                            ? 'border-amber-600 text-amber-800'
                            : 'border-stone-200 text-stone-400'
                      }`}
                    >
                      GLB
                    </span>
                    <span
                      title={
                        usdzApproved
                          ? 'Approved for AR'
                          : usdzStaged
                            ? 'Staged pending approval'
                            : 'Missing'
                      }
                      className={`border px-1.5 py-0.5 ${
                        usdzApproved
                          ? 'border-stone-900 bg-stone-900 text-stone-50'
                          : usdzStaged
                            ? 'border-amber-600 text-amber-800'
                            : 'border-stone-200 text-stone-400'
                      }`}
                    >
                      USDZ
                    </span>
                    <span
                      className={`border px-1.5 py-0.5 ${
                        blendOk
                          ? 'border-stone-500 text-stone-700'
                          : 'border-stone-200 text-stone-400'
                      }`}
                    >
                      .blend
                    </span>
                  </div>
                </td>
                <td className="px-4 py-3.5 tabular-nums text-xs text-stone-600">
                  {product.photoCount}
                </td>
                <td className="px-4 py-3.5">
                  <PriceDisplay
                    priceCents={product.priceCents}
                    currency={product.currency}
                  />
                </td>
                <td className="px-4 py-3.5">
                  <Badge
                    tone={product.status === 'active' ? 'accent' : 'subtle'}
                  >
                    {product.status}
                  </Badge>
                </td>
                <td className="px-4 py-3.5 text-right">
                  <div className="inline-flex items-center gap-2">
                    <Button
                      variant="ghost"
                      size="sm"
                      onClick={() => onSelectProduct(product)}
                    >
                      Manage
                    </Button>
                    {product.status !== 'active' ? (
                      <Button
                        variant="outline"
                        size="sm"
                        disabled={isBusy}
                        onClick={() => onStatusChange(product.id, 'active')}
                      >
                        {isBusy ? 'Updating...' : 'Publish'}
                      </Button>
                    ) : (
                      <Button
                        variant="outline"
                        size="sm"
                        disabled={isBusy}
                        onClick={() => onStatusChange(product.id, 'draft')}
                      >
                        {isBusy ? 'Updating...' : 'Unpublish'}
                      </Button>
                    )}
                  </div>
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </Surface>
  );
}
