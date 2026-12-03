import { useCallback, useEffect, useState } from 'react';
import type {
  AssetFormat,
  Category,
  CreateProductInput,
  ImageRole,
  Product,
  ProductStatus,
} from '@furniture/types';
import {
  Button,
  ErrorState,
  LoadingSpinner,
  SectionHeader,
} from '@furniture/ui';
import { AssetPipelinePanel } from '../features/assets/AssetPipelinePanel';
import { CreateProductForm } from '../features/catalog/CreateProductForm';
import { ProductListTable } from '../features/catalog/ProductListTable';
import {
  createStudioProduct,
  deleteStudioProductAsset,
  deleteStudioProductImage,
  fetchStudioCapabilities,
  fetchStudioCategories,
  fetchStudioProducts,
  updateStudioProductStatus,
  uploadStudioProductAsset,
  uploadStudioProductImage,
  type StudioCapabilities,
} from '../lib/apiClient';
import { adminConfig } from '../lib/config';

export function AdminApp() {
  const [products, setProducts] = useState<readonly Product[]>([]);
  const [categories, setCategories] = useState<readonly Category[]>([]);
  const [capabilities, setCapabilities] = useState<StudioCapabilities>({
    storageProvider: 'local',
    maxPublicAssetMb: 10,
    supportsPrivateArchiveUpload: true,
  });
  const [selectedProductId, setSelectedProductId] = useState<string>('');
  const [showCreateForm, setShowCreateForm] = useState(false);
  const [adminToken, setAdminToken] = useState('');
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const loadData = useCallback(async () => {
    setIsLoading(true);
    setError(null);
    try {
      const [caps, cats, items] = await Promise.all([
        fetchStudioCapabilities(),
        fetchStudioCategories(),
        fetchStudioProducts(adminToken),
      ]);
      setCapabilities(caps);
      setCategories(cats);
      setProducts(items);
      setSelectedProductId((prev) =>
        items.some((p) => p.id === prev) ? prev : (items[0]?.id ?? ''),
      );
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Unable to reach Atelier Nord API.',
      );
    } finally {
      setIsLoading(false);
    }
  }, [adminToken]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  const selectedProduct =
    products.find((p) => p.id === selectedProductId) ?? products[0];

  const handleCreateProduct = async (input: CreateProductInput) => {
    const created = await createStudioProduct(input, adminToken);
    setProducts((prev) => [created, ...prev]);
    setSelectedProductId(created.id);
    setShowCreateForm(false);
  };

  const handleStatusChange = async (id: string, status: ProductStatus) => {
    const updated = await updateStudioProductStatus(id, status, adminToken);
    setProducts((prev) => prev.map((p) => (p.id === id ? updated : p)));
  };

  const handleUploadAsset = async (payload: {
    readonly format: AssetFormat;
    readonly file: File;
  }) => {
    if (!selectedProduct) {
      throw new Error('Select a product first.');
    }
    const response = await uploadStudioProductAsset(
      selectedProduct.id,
      payload,
      adminToken,
    );
    await loadData();
    return response.inspection;
  };

  const handleDeleteAsset = async (assetId: string) => {
    if (!selectedProduct) return;
    await deleteStudioProductAsset(selectedProduct.id, assetId, adminToken);
    await loadData();
  };

  const handleUploadImage = async (payload: {
    readonly role: ImageRole;
    readonly alt: string;
    readonly file: File;
  }) => {
    if (!selectedProduct) {
      throw new Error('Select a product first.');
    }
    await uploadStudioProductImage(selectedProduct.id, payload, adminToken);
    await loadData();
  };

  const handleDeleteImage = async (imageId: string) => {
    if (!selectedProduct) return;
    await deleteStudioProductImage(selectedProduct.id, imageId, adminToken);
    await loadData();
  };

  return (
    <div className="min-h-screen bg-[#F7F5F2] text-stone-900">
      <header className="border-b border-stone-200 bg-[#F7F5F2]">
        <div className="mx-auto flex h-16 max-w-7xl items-center justify-between gap-4 px-4 sm:px-6 lg:px-8">
          <div className="flex items-baseline gap-3">
            <span className="font-serif text-xl text-stone-900">
              {adminConfig.appName}
            </span>
            <span className="text-[11px] uppercase tracking-[0.18em] text-stone-500">
              Studio &amp; 3D Pipeline
            </span>
          </div>
          <div className="flex items-center gap-3">
            <input
              type="password"
              value={adminToken}
              onChange={(e) => setAdminToken(e.target.value)}
              placeholder="Optional Admin Token"
              aria-label="Admin API bearer token"
              className="h-9 w-44 border border-stone-300 bg-white px-2.5 text-xs"
            />
            <Button
              size="sm"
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
          description="Register pieces with exact physical dimensions, validate GLB/USDZ exports against 1:1 AR scale tolerances, and archive private Blender source geometry."
        />

        {showCreateForm ? (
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
        ) : error ? (
          <ErrorState
            title="Studio API Unavailable"
            message={`${error} (Expected API at ${adminConfig.apiBaseUrl})`}
            action={
              <Button variant="outline" size="sm" onClick={() => void loadData()}>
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
              onSelectProduct={(product) => setSelectedProductId(product.id)}
              onStatusChange={(id, status) =>
                void handleStatusChange(id, status)
              }
            />

            {selectedProduct ? (
              <AssetPipelinePanel
                product={selectedProduct}
                capabilities={capabilities}
                onUploadAsset={handleUploadAsset}
                onDeleteAsset={handleDeleteAsset}
                onUploadImage={handleUploadImage}
                onDeleteImage={handleDeleteImage}
              />
            ) : null}
          </>
        )}
      </main>
    </div>
  );
}
