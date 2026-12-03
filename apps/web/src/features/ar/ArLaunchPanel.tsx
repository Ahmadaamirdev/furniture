import type { ProductViewerSources } from '@furniture/types';
import { Surface } from '@furniture/ui';
import { useArCapabilities } from './useArCapabilities';

export interface ArLaunchPanelProps {
  readonly sources: ProductViewerSources;
  readonly arScaleLocked?: boolean;
}

export function ArLaunchPanel({
  sources,
  arScaleLocked = true,
}: ArLaunchPanelProps) {
  const capabilities = useArCapabilities();
  const hasGlb = Boolean(sources.glbUrl);
  const hasUsdz = Boolean(sources.usdzUrl);

  const platformHint = capabilities.supportsArQuickLook
    ? 'iOS AR Quick Look ready via USDZ.'
    : capabilities.supportsSceneViewer
      ? 'Android Scene Viewer / WebXR ready via GLB.'
      : 'Open this page on iOS Safari or Android Chrome to place at 1:1 scale in your room.';

  return (
    <Surface className="p-5">
      <div className="flex items-start justify-between gap-4">
        <div>
          <p className="text-xs font-medium uppercase tracking-[0.16em] text-stone-500">
            Spatial Placement
          </p>
          <h3 className="mt-1 font-serif text-lg text-stone-900">
            View in Your Room (1:1 Scale)
          </h3>
        </div>
        {arScaleLocked ? (
          <span className="border border-stone-200 bg-stone-50 px-2 py-1 text-[10px] font-medium uppercase tracking-[0.12em] text-stone-600">
            Scale Locked
          </span>
        ) : null}
      </div>

      <p className="mt-2.5 text-sm leading-relaxed text-stone-600">
        {platformHint}
      </p>

      <div className="mt-4 grid grid-cols-2 gap-3 border-t border-stone-200 pt-4 text-xs">
        <div>
          <p className="uppercase tracking-[0.12em] text-stone-400">
            Web &amp; Android (GLB)
          </p>
          <p className="mt-1 font-medium text-stone-800">
            {hasGlb ? 'Ready' : 'Pending Optimization'}
          </p>
        </div>
        <div>
          <p className="uppercase tracking-[0.12em] text-stone-400">
            iOS Quick Look (USDZ)
          </p>
          <p className="mt-1 font-medium text-stone-800">
            {hasUsdz ? 'Ready' : 'Pending Export'}
          </p>
        </div>
      </div>
    </Surface>
  );
}
