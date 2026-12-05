import { useCallback, useEffect, useRef, useState, type FormEvent } from 'react';
import type {
  ApproveProductAssetInput,
  AssetFormat,
  Category,
  CreateProductInput,
  CreateProductVariantInput,
  ImageRole,
  Product,
  ProductStatus,
  StudioProductRow,
  UpdateProductImageInput,
  UpdateProductInput,
  UpdateProductVariantInput,
} from '@furniture/types';
import {
  Button,
  ErrorState,
  LoadingSpinner,
  SectionHeader,
} from '@furniture/ui';
import { AssetPipelinePanel } from '../features/assets/AssetPipelinePanel';
import { CreateProductForm } from '../features/catalog/CreateProductForm';
import { ProductEditorPanel } from '../features/catalog/ProductEditorForm';
import { ProductListTable } from '../features/catalog/ProductListTable';
import {
  approveStudioProductAsset,
  createStudioProduct,
  createStudioVariant,
  deleteStudioProductAsset,
  deleteStudioProductImage,
  deleteStudioVariant,
  fetchStudioCapabilities,
  fetchStudioCategories,
  fetchStudioProducts,
  fetchStudioProduct,
  reorderStudioProductImages,
  StudioApiError,
  updateStudioProduct,
  updateStudioProductImage,
  updateStudioProductStatus,
  updateStudioVariant,
  uploadStudioProductAsset,
  uploadStudioProductImage,
  type AssetInspectionSummary,
  type StudioCapabilities,
} from '../lib/apiClient';
import { adminConfig } from '../lib/config';

