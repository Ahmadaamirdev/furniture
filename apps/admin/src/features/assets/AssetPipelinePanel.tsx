import { useState, type FormEvent } from 'react';
import type { AssetFormat, Product } from '@furniture/types';
import { Badge, Button, DimensionSpecList, Surface } from '@furniture/ui';
import { StudioViewer } from '../../components/StudioViewer';
import {
  resolveStudioAssetUrl,
  type AssetInspectionSummary,
  type StudioCapabilities,
} from '../../lib/apiClient';

export interface AssetPipelinePanelProps {
  readonly product: Product;
  readonly capabilities: StudioCapabilities;
  readonly onUploadAsset: (payload: {
    readonly format: AssetFormat;
    readonly file: File;
  }) => Promise<AssetInspectionSummary>;
}

function formatBytes(bytes: number): string {
  if (bytes === 0) return '—';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export function AssetPipelinePanel({
  product,
  capabilities,
  onUploadAsset,
}: AssetPipelinePanelProps) {
  const [format, setFormat] = useState<AssetFormat>('glb');
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [isUploading, setIsUploading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [lastInspection, setLastInspection] =
    useState<AssetInspectionSummary | null>(null);

  const activeGlb = product.assets.find(
    (asset) => asset.format === 'glb' && asset.status === 'ready',
  );
  const glbPreviewUrl = activeGlb
    ? resolveStudioAssetUrl(activeGlb.url)
    : undefined;

  const maxBytes = capabilities.maxPublicAssetMb * 1024 * 1024;
  const isBlenderBlocked =
    format === 'blender_source' && !capabilities.supportsPrivateArchiveUpload;

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault();
    if (!selectedFile) {
      setError('Select a .glb, .usdz, or .blend file before uploading.');
      return;
    }

    if (isBlenderBlocked) {
      setError(
        `Private .blend uploads are disabled when storageProvider="${capabilities.storageProvider}". Keep .blend masters locally or switch to R2 / Neon Object Storage.`,
      );
      return;
    }

    if (format !== 'blender_source' && selectedFile.size > maxBytes) {
      setError(
        `Selected file (${formatBytes(selectedFile.size)}) exceeds the ${capabilities.maxPublicAssetMb} MB limit for ${capabilities.storageProvider}. Optimize with Draco compression and 1K/2K textures in Blender before uploading.`,
      );
      return;
    }

    setError(null);
    setIsUploading(true);
    try {
      const inspection = await onUploadAsset({ format, file: selectedFile });
      setLastInspection(inspection);
      setSelectedFile(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Asset upload failed.');
    } finally {
      setIsUploading(false);
    }
  };

  return (
    <div className="grid grid-cols-1 gap-8 lg:grid-cols-12">
      <div className="space-y-6 lg:col-span-5">
        <StudioViewer
          glbUrl={glbPreviewUrl}
          alt={`${product.name} Studio 3D Preview`}
        />

        <Surface className="p-5">
          <p className="text-xs font-medium uppercase tracking-[0.15em] text-stone-500">
            Target AR Dimensions
          </p>
          <div className="mt-3">
            <DimensionSpecList dimensions={product.dimensions} />
          </div>
        </Surface>
      </div>

      <div className="space-y-6 lg:col-span-7">
        <Surface className="p-6">
          <div className="flex flex-wrap items-start justify-between gap-3 border-b border-stone-200 pb-4">
            <div>
              <p className="text-xs font-medium uppercase tracking-[0.15em] text-stone-500">
                Tripo AI → Blender → Web/AR Upload
              </p>
              <h2 className="mt-1 font-serif text-2xl text-stone-900">
                {product.name}
              </h2>
            </div>
            <Badge tone="subtle">
              {capabilities.storageProvider} · max {capabilities.maxPublicAssetMb} MB
            </Badge>
          </div>

          <form
            onSubmit={(e) => void handleSubmit(e)}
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
                  <option value="glb">GLB (Public Web &amp; Android)</option>
                  <option value="usdz">USDZ (Public iOS Quick Look)</option>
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

              <label className="block space-y-1 text-xs sm:col-span-2">
                <span className="uppercase tracking-[0.12em] text-stone-500">
                  File
                </span>
                <input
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

            <div className="flex items-center justify-between gap-4">
              <p className="text-xs text-stone-500">
                {format === 'blender_source'
                  ? 'Stored in private archive; never exposed to storefront APIs.'
                  : `Validated for binary integrity, 1:1 AR scale, and <= ${capabilities.maxPublicAssetMb} MB (${capabilities.storageProvider}).`}
              </p>
              <Button
                type="submit"
                disabled={isUploading || isBlenderBlocked}
              >
                {isUploading ? 'Inspecting & Uploading...' : 'Validate & Upload'}
              </Button>
            </div>
          </form>

          {lastInspection ? (
            <div className="mt-6 border border-stone-200 bg-stone-50 p-4 text-xs">
              <div className="flex items-center justify-between">
                <span className="font-medium uppercase tracking-[0.12em] text-stone-700">
                  Last Inspection Report ({lastInspection.format})
                </span>
                <Badge tone={lastInspection.valid ? 'accent' : 'neutral'}>
                  {lastInspection.valid ? 'Passed' : 'Failed'}
                </Badge>
              </div>
              {lastInspection.glbMetrics ? (
                <div className="mt-3 grid grid-cols-2 gap-2 text-stone-600 sm:grid-cols-4">
                  <span>Meshes: {lastInspection.glbMetrics.meshCount}</span>
                  <span>
                    Triangles:{' '}
                    {lastInspection.glbMetrics.triangleCount.toLocaleString()}
                  </span>
                  <span>
                    Materials: {lastInspection.glbMetrics.materialCount}
                  </span>
                  {lastInspection.glbMetrics.boundingBox ? (
                    <span>
                      Bounds:{' '}
                      {lastInspection.glbMetrics.boundingBox.width.toFixed(2)}×
                      {lastInspection.glbMetrics.boundingBox.depth.toFixed(2)}×
                      {lastInspection.glbMetrics.boundingBox.height.toFixed(2)}m
                    </span>
                  ) : null}
                </div>
              ) : null}
              {lastInspection.warnings.length > 0 ? (
                <ul className="mt-3 list-disc space-y-1 pl-4 text-amber-800">
                  {lastInspection.warnings.map((warning) => (
                    <li key={warning}>{warning}</li>
                  ))}
                </ul>
              ) : null}
            </div>
          ) : null}
        </Surface>

        <Surface className="p-6">
          <p className="text-xs font-medium uppercase tracking-[0.15em] text-stone-500">
            Registered Asset Versions
          </p>
          <div className="mt-4 divide-y divide-stone-200 border-t border-stone-200 text-xs">
            {product.assets.length === 0 ? (
              <p className="py-6 text-stone-500">
                No 3D assets uploaded yet for this piece.
              </p>
            ) : (
              product.assets.map((asset) => (
                <div
                  key={asset.id}
                  className="flex flex-wrap items-center justify-between gap-3 py-3"
                >
                  <div>
                    <p className="font-medium text-stone-900">
                      {asset.format.toUpperCase()} · v{asset.version}
                    </p>
                    <p className="text-stone-500">{asset.storageKey}</p>
                  </div>
                  <div className="flex items-center gap-3">
                    <span className="tabular-nums text-stone-500">
                      {formatBytes(asset.fileSizeBytes)}
                    </span>
                    <Badge tone={asset.isPublic ? 'neutral' : 'subtle'}>
                      {asset.isPublic ? 'Public' : 'Private Archive'}
                    </Badge>
                    <Badge
                      tone={asset.status === 'ready' ? 'accent' : 'subtle'}
                    >
                      {asset.status}
                    </Badge>
                  </div>
                </div>
              ))
            )}
          </div>
        </Surface>
      </div>
    </div>
  );
}
