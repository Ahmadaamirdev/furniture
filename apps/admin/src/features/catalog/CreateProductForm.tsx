import { useState, type FormEvent } from 'react';
import type { Category, CreateProductInput } from '@furniture/types';
import { Button, Surface } from '@furniture/ui';

export interface CreateProductFormProps {
  readonly categories: readonly Category[];
  readonly onCreate: (input: CreateProductInput) => Promise<void>;
  readonly onCancel: () => void;
}

export function CreateProductForm({
  categories,
  onCreate,
  onCancel,
}: CreateProductFormProps) {
  const [name, setName] = useState('');
  const [sku, setSku] = useState('');
  const [slug, setSlug] = useState('');
  const [subtitle, setSubtitle] = useState('');
  const [description, setDescription] = useState('');
  const [categoryId, setCategoryId] = useState(categories[0]?.id ?? '');
  const [priceUsd, setPriceUsd] = useState('1450');
  const [width, setWidth] = useState('120');
  const [depth, setDepth] = useState('45');
  const [height, setHeight] = useState('45');
  const [variantName, setVariantName] = useState('Natural Oak');
  const [material, setMaterial] = useState('Solid White Oak');
  const [colorHex, setColorHex] = useState('#C7A984');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleNameChange = (value: string) => {
    setName(value);
    if (!slug) {
      const generated = value
        .toLowerCase()
        .trim()
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/^-+|-+$/g, '');
      setSlug(generated);
    }
  };

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault();
    setError(null);
    setIsSubmitting(true);

    try {
      const priceCents = Math.round(Number(priceUsd) * 100);
      await onCreate({
        sku: sku.trim(),
        slug: slug.trim(),
        name: name.trim(),
        subtitle: subtitle.trim(),
        description: description.trim(),
        categoryId,
        priceCents,
        currency: 'USD',
        status: 'draft',
        dimensions: {
          width: Number(width),
          depth: Number(depth),
          height: Number(height),
          unit: 'cm',
        },
        metadata: {
          materials: [material.trim()],
          arScaleLocked: true,
        },
        initialVariant: {
          sku: `${sku.trim()}-01`,
          name: variantName.trim(),
          material: material.trim(),
          finish: 'Matte Oil',
          colorHex,
          priceCents,
          currency: 'USD',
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
              onChange={(e) => setSlug(e.target.value)}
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
            rows={3}
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            placeholder="Describe construction, materials, and room context..."
            className="w-full border border-stone-300 p-3 text-sm"
          />
        </label>

        <div className="grid grid-cols-2 gap-4 sm:grid-cols-4">
          <label className="block space-y-1 text-xs">
            <span className="uppercase tracking-[0.12em] text-stone-500">
              Price (USD)
            </span>
            <input
              required
              type="number"
              min="1"
              value={priceUsd}
              onChange={(e) => setPriceUsd(e.target.value)}
              className="h-10 w-full border border-stone-300 px-3 text-sm"
            />
          </label>
          <label className="block space-y-1 text-xs">
            <span className="uppercase tracking-[0.12em] text-stone-500">
              Width (cm)
            </span>
            <input
              required
              type="number"
              min="1"
              step="0.1"
              value={width}
              onChange={(e) => setWidth(e.target.value)}
              className="h-10 w-full border border-stone-300 px-3 text-sm"
            />
          </label>
          <label className="block space-y-1 text-xs">
            <span className="uppercase tracking-[0.12em] text-stone-500">
              Depth (cm)
            </span>
            <input
              required
              type="number"
              min="1"
              step="0.1"
              value={depth}
              onChange={(e) => setDepth(e.target.value)}
              className="h-10 w-full border border-stone-300 px-3 text-sm"
            />
          </label>
          <label className="block space-y-1 text-xs">
            <span className="uppercase tracking-[0.12em] text-stone-500">
              Height (cm)
            </span>
            <input
              required
              type="number"
              min="1"
              step="0.1"
              value={height}
              onChange={(e) => setHeight(e.target.value)}
              className="h-10 w-full border border-stone-300 px-3 text-sm"
            />
          </label>
        </div>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
          <label className="block space-y-1 text-xs">
            <span className="uppercase tracking-[0.12em] text-stone-500">
              Initial Finish
            </span>
            <input
              required
              value={variantName}
              onChange={(e) => setVariantName(e.target.value)}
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
              className="h-10 w-full border border-stone-300 px-3 text-sm"
            />
          </label>
          <label className="block space-y-1 text-xs">
            <span className="uppercase tracking-[0.12em] text-stone-500">
              Swatch Hex
            </span>
            <input
              required
              value={colorHex}
              onChange={(e) => setColorHex(e.target.value)}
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
