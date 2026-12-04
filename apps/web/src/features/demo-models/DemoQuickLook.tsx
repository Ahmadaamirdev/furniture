import { useEffect, useRef, useState } from 'react';
import { Button } from '@furniture/ui';

type Preparation =
  | { status: 'idle' | 'preparing' | 'failed' }
  | { status: 'ready'; url: string };

export function DemoQuickLook({ modelUrl }: { readonly modelUrl: string }) {
  const [preparation, setPreparation] = useState<Preparation>({ status: 'idle' });
  const revision = useRef(0);
  const objectUrl = useRef<string | null>(null);

  useEffect(() => () => {
    revision.current++;
    if (objectUrl.current) URL.revokeObjectURL(objectUrl.current);
  }, []);

  async function prepare() {
    const current = ++revision.current;
    setPreparation({ status: 'preparing' });
    try {
      const { prepareQuickLook } = await import('./prepareQuickLook');
      const usdz = await prepareQuickLook(modelUrl);
      if (revision.current !== current) return;
      const url = URL.createObjectURL(usdz);
      objectUrl.current = url;
      setPreparation({ status: 'ready', url });
    } catch {
      if (revision.current === current) setPreparation({ status: 'failed' });
    }
  }

  return (
    <div className="space-y-2">
      {preparation.status === 'ready' ? (
        <a
          rel="ar"
          href={preparation.url}
          download="demo-model.usdz"
          aria-label="View in your space"
          className="inline-flex min-h-11 items-center justify-center gap-2 bg-stone-900 px-4 py-2 text-sm font-medium text-white after:content-[attr(aria-label)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-stone-900"
        >
          <img alt="" src="data:image/gif;base64,R0lGODlhAQABAAD/ACwAAAAAAQABAAACADs=" width="1" height="1" />
        </a>
      ) : (
        <Button disabled={preparation.status === 'preparing'} onClick={() => void prepare()}>
          {preparation.status === 'preparing'
            ? 'Preparing iPhone AR…'
            : preparation.status === 'failed' ? 'Retry iPhone AR' : 'Prepare iPhone AR'}
        </Button>
      )}
      {preparation.status === 'preparing' && (
        <p role="status" className="text-sm text-stone-600">Converting the model for Apple Quick Look.</p>
      )}
      {preparation.status === 'failed' && (
        <p role="alert" className="text-sm text-red-800">Quick Look preparation failed. Try again to open the camera preview.</p>
      )}
    </div>
  );
}
