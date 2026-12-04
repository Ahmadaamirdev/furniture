import { useEffect, useState, type FormEvent } from 'react';
import type {
  Category,
  CreateProductVariantInput,
  CurrencyCode,
  DimensionUnit,
  Product,
  UpdateProductInput,
  UpdateProductVariantInput,
} from '@furniture/types';
import { Badge, Button, PriceDisplay, Surface } from '@furniture/ui';

export interface ProductEditorPanelProps {
  readonly product: Product;
  readonly categories: readonly Category[];
  readonly onUpdateProduct: (
    id: string,
    input: UpdateProductInput,
  ) => Promise<void>;
  readonly onCreateVariant: (
    productId: string,
    input: CreateProductVariantInput,
  ) => Promise<void>;
  readonly onUpdateVariant: (
    productId: string,
    variantId: string,
    input: UpdateProductVariantInput,
  ) => Promise<void>;
  readonly onDeleteVariant: (
    productId: string,
    variantId: string,
  ) => Promise<void>;
}

export function ProductEditorPanel({
  product,
  categories,
  onUpdateProduct,
  onCreateVariant,
  onUpdateVariant,
  onDeleteVariant,
}: ProductEditorPanelProps) {
  const [name, setName] = useState(product.name);
  const [sku, setSku] = useState(product.sku);
  const [slug, setSlug] = useState(product.slug);
  const [subtitle, setSubtitle] = useState(product.subtitle);
  const [description, setDescription] = useState(product.description);
  const [categoryId, setCategoryId] = useState(product.categoryId);
  const [currency, setCurrency] = useState<CurrencyCode>(product.currency);
  const [priceMajor, setPriceMajor] = useState(
    String(product.priceCents / 100),
  );
  const [unit, setUnit] = useState<DimensionUnit>(product.dimensions.unit);
  const [width, setWidth] = useState(String(product.dimensions.width));
  const [depth, setDepth] = useState(String(product.dimensions.depth));
  const [height, setHeight] = useState(String(product.dimensions.height));
  const [materialsText, setMaterialsText] = useState(
    product.metadata.materials.join(', '),
  );
  const [careInstructions, setCareInstructions] = useState(
    product.metadata.careInstructions ?? '',
  );
  const [leadTimeWeeks, setLeadTimeWeeks] = useState(
    product.metadata.leadTimeWeeks ? String(product.metadata.leadTimeWeeks) : '',
  );
  const [arScaleLocked, setArScaleLocked] = useState(
    product.metadata.arScaleLocked !== false,
  );
  const [isSaving, setIsSaving] = useState(false);
  const [saveMessage, setSaveMessage] = useState<string | null>(null);
  const [saveError, setSaveError] = useState<string | null>(null);

  // Add finish state
  const [newVarName, setNewVarName] = useState('');
  const [newVarSku, setNewVarSku] = useState('');
  const [newVarMaterial, setNewVarMaterial] = useState('');
  const [newVarFinish, setNewVarFinish] = useState('');
  const [newVarHex, setNewVarHex] = useState('#8B7355');
  const [newVarPrice, setNewVarPrice] = useState(
    String(product.priceCents / 100),
  );
  const [variantBusy, setVariantBusy] = useState(false);
  const [variantError, setVariantError] = useState<string | null>(null);

  useEffect(() => {
    setName(product.name);
    setSku(product.sku);
    setSlug(product.slug);
    setSubtitle(product.subtitle);
    setDescription(product.description);
    setCategoryId(product.categoryId);
    setCurrency(product.currency);
    setPriceMajor(String(product.priceCents / 100));
    setUnit(product.dimensions.unit);
    setWidth(String(product.dimensions.width));
    setDepth(String(product.dimensions.depth));
    setHeight(String(product.dimensions.height));
    setMaterialsText(product.metadata.materials.join(', '));
    setCareInstructions(product.metadata.careInstructions ?? '');
    setLeadTimeWeeks(
      product.metadata.leadTimeWeeks
        ? String(product.metadata.leadTimeWeeks)
        : '',
    );
    setArScaleLocked(product.metadata.arScaleLocked !== false);
    setNewVarPrice(String(product.priceCents / 100));
    setSaveMessage(null);
    setSaveError(null);
    setVariantError(null);
  }, [product]);

  const handleSaveDetails = async (event: FormEvent) => {
    event.preventDefault();
    setSaveMessage(null);
    setSaveError(null);

    const parsedPrice = Number(priceMajor);
    const parsedW = Number(width);
    const parsedD = Number(depth);
    const parsedH = Number(height);
    const materials = materialsText
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);

    if (!Number.isFinite(parsedPrice) || parsedPrice < 0) {
      setSaveError('Price must be a valid non-negative number.');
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
      setSaveError('Dimensions must be positive numbers.');
      return;
    }
    if (materials.length === 0) {
      setSaveError('Specify at least one material.');
      return;
    }

    setIsSaving(true);
    try {
      const parsedLead = leadTimeWeeks.trim()
        ? Number.parseInt(leadTimeWeeks.trim(), 10)
        : undefined;

      await onUpdateProduct(product.id, {
        name: name.trim(),
        sku: sku.trim(),
        slug: slug.trim(),
        subtitle: subtitle.trim(),
        description: description.trim(),
        categoryId,
        currency,
        priceCents: Math.round(parsedPrice * 100),
        dimensions: {
          ...product.dimensions,
          width: parsedW,
          depth: parsedD,
          height: parsedH,
          unit,
        },
        metadata: {
          ...product.metadata,
          materials,
          careInstructions: careInstructions.trim() || undefined,
          leadTimeWeeks:
            parsedLead && Number.isFinite(parsedLead) && parsedLead > 0
              ? parsedLead
              : undefined,
          arScaleLocked,
        },
      });
      setSaveMessage('Product details saved.');
    } catch (err) {
      setSaveError(
        err instanceof Error ? err.message : 'Unable to save product edits.',
      );
    } finally {
      setIsSaving(false);
    }
  };

  const handleAddVariant = async (event: FormEvent) => {
    event.preventDefault();
    setVariantError(null);
    const parsedPrice = Number(newVarPrice);
    if (!Number.isFinite(parsedPrice) || parsedPrice < 0) {
      setVariantError('Enter a valid variant price.');
      return;
    }

    setVariantBusy(true);
    try {
      await onCreateVariant(product.id, {
        sku: newVarSku.trim(),
        name: newVarName.trim(),
        material: newVarMaterial.trim(),
        finish: newVarFinish.trim(),
        colorHex: newVarHex.trim(),
        priceCents: Math.round(parsedPrice * 100),
        currency,
      });
      setNewVarName('');
      setNewVarSku('');
      setNewVarMaterial('');
      setNewVarFinish('');
    } catch (err) {
      setVariantError(
        err instanceof Error ? err.message : 'Unable to add finish.',
      );
    } finally {
      setVariantBusy(false);
    }
  };

  return (
    <div className="grid grid-cols-1 gap-8 lg:grid-cols-12">
      <Surface className="p-6 lg:col-span-7">
        <div className="border-b border-stone-200 pb-4">
          <p className="text-xs font-medium uppercase tracking-[0.15em] text-stone-500">
            Catalogue Specifications
          </p>
          <h2 className="mt-1 font-serif text-xl text-stone-900">
            Edit {product.name}
          </h2>
        </div>

        <form
          onSubmit={(e) => void handleSaveDetails(e)}
          className="mt-4 space-y-4"
        >
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <label className="block space-y-1 text-xs">
              <span className="uppercase tracking-[0.12em] text-stone-500">
                Name
              </span>
              <input
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                className="h-9 w-full border border-stone-300 px-2.5 text-sm"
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
                className="h-9 w-full border border-stone-300 px-2.5 text-sm"
              />
            </label>
            <label className="block space-y-1 text-xs">
              <span className="uppercase tracking-[0.12em] text-stone-500">
                Slug
              </span>
              <input
                required
                value={slug}
                onChange={(e) => setSlug(e.target.value)}
                className="h-9 w-full border border-stone-300 px-2.5 text-sm"
              />
            </label>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <label className="block space-y-1 text-xs">
              <span className="uppercase tracking-[0.12em] text-stone-500">
                Category
              </span>
              <select
                value={categoryId}
                onChange={(e) => setCategoryId(e.target.value)}
                className="h-9 w-full border border-stone-300 bg-white px-2.5 text-sm"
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
                className="h-9 w-full border border-stone-300 px-2.5 text-sm"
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
              className="w-full border border-stone-300 p-2.5 text-sm"
            />
          </label>

          <div className="grid grid-cols-2 gap-3 sm:grid-cols-6">
            <label className="block space-y-1 text-xs">
              <span className="uppercase tracking-[0.12em] text-stone-500">
                Currency
              </span>
              <select
                value={currency}
                onChange={(e) => setCurrency(e.target.value as CurrencyCode)}
                className="h-9 w-full border border-stone-300 bg-white px-2.5 text-sm"
              >
                <option value="USD">USD</option>
                <option value="EUR">EUR</option>
                <option value="GBP">GBP</option>
              </select>
            </label>
            <label className="block space-y-1 text-xs">
              <span className="uppercase tracking-[0.12em] text-stone-500">
                Base Price
              </span>
              <input
                required
                type="number"
                min="0"
                step="0.01"
                value={priceMajor}
                onChange={(e) => setPriceMajor(e.target.value)}
                className="h-9 w-full border border-stone-300 px-2.5 text-sm"
              />
            </label>
            <label className="block space-y-1 text-xs">
              <span className="uppercase tracking-[0.12em] text-stone-500">
                Unit
              </span>
              <select
                value={unit}
                onChange={(e) => setUnit(e.target.value as DimensionUnit)}
                className="h-9 w-full border border-stone-300 bg-white px-2.5 text-sm"
              >
                <option value="cm">cm</option>
                <option value="mm">mm</option>
                <option value="in">in</option>
              </select>
            </label>
            <label className="block space-y-1 text-xs">
              <span className="uppercase tracking-[0.12em] text-stone-500">
                W ({unit})
              </span>
              <input
                required
                type="number"
                min="0.1"
                step="0.1"
                value={width}
                onChange={(e) => setWidth(e.target.value)}
                className="h-9 w-full border border-stone-300 px-2.5 text-sm"
              />
            </label>
            <label className="block space-y-1 text-xs">
              <span className="uppercase tracking-[0.12em] text-stone-500">
                D ({unit})
              </span>
              <input
                required
                type="number"
                min="0.1"
                step="0.1"
                value={depth}
                onChange={(e) => setDepth(e.target.value)}
                className="h-9 w-full border border-stone-300 px-2.5 text-sm"
              />
            </label>
            <label className="block space-y-1 text-xs">
              <span className="uppercase tracking-[0.12em] text-stone-500">
                H ({unit})
              </span>
              <input
                required
                type="number"
                min="0.1"
                step="0.1"
                value={height}
                onChange={(e) => setHeight(e.target.value)}
                className="h-9 w-full border border-stone-300 px-2.5 text-sm"
              />
            </label>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <label className="block space-y-1 text-xs sm:col-span-2">
              <span className="uppercase tracking-[0.12em] text-stone-500">
                Materials (comma-separated)
              </span>
              <input
                required
                value={materialsText}
                onChange={(e) => setMaterialsText(e.target.value)}
                className="h-9 w-full border border-stone-300 px-2.5 text-sm"
              />
            </label>
            <label className="block space-y-1 text-xs">
              <span className="uppercase tracking-[0.12em] text-stone-500">
                Lead Time (Weeks)
              </span>
              <input
                type="number"
                min="1"
                value={leadTimeWeeks}
                onChange={(e) => setLeadTimeWeeks(e.target.value)}
                className="h-9 w-full border border-stone-300 px-2.5 text-sm"
              />
            </label>
          </div>

          <label className="block space-y-1 text-xs">
            <span className="uppercase tracking-[0.12em] text-stone-500">
              Care Instructions
            </span>
            <input
              value={careInstructions}
              onChange={(e) => setCareInstructions(e.target.value)}
              className="h-9 w-full border border-stone-300 px-2.5 text-sm"
            />
          </label>

          <label className="inline-flex items-center gap-2 text-xs text-stone-700">
            <input
              type="checkbox"
              checked={arScaleLocked}
              onChange={(e) => setArScaleLocked(e.target.checked)}
              className="h-3.5 w-3.5 accent-stone-900"
            />
            Lock AR scale to 1:1 (`ar-scale=&quot;fixed&quot;`)
          </label>

          {saveError ? (
            <p role="alert" className="text-xs text-red-800">
              {saveError}
            </p>
          ) : null}
          {saveMessage ? (
            <p role="status" className="text-xs text-emerald-800">
              {saveMessage}
            </p>
          ) : null}

          <div className="flex justify-end pt-1">
            <Button type="submit" size="sm" disabled={isSaving}>
              {isSaving ? 'Saving...' : 'Save Piece Details'}
            </Button>
          </div>
        </form>
      </Surface>

      <Surface className="p-6 lg:col-span-5">
        <div className="border-b border-stone-200 pb-4">
          <p className="text-xs font-medium uppercase tracking-[0.15em] text-stone-500">
            Finishes &amp; Pricing ({product.variants.length})
          </p>
          <h3 className="mt-1 font-serif text-xl text-stone-900">
            Product Variants
          </h3>
        </div>

        <div className="mt-4 divide-y divide-stone-200 text-xs">
          {product.variants.map((variant) => (
            <div key={variant.id} className="space-y-2 py-3">
              <div className="flex items-start justify-between gap-2">
                <div className="flex items-center gap-2">
                  <span
                    className="h-4 w-4 shrink-0 border border-stone-300"
                    style={{ backgroundColor: variant.colorHex }}
                  />
                  <div>
                    <p className="font-medium text-stone-900">
                      {variant.name}
                    </p>
                    <p className="text-stone-500">
                      {variant.sku} · {variant.material} ({variant.finish})
                    </p>
                  </div>
                </div>
                <PriceDisplay
                  priceCents={variant.priceCents}
                  currency={variant.currency}
                />
              </div>

              <div className="flex flex-wrap items-center gap-2">
                {variant.isDefault ? (
                  <Badge tone="accent">Default</Badge>
                ) : (
                  <>
                    <button
                      type="button"
                      disabled={variantBusy}
                      onClick={() => {
                        setVariantBusy(true);
                        setVariantError(null);
                        void onUpdateVariant(product.id, variant.id, {
                          isDefault: true,
                        })
                          .catch((err) =>
                            setVariantError(
                              err instanceof Error
                                ? err.message
                                : 'Unable to set default.',
                            ),
                          )
                          .finally(() => setVariantBusy(false));
                      }}
                      className="text-stone-600 underline hover:text-stone-900 cursor-pointer"
                    >
                      Set Default
                    </button>
                    <button
                      type="button"
                      disabled={variantBusy}
                      onClick={() => {
                        setVariantBusy(true);
                        setVariantError(null);
                        void onDeleteVariant(product.id, variant.id)
                          .catch((err) =>
                            setVariantError(
                              err instanceof Error
                                ? err.message
                                : 'Unable to delete variant.',
                            ),
                          )
                          .finally(() => setVariantBusy(false));
                      }}
                      className="text-stone-400 hover:text-red-700 cursor-pointer"
                    >
                      Remove
                    </button>
                  </>
                )}
              </div>
            </div>
          ))}
        </div>

        <form
          onSubmit={(e) => void handleAddVariant(e)}
          className="mt-5 space-y-3 border-t border-stone-200 pt-4"
        >
          <p className="text-xs font-medium uppercase tracking-[0.12em] text-stone-500">
            Add Variant
          </p>
          <div className="grid grid-cols-2 gap-2">
            <input
              required
              value={newVarName}
              onChange={(e) => setNewVarName(e.target.value)}
              placeholder="Finish Name"
              className="h-9 border border-stone-300 px-2.5 text-xs"
            />
            <input
              required
              value={newVarSku}
              onChange={(e) => setNewVarSku(e.target.value)}
              placeholder="Variant SKU"
              className="h-9 border border-stone-300 px-2.5 text-xs"
            />
            <input
              required
              value={newVarMaterial}
              onChange={(e) => setNewVarMaterial(e.target.value)}
              placeholder="Material"
              className="h-9 border border-stone-300 px-2.5 text-xs"
            />
            <input
              required
              value={newVarFinish}
              onChange={(e) => setNewVarFinish(e.target.value)}
              placeholder="Surface Treatment"
              className="h-9 border border-stone-300 px-2.5 text-xs"
            />
            <input
              required
              pattern="^#[0-9A-Fa-f]{6}$"
              value={newVarHex}
              onChange={(e) => setNewVarHex(e.target.value)}
              placeholder="#8B7355"
              className="h-9 border border-stone-300 px-2.5 text-xs"
            />
            <input
              required
              type="number"
              min="0"
              step="0.01"
              value={newVarPrice}
              onChange={(e) => setNewVarPrice(e.target.value)}
              placeholder={`Price (${currency})`}
              className="h-9 border border-stone-300 px-2.5 text-xs"
            />
          </div>

          {variantError ? (
            <p role="alert" className="text-xs text-red-800">
              {variantError}
            </p>
          ) : null}

          <Button
            type="submit"
            variant="outline"
            size="sm"
            disabled={variantBusy}
            className="w-full"
          >
            {variantBusy ? 'Saving Finish...' : 'Add Finish Variant'}
          </Button>
        </form>
      </Surface>
    </div>
  );
}
