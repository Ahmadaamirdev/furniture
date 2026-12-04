import { useEffect, useState, type FormEvent } from 'react';
import type {
  Category,
  CreateProductInput,
  CurrencyCode,
  DimensionUnit,
} from '@furniture/types';
import { Button, Surface } from '@furniture/ui';

export interface CreateProductFormProps {
  readonly categories: readonly Category[];
  readonly onCreate: (input: CreateProductInput) => Promise<void>;
  readonly onCancel: () => void;
}

function slugifyName(value: string): string {
  return value
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

export function CreateProductForm({
  categories,
  onCreate,
  onCancel,
}: CreateProductFormProps) {
  const [name, setName] = useState('');
  const [sku, setSku] = useState('');
  const [slug, setSlug] = useState('');
  const [slugEdited, setSlugEdited] = useState(false);
  const [subtitle, setSubtitle] = useState('');
  const [description, setDescription] = useState('');
  const [categoryId, setCategoryId] = useState(categories[0]?.id ?? '');
  const [currency, setCurrency] = useState<CurrencyCode>('USD');
  const [priceMajor, setPriceMajor] = useState('');
  const [unit, setUnit] = useState<DimensionUnit>('cm');
  const [width, setWidth] = useState('');
  const [depth, setDepth] = useState('');
  const [height, setHeight] = useState('');
  const [variantName, setVariantName] = useState('');
  const [material, setMaterial] = useState('');
  const [finish, setFinish] = useState('');
  const [colorHex, setColorHex] = useState('#C7A984');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!categoryId && categories[0]?.id) {
      setCategoryId(categories[0].id);
    }
  }, [categories, categoryId]);

  const handleNameChange = (value: string) => {
    setName(value);
    if (!slugEdited) {
      setSlug(slugifyName(value));
    }
  };

  const handleSlugChange = (value: string) => {
    setSlugEdited(value.trim().length > 0);
    setSlug(value);
  };

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault();
    setError(null);

    const parsedPrice = Number(priceMajor);
    const parsedW = Number(width);
    const parsedD = Number(depth);
    const parsedH = Number(height);

    if (!Number.isFinite(parsedPrice) || parsedPrice < 0) {
      setError('Enter a valid non-negative price.');
      return;
    }
    if (
      !Number.isFinite(parsedW) ||
      parsedW <= 0 ||
      !Number.isFinite(parsedD) ||
      parsedD <= 0 ||
      !Number.isFinite(parsedH) ||
      parsedH <= 0
    ) {
      setError('Width, depth, and height must be positive numbers.');
      return;
    }

    setIsSubmitting(true);
    try {
      const priceCents = Math.round(parsedPrice * 100);
      await onCreate({
        sku: sku.trim(),
        slug: slug.trim(),
        name: name.trim(),
        subtitle: subtitle.trim(),
        description: description.trim(),
        categoryId,
        priceCents,
        currency,
        status: 'draft',
        dimensions: {
          width: parsedW,
          depth: parsedD,
          height: parsedH,
          unit,
        },
        metadata: {
          materials: [material.trim()],
          arScaleLocked: true,
        },
        initialVariant: {
          sku: `${sku.trim()}-01`,
          name: variantName.trim(),
          material: material.trim(),
          finish: finish.trim(),
          colorHex: colorHex.trim(),
          priceCents,
          currency,
        },
      });
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Unable to create product.',
      );
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <Surface className="p-6">
      <div className="mb-5 flex items-center justify-between border-b border-stone-200 pb-4">
        <div>
          <p className="text-xs font-medium uppercase tracking-[0.15em] text-stone-500">
            New Piece
          </p>
          <h2 className="font-serif text-xl text-stone-900">
            Register Furniture Draft
          </h2>
        </div>
        <Button variant="ghost" size="sm" onClick={onCancel}>
          Cancel
        </Button>
      </div>

      {error ? (
        <div
          role="alert"
          className="mb-4 border border-red-300 bg-red-50 px-4 py-3 text-sm text-red-900"
        >
          {error}
        </div>
      ) : null}

      <form onSubmit={(e) => void handleSubmit(e)} className="space-y-4">
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
          <label className="block space-y-1 text-xs">
            <span className="uppercase tracking-[0.12em] text-stone-500">
              Name
            </span>
            <input
              required
              value={name}
              onChange={(e) => handleNameChange(e.target.value)}
              placeholder="Aalto Timber Bench"
              className="h-10 w-full border border-stone-300 px-3 text-sm"
            />
          </label>
          <label className="block space-y-1 text-xs">
            <span className="uppercase tracking-[0.12em] text-stone-500">
              SKU
            </span>
            <input
              required
              value={sku}
              onChange={(e) => setSku(e.target.value)}
              placeholder="AN-ST-501"
              className="h-10 w-full border border-stone-300 px-3 text-sm"
            />
          </label>
          <label className="block space-y-1 text-xs">
            <span className="uppercase tracking-[0.12em] text-stone-500">
              URL Slug
            </span>
            <input
              required
              value={slug}
              onChange={(e) => handleSlugChange(e.target.value)}
              placeholder="aalto-timber-bench"
              className="h-10 w-full border border-stone-300 px-3 text-sm"
            />
          </label>
        </div>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
          <label className="block space-y-1 text-xs">
            <span className="uppercase tracking-[0.12em] text-stone-500">
              Category
            </span>
            <select
              required
              value={categoryId}
              onChange={(e) => setCategoryId(e.target.value)}
              className="h-10 w-full border border-stone-300 bg-white px-3 text-sm"
            >
              {categories.map((cat) => (
                <option key={cat.id} value={cat.id}>
                  {cat.name}
                </option>
              ))}
            </select>
          </label>
          <label className="block space-y-1 text-xs sm:col-span-2">
            <span className="uppercase tracking-[0.12em] text-stone-500">
              Subtitle
            </span>
            <input
              required
              value={subtitle}
              onChange={(e) => setSubtitle(e.target.value)}
              placeholder="Solid Quarter-Sawn White Oak"
              className="h-10 w-full border border-stone-300 px-3 text-sm"
            />
          </label>
        </div>

        <label className="block space-y-1 text-xs">
          <span className="uppercase tracking-[0.12em] text-stone-500">
            Description
          </span>
          <textarea
            required
            minLength={10}
            rows={3}
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            placeholder="Describe construction, materials, and room context..."
            className="w-full border border-stone-300 p-3 text-sm"
          />
        </label>

        <div className="grid grid-cols-2 gap-4 sm:grid-cols-6">
          <label className="block space-y-1 text-xs">
            <span className="uppercase tracking-[0.12em] text-stone-500">
              Currency
            </span>
            <select
              value={currency}
              onChange={(e) => setCurrency(e.target.value as CurrencyCode)}
              className="h-10 w-full border border-stone-300 bg-white px-3 text-sm"
            >
              <option value="USD">USD</option>
              <option value="EUR">EUR</option>
              <option value="GBP">GBP</option>
            </select>
          </label>
          <label className="block space-y-1 text-xs">
            <span className="uppercase tracking-[0.12em] text-stone-500">
              Price
            </span>
            <input
              required
              type="number"
              min="0"
              step="0.01"
              value={priceMajor}
              onChange={(e) => setPriceMajor(e.target.value)}
              placeholder="1450"
              className="h-10 w-full border border-stone-300 px-3 text-sm"
            />
          </label>
          <label className="block space-y-1 text-xs">
            <span className="uppercase tracking-[0.12em] text-stone-500">
              Unit
            </span>
            <select
              value={unit}
              onChange={(e) => setUnit(e.target.value as DimensionUnit)}
              className="h-10 w-full border border-stone-300 bg-white px-3 text-sm"
            >
              <option value="cm">cm</option>
              <option value="mm">mm</option>
              <option value="in">in</option>
            </select>
          </label>
          <label className="block space-y-1 text-xs">
            <span className="uppercase tracking-[0.12em] text-stone-500">
              Width ({unit})
            </span>
            <input
              required
              type="number"
              min="0.1"
              step="0.1"
              value={width}
              onChange={(e) => setWidth(e.target.value)}
              placeholder="150"
              className="h-10 w-full border border-stone-300 px-3 text-sm"
            />
          </label>
          <label className="block space-y-1 text-xs">
            <span className="uppercase tracking-[0.12em] text-stone-500">
              Depth ({unit})
            </span>
            <input
              required
              type="number"
              min="0.1"
              step="0.1"
              value={depth}
              onChange={(e) => setDepth(e.target.value)}
              placeholder="42"
              className="h-10 w-full border border-stone-300 px-3 text-sm"
            />
          </label>
          <label className="block space-y-1 text-xs">
            <span className="uppercase tracking-[0.12em] text-stone-500">
              Height ({unit})
            </span>
            <input
              required
              type="number"
              min="0.1"
              step="0.1"
              value={height}
              onChange={(e) => setHeight(e.target.value)}
              placeholder="45"
              className="h-10 w-full border border-stone-300 px-3 text-sm"
            />
          </label>
        </div>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-4">
          <label className="block space-y-1 text-xs">
            <span className="uppercase tracking-[0.12em] text-stone-500">
              Initial Variant Name
            </span>
            <input
              required
              value={variantName}
              onChange={(e) => setVariantName(e.target.value)}
              placeholder="Natural White Oak"
              className="h-10 w-full border border-stone-300 px-3 text-sm"
            />
          </label>
          <label className="block space-y-1 text-xs">
            <span className="uppercase tracking-[0.12em] text-stone-500">
              Primary Material
            </span>
            <input
              required
              value={material}
              onChange={(e) => setMaterial(e.target.value)}
              placeholder="Quarter-sawn White Oak"
              className="h-10 w-full border border-stone-300 px-3 text-sm"
            />
          </label>
          <label className="block space-y-1 text-xs">
            <span className="uppercase tracking-[0.12em] text-stone-500">
              Surface Finish
            </span>
            <input
              required
              value={finish}
              onChange={(e) => setFinish(e.target.value)}
              placeholder="Matte Hardwax Oil"
              className="h-10 w-full border border-stone-300 px-3 text-sm"
            />
          </label>
          <label className="block space-y-1 text-xs">
            <span className="uppercase tracking-[0.12em] text-stone-500">
              Swatch Hex
            </span>
            <input
              required
              pattern="^#[0-9A-Fa-f]{6}$"
              value={colorHex}
              onChange={(e) => setColorHex(e.target.value)}
              placeholder="#C7A984"
              className="h-10 w-full border border-stone-300 px-3 text-sm"
            />
          </label>
        </div>

        <div className="flex justify-end gap-3 pt-2">
          <Button variant="outline" onClick={onCancel}>
            Cancel
          </Button>
          <Button type="submit" disabled={isSubmitting}>
            {isSubmitting ? 'Creating Draft...' : 'Create Draft Piece'}
          </Button>
        </div>
      </form>
    </Surface>
  );
}
