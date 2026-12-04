import { lazy, Suspense, useEffect, useState, type FormEvent } from 'react';
import type {
  ApproveProductAssetInput,
  AssetFormat,
  ImageRole,
  Product,
  UpdateProductImageInput,
} from '@furniture/types';
import {
  Badge,
  Button,
  DimensionSpecList,
  LoadingSpinner,
  ResponsiveImage,
  Surface,
} from '@furniture/ui';
import {
  resolveStudioAssetUrl,
  type AssetInspectionSummary,
  type StudioCapabilities,
} from '../../lib/apiClient';

const LazyStudioViewer = lazy(() =>
  import('../../components/StudioViewer').then((m) => ({
    default: m.StudioViewer,
  })),
);

export interface AssetPipelinePanelProps {
  readonly product: Product;
  readonly adminToken?: string;
  readonly capabilities: StudioCapabilities;
  readonly persistedInspections: Readonly<Record<string, AssetInspectionSummary>>;
  readonly onUploadAsset: (payload: {
    readonly format: AssetFormat;
    readonly file: File;
    readonly variantId?: string;
  }) => Promise<AssetInspectionSummary>;
  readonly onApproveAsset: (
    assetId: string,
    input: ApproveProductAssetInput,
  ) => Promise<void>;
  readonly onDeleteAsset: (assetId: string) => Promise<void>;
  readonly onUploadImage: (payload: {
    readonly role: ImageRole;
    readonly alt: string;
    readonly file: File;
    readonly variantId?: string;
  }) => Promise<void>;
  readonly onUpdateImage: (
    imageId: string,
    input: UpdateProductImageInput,
  ) => Promise<void>;
  readonly onReorderImages: (orderedIds: readonly string[]) => Promise<void>;
  readonly onDeleteImage: (imageId: string) => Promise<void>;
}

