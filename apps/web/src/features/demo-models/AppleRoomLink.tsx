import { useEffect, useState } from 'react';
import type { DemoModel } from './DemoModelGallery';

export function AppleRoomLink({ model, allowResize }: { model: DemoModel; allowResize: boolean }) {
  const [url, setUrl] = useState('');
  const [message, setMessage] = useState('Preparing room view…');
  const [failed, setFailed] = useState(false);
  const [retry, setRetry] = useState(0);
  useEffect(() => {
    const controller = new AbortController();
    let objectUrl = '';
    const offline = () => setMessage('Network disconnected. Reconnect to load the model.');
    setMessage('Preparing room view…');
    setFailed(false);
    setUrl('');
    if (!navigator.onLine) offline();
    window.addEventListener('offline', offline, { signal: controller.signal });
    const timer = window.setTimeout(() => navigator.onLine
      ? setMessage('The model is still loading. Your connection may be slow.') : offline(), 6000);
    async function prepare() {
      try {
        const response = await fetch(model.usdzUrl, { signal: controller.signal });
        if (!response.ok) throw new Error('USDZ unavailable');
        const blob = await response.blob();
        if (controller.signal.aborted) return;
        objectUrl = URL.createObjectURL(blob.slice(0, blob.size, 'model/vnd.usdz+zip'));
        setUrl(objectUrl);
      } catch {
        if (controller.signal.aborted) return;
        setFailed(true);
        setMessage(navigator.onLine ? 'Model download failed. Check your connection and try again.' : 'Network disconnected. Reconnect and try again.');
      } finally {
        clearTimeout(timer);
      }
    }
    void prepare();
    return () => {
      controller.abort();
      clearTimeout(timer);
      if (objectUrl) URL.revokeObjectURL(objectUrl);
    };
  }, [model.usdzUrl, retry]);
  return url ? <a rel="ar" href={allowResize ? url : url + '#allowsContentScaling=0'} aria-label="View in your room"
    className="inline-flex min-h-11 items-center bg-stone-900 px-4 text-sm text-white after:content-[attr(aria-label)]">
    <img alt="" src={model.posterUrl} width="1" height="1" />
  </a> : <div role="status" className="self-center text-sm">{message}{' '}
    {failed && <button className="underline" type="button" onClick={() => setRetry(value => value + 1)}>Retry download</button>}
  </div>;
}
