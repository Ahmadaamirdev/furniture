import type { ProductViewerSources } from '@furniture/types';
import { Button, Surface } from '@furniture/ui';
import { publicConfig } from '../../lib/config';
import { useArCapabilities } from './useArCapabilities';

export function ArLaunchPanel({ sources, onOpenPreview, onPrepareAndroid }: {
  readonly sources: ProductViewerSources;
  readonly onOpenPreview: () => void;
  readonly onPrepareAndroid: () => void;
}) {
  const { supportsArQuickLook, supportsSceneViewer } = useArCapabilities();
  const canLaunchApple = publicConfig.enableAr && supportsArQuickLook && sources.usdzUrl;
  const canPrepareAndroid = publicConfig.enableAr && supportsSceneViewer && sources.androidArEligible;
  if (!sources.glbUrl && !canLaunchApple) return null;

  const quickLookUrl = canLaunchApple ? new URL(canLaunchApple, window.location.href) : undefined;
  if (quickLookUrl && sources.arScale === 'fixed') {
    const options = new URLSearchParams(quickLookUrl.hash.slice(1));
    options.set('allowsContentScaling', '0');
    quickLookUrl.hash = options.toString();
  }

  return (
    <Surface className="flex flex-wrap gap-3 p-5">
      {sources.glbUrl && <Button variant="outline" size="sm" onClick={onOpenPreview}>
        Inspect 3D Model
      </Button>}
      {canPrepareAndroid && <Button variant="primary" size="sm" onClick={onPrepareAndroid}>
        Prepare Android AR
      </Button>}
      {quickLookUrl && (
        <a
          rel="ar"
          href={quickLookUrl.href}
          aria-label="View in Your Room (iOS AR)"
          className="inline-flex h-10 items-center border border-stone-900 bg-stone-900 px-4 text-xs font-medium uppercase tracking-[0.14em] text-stone-50 after:content-[attr(aria-label)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-stone-900"
        >
          <img alt="" src="data:image/gif;base64,R0lGODlhAQABAAD/ACwAAAAAAQABAAACADs=" width="1" height="1" />
        </a>
      )}
    </Surface>
  );
}