function formatBytes(bytes: number): string {
  if (bytes === 0) return '—';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export function AssetPipelinePanel({
  product,
  adminToken,
  capabilities,
  persistedInspections,
  onUploadAsset,
  onApproveAsset,
  onDeleteAsset,
  onUploadImage,
  onUpdateImage,
  onReorderImages,
  onDeleteImage,
}: AssetPipelinePanelProps) {
  const [format, setFormat] = useState<AssetFormat>('glb');
  const [previewProduct, setPreviewProduct] = useState<string>();
  const [assetVariantId, setAssetVariantId] = useState('');
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [fileInputKey, setFileInputKey] = useState(0);
  const [isUploading, setIsUploading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [imageRole, setImageRole] = useState<ImageRole>('primary');
  const [imageVariantId, setImageVariantId] = useState('');
  const [imageAlt, setImageAlt] = useState('');
  const [selectedImageFile, setSelectedImageFile] = useState<File | null>(null);
  const [imageInputKey, setImageInputKey] = useState(0);
  const [isUploadingImage, setIsUploadingImage] = useState(false);
  const [imageError, setImageError] = useState<string | null>(null);
  const [imageActionBusyId, setImageActionBusyId] = useState<string | null>(
    null,
  );
  const [assetActionBusyId, setAssetActionBusyId] = useState<string | null>(
    null,
  );
  const [releaseId, setReleaseId] = useState('');
  const [reviewerName, setReviewerName] = useState('Studio QA');

  // Reset file selections and transient errors when switching products
  useEffect(() => {
    setSelectedFile(null);
    setSelectedImageFile(null);
    setFileInputKey((k) => k + 1);
    setImageInputKey((k) => k + 1);
    setAssetVariantId('');
    setImageVariantId('');
    setError(null);
    setImageError(null);
  }, [product.id]);

  const previewGlb =
    product.assets.find(
      (asset) =>
        asset.format === 'glb' &&
        asset.status === 'ready' &&
        asset.stage === 'ar_ready',
    ) ??
    product.assets.find(
      (asset) => asset.format === 'glb' && asset.status === 'ready',
    );
  const glbPreviewUrl = previewGlb?.url
    ? resolveStudioAssetUrl(previewGlb.url)
    : undefined;

  const latestPersistedAssetWithInspection = product.assets.find(
    (a) => a.inspection !== undefined,
  );
  const activeInspection =
    persistedInspections[product.id] ??
    latestPersistedAssetWithInspection?.inspection ??
    null;

  const modelUploadUnavailable = !capabilities.supportsModelUpload;
  const maxBytes = capabilities.maxPublicAssetMb * 1024 * 1024;
  const isModelUploadBlocked =
    modelUploadUnavailable || (format === 'blender_source' && !capabilities.supportsPrivateArchiveUpload);

  const handleAssetSubmit = async (event: FormEvent) => {
    event.preventDefault();
    if (!selectedFile) {
      setError('Select a .glb, .usdz, or .blend file before uploading.');
      return;
    }

    if (isModelUploadBlocked) {
      setError(
        `Private model staging is unavailable for "${capabilities.storageProvider}".`,
      );
      return;
    }

    if (format !== 'blender_source' && selectedFile.size > maxBytes) {
      setError(
        `Selected file (${formatBytes(selectedFile.size)}) exceeds the ${capabilities.maxPublicAssetMb} MB limit for ${capabilities.storageProvider}.`,
      );
      return;
    }

    setError(null);
    setIsUploading(true);
    try {
      await onUploadAsset({
        format,
        file: selectedFile,
        variantId: assetVariantId || undefined,
      });
      setSelectedFile(null);
      setFileInputKey((k) => k + 1);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Asset upload failed.');
    } finally {
      setIsUploading(false);
    }
  };

  const handleImageSubmit = async (event: FormEvent) => {
    event.preventDefault();
    if (!selectedImageFile) {
      setImageError('Select a raster studio image (JPG, PNG, or WebP).');
      return;
    }
    if (selectedImageFile.size > maxBytes) {
      setImageError(
        `Selected image (${formatBytes(selectedImageFile.size)}) exceeds ${capabilities.maxPublicAssetMb} MB.`,
      );
      return;
    }

    setImageError(null);
    setIsUploadingImage(true);
    try {
      await onUploadImage({
        role: imageRole,
        alt: imageAlt.trim() || `${product.name} ${imageRole} view`,
        file: selectedImageFile,
        variantId: imageVariantId || undefined,
      });
      setImageAlt('');
      setSelectedImageFile(null);
      setImageInputKey((k) => k + 1);
    } catch (err) {
      setImageError(
        err instanceof Error ? err.message : 'Image upload failed.',
      );
    } finally {
      setIsUploadingImage(false);
    }
  };

  const handleMoveImage = async (index: number, direction: -1 | 1) => {
    const targetIndex = index + direction;
    if (targetIndex < 0 || targetIndex >= product.images.length) return;
    const ids = product.images.map((img) => img.id);
    const [moved] = ids.splice(index, 1);
    if (!moved) return;
    ids.splice(targetIndex, 0, moved);
    setImageError(null);
    setImageActionBusyId(moved);
    try {
      await onReorderImages(ids);
    } catch (err) {
      setImageError(
        err instanceof Error ? err.message : 'Unable to reorder images.',
      );
    } finally {
      setImageActionBusyId(null);
    }
  };

  const variantNameMap = new Map(product.variants.map((v) => [v.id, v.name]));

  return (
    <div className="grid grid-cols-1 gap-8 lg:grid-cols-12">
      <div className="space-y-6 lg:col-span-5">
        {glbPreviewUrl && (previewProduct === product.id ? (
          <Suspense fallback={
            <div className="flex aspect-[4/3] items-center justify-center border border-stone-200 bg-[#F3F0EB]">
              <LoadingSpinner label="Loading studio 3D viewer..." />
            </div>
          }>
            <LazyStudioViewer
              glbUrl={glbPreviewUrl}
              adminToken={adminToken}
              alt={`${product.name} Studio 3D Preview`}
            />
          </Suspense>
        ) : (
          <Button variant="outline" onClick={() => setPreviewProduct(product.id)}>Preview 3D Export</Button>
        ))}

        <Surface className="p-5">
          <p className="text-xs font-medium uppercase tracking-[0.15em] text-stone-500">
            Target AR Dimensions
          </p>
          <div className="mt-3">
            <DimensionSpecList dimensions={product.dimensions} />
          </div>
        </Surface>

        <Surface className="p-5">
          <div className="flex items-center justify-between border-b border-stone-200 pb-3">
            <p className="text-xs font-medium uppercase tracking-[0.15em] text-stone-500">
              Studio Photography ({product.images.length})
            </p>
          </div>

          <form
            onSubmit={(e) => void handleImageSubmit(e)}
            className="mt-4 space-y-3"
          >
            <div className="grid grid-cols-2 gap-3">
              <select
                value={imageRole}
                onChange={(e) => setImageRole(e.target.value as ImageRole)}
                aria-label="Image role"
                className="h-9 border border-stone-300 bg-white px-2.5 text-xs"
              >
                <option value="primary">Primary (Replaces current primary)</option>
                <option value="gallery">Gallery</option>
                <option value="lifestyle">Lifestyle</option>
                <option value="thumbnail">Thumbnail</option>
              </select>
              <select
                value={imageVariantId}
                onChange={(e) => setImageVariantId(e.target.value)}
                aria-label="Target variant for image"
                className="h-9 border border-stone-300 bg-white px-2.5 text-xs"
              >
                <option value="">All finishes (shared)</option>
                {product.variants.map((v) => (
                  <option key={v.id} value={v.id}>
                    {v.name}
                  </option>
                ))}
              </select>
            </div>

            <input
              type="text"
              value={imageAlt}
              onChange={(e) => setImageAlt(e.target.value)}
              placeholder="Alt description..."
              className="h-9 w-full border border-stone-300 bg-white px-2.5 text-xs"
            />

            <input
              key={imageInputKey}
              type="file"
              accept="image/jpeg,image/png,image/webp"
              onChange={(e) =>
                setSelectedImageFile(e.target.files?.[0] ?? null)
              }
              className="block w-full border border-stone-300 bg-white px-2.5 py-1.5 text-xs text-stone-700"
            />

            {imageError ? (
              <p role="alert" className="text-xs text-red-800">
                {imageError}
              </p>
            ) : null}

            <Button
              type="submit"
              size="sm"
              variant="outline"
              disabled={isUploadingImage}
              className="w-full"
            >
              {isUploadingImage ? 'Decoding & Uploading...' : 'Upload Studio Image'}
            </Button>
          </form>

          <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2">
            {product.images.map((img, index) => {
              const busy = imageActionBusyId === img.id;
              return (
                <div
                  key={img.id}
                  className="border border-stone-200 bg-stone-50 p-2 text-[11px]"
                >
                  <ResponsiveImage
                    image={img}
                    resolvedUrl={resolveStudioAssetUrl(img.url)}
                    altFallback={img.alt}
                    aspectClassName="aspect-[4/3]"
                  />
                  <div className="mt-2 flex items-center justify-between gap-1">
                    <span className="font-medium uppercase tracking-[0.1em] text-stone-700">
                      {img.role}
                      {img.variantId
                        ? ` · ${variantNameMap.get(img.variantId) ?? 'Variant'}`
                        : ''}
                    </span>
                    <span className="tabular-nums text-stone-400">
                      {img.width}×{img.height}
                    </span>
                  </div>
                  <div className="mt-2 flex flex-wrap items-center justify-between gap-1 border-t border-stone-200 pt-2">
                    <div className="flex items-center gap-2">
                      {img.role !== 'primary' ? (
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => {
                            setImageError(null);
                            setImageActionBusyId(img.id);
                            void onUpdateImage(img.id, { role: 'primary' })
                              .catch((err) =>
                                setImageError(
                                  err instanceof Error
                                    ? err.message
                                    : 'Unable to promote image.',
                                ),
                              )
                              .finally(() => setImageActionBusyId(null));
                          }}
                          className="text-stone-700 underline hover:text-stone-950 cursor-pointer"
                        >
                          Make Primary
                        </button>
                      ) : null}
                      {index > 0 ? (
                        <button
                          type="button"
                          disabled={busy}
                          aria-label="Move image earlier"
                          onClick={() => void handleMoveImage(index, -1)}
                          className="text-stone-500 hover:text-stone-900 cursor-pointer"
                        >
                          ↑
                        </button>
                      ) : null}
                      {index < product.images.length - 1 ? (
                        <button
                          type="button"
                          disabled={busy}
                          aria-label="Move image later"
                          onClick={() => void handleMoveImage(index, 1)}
                          className="text-stone-500 hover:text-stone-900 cursor-pointer"
                        >
                          ↓
                        </button>
                      ) : null}
                    </div>
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => {
                        setImageError(null);
                        setImageActionBusyId(img.id);
                        void onDeleteImage(img.id)
                          .catch((err) =>
                            setImageError(
                              err instanceof Error
                                ? err.message
                                : 'Unable to remove image.',
                            ),
                          )
                          .finally(() => setImageActionBusyId(null));
                      }}
                      className="text-stone-400 hover:text-red-700 cursor-pointer"
                    >
                      Remove
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </Surface>
      </div>

      <div className="space-y-6 lg:col-span-7">
        <Surface className="p-6">
          <div className="flex flex-wrap items-start justify-between gap-3 border-b border-stone-200 pb-4">
            <div>
              <p className="text-xs font-medium uppercase tracking-[0.15em] text-stone-500">
                Tripo AI → Blender → Staged Inspection → AR Release
              </p>
              <h2 className="mt-1 font-serif text-2xl text-stone-900">
                {product.name}
              </h2>
            </div>
            <Badge tone="subtle">
              {capabilities.storageProvider} · max{' '}
              {capabilities.maxPublicAssetMb} MB
            </Badge>
          </div>

          <form
            onSubmit={(e) => void handleAssetSubmit(e)}
            className="mt-5 space-y-4"
          >
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
              <label className="block space-y-1 text-xs">
                <span className="uppercase tracking-[0.12em] text-stone-500">
                  Asset Format
                </span>
                <select
                  value={format}
                  onChange={(e) => setFormat(e.target.value as AssetFormat)}
                  className="h-10 w-full border border-stone-300 bg-white px-3 text-sm"
                >
                  <option value="glb">GLB (Web &amp; Android)</option>
                  <option value="usdz">USDZ (iOS Quick Look)</option>
                  <option
                    value="blender_source"
                    disabled={!capabilities.supportsPrivateArchiveUpload}
                  >
                    {capabilities.supportsPrivateArchiveUpload
                      ? 'Blender Source (.blend · Private)'
                      : 'Blender Source (.blend · Local/R2 Only)'}
                  </option>
                </select>
              </label>

              <label className="block space-y-1 text-xs">
                <span className="uppercase tracking-[0.12em] text-stone-500">
                  Target Finish
                </span>
                <select
                  value={assetVariantId}
                  onChange={(e) => setAssetVariantId(e.target.value)}
                  className="h-10 w-full border border-stone-300 bg-white px-3 text-sm"
                >
                  <option value="">Base geometry (all finishes)</option>
                  {product.variants.map((v) => (
                    <option key={v.id} value={v.id}>
                      {v.name}
                    </option>
                  ))}
                </select>
              </label>

              <label className="block space-y-1 text-xs">
                <span className="uppercase tracking-[0.12em] text-stone-500">
                  File
                </span>
                <input
                  key={fileInputKey}
                  type="file"
                  accept={
                    format === 'glb'
                      ? '.glb'
                      : format === 'usdz'
                        ? '.usdz'
                        : '.blend,.fbx'
                  }
                  onChange={(e) =>
                    setSelectedFile(e.target.files?.[0] ?? null)
                  }
                  className="block w-full border border-stone-300 bg-white px-3 py-2 text-xs text-stone-700"
                />
              </label>
            </div>

            {error ? (
              <div
                role="alert"
                className="border border-red-300 bg-red-50 px-4 py-3 text-sm text-red-900"
              >
                {error}
              </div>
            ) : null}

            <div className="flex flex-wrap items-center justify-between gap-4">
              <p className="text-xs text-stone-500">
                {format === 'blender_source'
                  ? 'Stored in private archive; never exposed to storefront APIs.'
                  : `Uploaded as staged export pending QA approval. Validated for world-space scale, floor origin, and <= ${capabilities.maxPublicAssetMb} MB.`}
              </p>
              <Button
                type="submit"
                disabled={isUploading || isModelUploadBlocked}
              >
                {isUploading ? 'Inspecting & Staging...' : 'Validate & Stage'}
              </Button>
            </div>
          </form>

          {activeInspection ? (
            <div className="mt-6 border border-stone-200 bg-stone-50 p-4 text-xs">
              <div className="flex items-center justify-between">
                <span className="font-medium uppercase tracking-[0.12em] text-stone-700">
                  Inspection Report ({activeInspection.format})
                </span>
                <Badge tone={activeInspection.valid ? 'accent' : 'neutral'}>
                  {activeInspection.valid ? 'Passed' : 'Failed'}
                </Badge>
              </div>
              {activeInspection.glbMetrics ? (
                <div className="mt-3 grid grid-cols-2 gap-2 text-stone-600 sm:grid-cols-3">
                  <span>Meshes: {activeInspection.glbMetrics.meshCount}</span>
                  <span>
                    Triangles:{' '}
                    {activeInspection.glbMetrics.triangleCount.toLocaleString()}
                  </span>
                  <span>Textures: {activeInspection.glbMetrics.textureCount}</span>
                  <span>
                    Draco:{' '}
                    {activeInspection.glbMetrics.usesDracoCompression
                      ? 'Yes'
                      : 'No'}
                  </span>
                  {activeInspection.glbMetrics.minYOffsetMeters !== undefined ? (
                    <span>
                      Floor Y:{' '}
                      {activeInspection.glbMetrics.minYOffsetMeters.toFixed(3)} m
                    </span>
                  ) : null}
                  {activeInspection.glbMetrics.boundingBox ? (
                    <span>
                      Bounds ({activeInspection.glbMetrics.boundsSpace ?? 'local'}):{' '}
                      {activeInspection.glbMetrics.boundingBox.width.toFixed(2)}×
                      {activeInspection.glbMetrics.boundingBox.depth.toFixed(2)}×
                      {activeInspection.glbMetrics.boundingBox.height.toFixed(2)}m
                    </span>
                  ) : null}
                </div>
              ) : null}
              {activeInspection.usdzMetrics ? (
                <div className="mt-3 grid grid-cols-2 gap-2 text-stone-600 sm:grid-cols-3">
                  <span>
                    Root USD: {activeInspection.usdzMetrics.rootUsdFilename ?? '—'}
                  </span>
                  <span>
                    Entries: {activeInspection.usdzMetrics.entryCount ?? '—'}
                  </span>
                  <span>
                    64-byte aligned:{' '}
                    {activeInspection.usdzMetrics.isAligned64Byte ? 'Yes' : 'No'}
                  </span>
                </div>
              ) : null}
              {activeInspection.warnings.length > 0 ? (
                <ul className="mt-3 list-disc space-y-1 pl-4 text-amber-800">
                  {activeInspection.warnings.map((warning) => (
                    <li key={warning}>{warning}</li>
                  ))}
                </ul>
              ) : null}
            </div>
          ) : null}
        </Surface>

        <Surface className="p-6">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <p className="text-xs font-medium uppercase tracking-[0.15em] text-stone-500">
              Asset Revisions &amp; AR Approval
            </p>
            <label className="flex items-center gap-2 text-xs text-stone-600">
              <span>Reviewer:</span>
              <input
                value={reviewerName}
                onChange={(e) => setReviewerName(e.target.value)}
                className="h-7 w-32 border border-stone-300 bg-white px-2 text-xs"
              />
            </label>
            <label className="block text-sm">
              Release ID (same ID for matching GLB and USDZ exports)
              <input className="block border border-stone-300 p-2" value={releaseId} onChange={event => setReleaseId(event.target.value)} />
            </label>
          </div>
          <div className="mt-4 divide-y divide-stone-200 border-t border-stone-200 text-xs">
            {product.assets.length === 0 ? (
              <p className="py-6 text-stone-500">
                No 3D assets uploaded yet for this piece.
              </p>
            ) : (
              product.assets.map((asset) => {
                const busy = assetActionBusyId === asset.id;
                const canApprove =
                  asset.format !== 'blender_source' &&
                  asset.status === 'ready' &&
                  asset.stage !== 'ar_ready';
                return (
                  <div
                    key={asset.id}
                    className="flex flex-wrap items-center justify-between gap-3 py-3"
                  >
                    <div>
                      <p className="font-medium text-stone-900">
                        {asset.format.toUpperCase()} · v{asset.version}
                        {asset.variantId
                          ? ` (${variantNameMap.get(asset.variantId) ?? 'Variant'})`
                          : ' (Base)'}
                      </p>
                      <p className="text-stone-500">{asset.storageKey}</p>
                      {asset.releaseId && <span className="text-xs text-stone-500">Release {asset.releaseId}</span>}
                      {asset.isPublic && asset.stage === 'ar_ready' && !asset.releaseId && (
                        <span className="text-xs text-amber-700">Legacy export · review and upload to a release</span>
                      )}
                      {asset.reviewedBy ? (
                        <p className="text-[11px] text-stone-400">
                          Reviewed by {asset.reviewedBy}
                        </p>
                      ) : null}
                    </div>
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="tabular-nums text-stone-500">
                        {formatBytes(asset.fileSizeBytes)}
                      </span>
                      <Badge
                        tone={
                          asset.stage === 'ar_ready' && asset.isPublic
                            ? 'accent'
                            : 'subtle'
                        }
                      >
                        {asset.stage === 'ar_ready' && asset.isPublic
                          ? 'AR Approved'
                          : asset.isPublic
                            ? 'Public'
                            : asset.format === 'blender_source'
                              ? 'Private'
                              : 'Staged'}
                      </Badge>
                      <Badge
                        tone={asset.status === 'ready' ? 'accent' : 'subtle'}
                      >
                        {asset.status}
                      </Badge>

                      {canApprove ? (
                        <Button
                          variant="outline"
                          size="sm"
                          disabled={busy}
                          onClick={() => {
                            setError(null);
                            setAssetActionBusyId(asset.id);
                            void onApproveAsset(asset.id, {
                              approved: true,
                              releaseId: releaseId.trim() || undefined,
                              reviewedBy: reviewerName.trim() || 'Studio QA',
                            })
                              .catch((err) =>
                                setError(
                                  err instanceof Error
                                    ? err.message
                                    : 'Approval failed.',
                                ),
                              )
                              .finally(() => setAssetActionBusyId(null));
                          }}
                        >
                          {busy ? 'Approving...' : 'Approve for AR'}
                        </Button>
                      ) : null}

                      {asset.status !== 'deprecated' ? (
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => {
                            setError(null);
                            setAssetActionBusyId(asset.id);
                            void onDeleteAsset(asset.id)
                              .catch((err) =>
                                setError(
                                  err instanceof Error
                                    ? err.message
                                    : 'Unable to retire asset.',
                                ),
                              )
                              .finally(() => setAssetActionBusyId(null));
                          }}
                          className="text-stone-400 hover:text-red-700 cursor-pointer"
                        >
                          Retire
                        </button>
                      ) : null}
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </Surface>
      </div>
    </div>
  );
}