export function AdminApp() {
  const [products, setProducts] = useState<readonly StudioProductRow[]>([]);
  const [page, setPage] = useState(1);
  const [pages, setPages] = useState(1);
  const [selectedProduct, setDetail] = useState<Product | null>(null);
  const [revision, refreshDetail] = useState(0);
  const [categories, setCategories] = useState<readonly Category[]>([]);
  const [capabilities, setCapabilities] = useState<StudioCapabilities>({
    storageProvider: 'local',
    maxPublicAssetMb: 10,
    supportsPublicUpload: true,
    supportsModelUpload: true,
    supportsPrivateArchiveUpload: true,
    requiresAdminAuth: true,
  });
  const [selectedProductId, setSelectedProductId] = useState<string>('');
  const [showCreateForm, setShowCreateForm] = useState(false);
  const [activeWorkspaceTab, setActiveWorkspaceTab] = useState<'assets' | 'details'>('assets');

  const [tokenDraft, setTokenDraft] = useState('');
  const [activeToken, setActiveToken] = useState('');
  const [isLoading, setIsLoading] = useState(true);
  const [authError, setAuthError] = useState<string | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [busyProductIds, setBusyProductIds] = useState<Set<string>>(
    () => new Set(),
  );
  const [rowErrors, setRowErrors] = useState<Record<string, string>>({});
  const [inspectionsByProduct, setInspectionsByProduct] = useState<
    Record<string, AssetInspectionSummary>
  >({});

  const listRequest = useRef(0);
  const loadData = useCallback(async (tokenToUse: string) => {
    const request = ++listRequest.current;
    setIsLoading(true);
    setAuthError(null);
    setLoadError(null);
    try {
      const [caps, cats, items] = await Promise.all([
        fetchStudioCapabilities(),
        fetchStudioCategories(),
        fetchStudioProducts(tokenToUse, page),
      ]);
      if (request !== listRequest.current) return;
      setCapabilities(caps);
      setCategories(cats);
      setProducts(items.items);
      setPages(Math.max(1, Math.ceil(items.total / items.pageSize)));
    } catch (err) {
      if (request !== listRequest.current) return;
      if (
        err instanceof StudioApiError &&
        (err.status === 401 || err.status === 403 || err.status === 503)
      ) {
        setAuthError(err.message);
      } else {
        setLoadError(
          err instanceof Error
            ? err.message
            : 'Unable to reach Atelier Nord API.',
        );
      }
    } finally {
      if (request === listRequest.current) setIsLoading(false);
    }
  }, [page]);

  useEffect(() => {
    void loadData(activeToken);
  }, [activeToken, loadData]);

  const handleTokenSubmit = (event: FormEvent) => {
    event.preventDefault();
    const trimmed = tokenDraft.trim();
    if (trimmed === activeToken) {
      void loadData(trimmed);
    } else {
      setActiveToken(trimmed);
    }
  };

  useEffect(() => {
    let active = true;
    setDetail(null);
    if (selectedProductId) void fetchStudioProduct(selectedProductId, activeToken).then(item => {
      if (active) setDetail(item);
    }).catch(err => { if (active) setActionError(String(err)); });
    return () => { active = false; };
  }, [selectedProductId, activeToken, revision]);

  const handleCreateProduct = async (input: CreateProductInput) => {
    const created = await createStudioProduct(input, activeToken);
    if (page === 1) await loadData(activeToken);
    else setPage(1);
    setSelectedProductId(created.id);
    setShowCreateForm(false);
  };

  const handleUpdateProduct = async (id: string, input: UpdateProductInput) => {
    const updated = await updateStudioProduct(id, input, activeToken);
    setDetail(current => current?.id === id ? updated : current);
      await loadData(activeToken);
  };

  const handleStatusChange = async (id: string, status: ProductStatus) => {
    setBusyProductIds((prev) => new Set(prev).add(id));
    setRowErrors((prev) => {
      const next = { ...prev };
      delete next[id];
      return next;
    });
    setActionError(null);

    try {
      const updated = await updateStudioProductStatus(id, status, activeToken);
      setDetail(current => current?.id === id ? updated : current);
      await loadData(activeToken);
      refreshDetail(n => n + 1);
    } catch (err) {
      const msg =
        err instanceof Error ? err.message : 'Unable to update status.';
      setRowErrors((prev) => ({ ...prev, [id]: msg }));
    } finally {
      setBusyProductIds((prev) => {
        const next = new Set(prev);
        next.delete(id);
        return next;
      });
    }
  };

  const refreshAfterMutation = async (fallbackMessage: string) => {
    try {
      await loadData(activeToken);
      refreshDetail(n => n + 1);
    } catch {
      setActionError(fallbackMessage);
    }
  };

  const handleUploadAsset = async (payload: {
    readonly format: AssetFormat;
    readonly file: File;
    readonly variantId?: string;
  }) => {
    if (!selectedProduct) {
      throw new Error('Select a product first.');
    }
    const response = await uploadStudioProductAsset(
      selectedProduct.id,
      payload,
      activeToken,
    );
    setInspectionsByProduct((prev) => ({
      ...prev,
      [selectedProduct.id]: response.inspection,
    }));
    await refreshAfterMutation(
      'Asset staged, but refreshing the product list failed. Click Retry.',
    );
    return response.inspection;
  };

  const handleApproveAsset = async (
    assetId: string,
    input: ApproveProductAssetInput,
  ) => {
    if (!selectedProduct) return;
    await approveStudioProductAsset(
      selectedProduct.id,
      assetId,
      input,
      activeToken,
    );
    await refreshAfterMutation(
      'Asset approved, but refreshing the product list failed.',
    );
  };

  const handleDeleteAsset = async (assetId: string) => {
    if (!selectedProduct) return;
    await deleteStudioProductAsset(selectedProduct.id, assetId, activeToken);
    await refreshAfterMutation(
      'Asset retired, but refreshing the product list failed.',
    );
  };

  const handleUploadImage = async (payload: {
    readonly role: ImageRole;
    readonly alt: string;
    readonly file: File;
    readonly variantId?: string;
  }) => {
    if (!selectedProduct) {
      throw new Error('Select a product first.');
    }
    await uploadStudioProductImage(selectedProduct.id, payload, activeToken);
    await refreshAfterMutation(
      'Image uploaded, but refreshing the product list failed.',
    );
  };

  const handleUpdateImage = async (
    imageId: string,
    input: UpdateProductImageInput,
  ) => {
    if (!selectedProduct) return;
    await updateStudioProductImage(
      selectedProduct.id,
      imageId,
      input,
      activeToken,
    );
    await refreshAfterMutation(
      'Image updated, but refreshing the product list failed.',
    );
  };

  const handleReorderImages = async (orderedIds: readonly string[]) => {
    if (!selectedProduct) return;
    await reorderStudioProductImages(
      selectedProduct.id,
      orderedIds,
      activeToken,
    );
    await refreshAfterMutation(
      'Images reordered, but refreshing the product list failed.',
    );
  };

  const handleDeleteImage = async (imageId: string) => {
    if (!selectedProduct) return;
    await deleteStudioProductImage(selectedProduct.id, imageId, activeToken);
    await refreshAfterMutation(
      'Image removed, but refreshing the product list failed.',
    );
  };

  const handleCreateVariant = async (
    productId: string,
    input: CreateProductVariantInput,
  ) => {
    await createStudioVariant(productId, input, activeToken);
    await refreshAfterMutation('Variant added, but refresh failed.');
  };

  const handleUpdateVariant = async (
    productId: string,
    variantId: string,
    input: UpdateProductVariantInput,
  ) => {
    await updateStudioVariant(productId, variantId, input, activeToken);
    await refreshAfterMutation('Variant updated, but refresh failed.');
  };

  const handleDeleteVariant = async (productId: string, variantId: string) => {
    await deleteStudioVariant(productId, variantId, activeToken);
    await refreshAfterMutation('Variant deleted, but refresh failed.');
  };

  return (
    <div className="min-h-screen bg-[#F7F5F2] text-stone-900">
      <header className="border-b border-stone-200 bg-[#F7F5F2]">
        <div className="mx-auto flex min-h-16 max-w-7xl flex-wrap items-center justify-between gap-3 px-4 py-3 sm:px-6 lg:px-8">
          <div className="flex flex-wrap items-baseline gap-3">
            <span className="font-serif text-xl text-stone-900">
              {adminConfig.appName}
            </span>
            <span className="text-[11px] uppercase tracking-[0.18em] text-stone-500">
              Studio &amp; 3D Pipeline
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <form
              onSubmit={handleTokenSubmit}
              className="flex flex-wrap items-center gap-2"
            >
              <input
                type="password"
                value={tokenDraft}
                onChange={(e) => setTokenDraft(e.target.value)}
                placeholder="Admin Bearer Token"
                aria-label="Admin API bearer token"
                className="h-9 w-40 border border-stone-300 bg-white px-2.5 text-xs sm:w-48"
              />
              <Button type="submit" variant="outline" size="sm">
                Sign In
              </Button>
            </form>
            <Button
              size="sm"
              disabled={Boolean(authError)}
              onClick={() => setShowCreateForm((prev) => !prev)}
            >
              {showCreateForm ? 'Close Form' : 'New Furniture Piece'}
            </Button>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-7xl space-y-10 px-4 py-10 sm:px-6 lg:px-8">
        <SectionHeader
          eyebrow="Internal Production Pipeline"
          title="Catalogue & 3D Asset Verification"
          description="Register pieces with verified physical dimensions, inspect staged GLB/USDZ exports against 1:1 AR scale tolerances, and manage photography & finishes."
        />

        {actionError ? (
          <div
            role="alert"
            className="flex items-center justify-between border border-amber-300 bg-amber-50 px-4 py-3 text-sm text-amber-950"
          >
            <span>{actionError}</span>
            <Button
              variant="outline"
              size="sm"
              onClick={() => void loadData(activeToken)}
            >
              Refresh
            </Button>
          </div>
        ) : null}

        {showCreateForm && !authError ? (
          <CreateProductForm
            categories={categories}
            onCreate={handleCreateProduct}
            onCancel={() => setShowCreateForm(false)}
          />
        ) : null}

        {isLoading ? (
          <div className="py-16">
            <LoadingSpinner label="Loading studio catalogue..." />
          </div>
        ) : authError ? (
          <ErrorState
            title="Studio Sign-In Required"
            message={`${authError} Enter a valid ADMIN_API_TOKEN above and click Sign In.`}
            action={
              <Button
                variant="outline"
                size="sm"
                onClick={() => void loadData(activeToken)}
              >
                Retry Sign-In
              </Button>
            }
          />
        ) : loadError ? (
          <ErrorState
            title="Studio API Unavailable"
            message={`${loadError} (Expected API at ${adminConfig.apiBaseUrl || 'same-origin /api'})`}
            action={
              <Button
                variant="outline"
                size="sm"
                onClick={() => void loadData(activeToken)}
              >
                Retry Connection
              </Button>
            }
          />
        ) : (
          <>
            <ProductListTable
              products={products}
              categories={categories}
              selectedProductId={selectedProduct?.id}
              busyProductIds={busyProductIds}
              rowErrors={rowErrors}
              onSelectProduct={(product) => {
                setActionError(null);
                setSelectedProductId(product.id);
              }}
              onStatusChange={(id, status) =>
                void handleStatusChange(id, status)
              }
            />

            <nav aria-label="Catalogue pages">
              <Button disabled={page <= 1} onClick={() => setPage(p => p-1)}>Previous</Button> {page} / {pages} <Button disabled={page >= pages} onClick={() => setPage(p => p+1)}>Next</Button>
            </nav>
            {selectedProduct ? (
              <div className="space-y-6">
                <div className="flex gap-4 border-b border-stone-200 pb-2">
                  <button
                    type="button"
                    onClick={() => setActiveWorkspaceTab('assets')}
                    className={`border-b-2 pb-1 text-xs font-medium uppercase tracking-[0.14em] cursor-pointer ${
                      activeWorkspaceTab === 'assets'
                        ? 'border-stone-900 text-stone-900'
                        : 'border-transparent text-stone-500 hover:text-stone-900'
                    }`}
                  >
                    Photos &amp; 3D Pipeline
                  </button>
                  <button
                    type="button"
                    onClick={() => setActiveWorkspaceTab('details')}
                    className={`border-b-2 pb-1 text-xs font-medium uppercase tracking-[0.14em] cursor-pointer ${
                      activeWorkspaceTab === 'details'
                        ? 'border-stone-900 text-stone-900'
                        : 'border-transparent text-stone-500 hover:text-stone-900'
                    }`}
                  >
                    Edit Details &amp; Variants ({selectedProduct.variants.length})
                  </button>
                </div>

                {activeWorkspaceTab === 'assets' ? (
                  <AssetPipelinePanel
                    product={selectedProduct}
                    adminToken={activeToken}
                    capabilities={capabilities}
                    persistedInspections={inspectionsByProduct}
                    onUploadAsset={handleUploadAsset}
                    onApproveAsset={handleApproveAsset}
                    onDeleteAsset={handleDeleteAsset}
                    onUploadImage={handleUploadImage}
                    onUpdateImage={handleUpdateImage}
                    onReorderImages={handleReorderImages}
                    onDeleteImage={handleDeleteImage}
                  />
                ) : (
                  <ProductEditorPanel
                    product={selectedProduct}
                    categories={categories}
                    onUpdateProduct={handleUpdateProduct}
                    onCreateVariant={handleCreateVariant}
                    onUpdateVariant={handleUpdateVariant}
                    onDeleteVariant={handleDeleteVariant}
                  />
                )}
              </div>
            ) : null}
          </>
        )}
      </main>
    </div>
  );
}
