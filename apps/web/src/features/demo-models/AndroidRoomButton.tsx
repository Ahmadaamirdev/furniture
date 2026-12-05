import { useEffect, useRef, useState } from 'react';

interface Props {
  url: string;
  nativeUrl: string;
  allowResize: boolean;
  measurements?: string;
}

export function AndroidRoomButton({ url, nativeUrl, allowResize, measurements }: Props) {
  const [supported, setSupported] = useState(false);
  const [presenting, setPresenting] = useState(false);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const [problem, setProblem] = useState('');
  const overlay = useRef<HTMLDivElement>(null);
  const surface = useRef<HTMLDivElement>(null);
  const attempt = useRef<AbortController | null>(null);
  const sessionRef = useRef<XRSession | null>(null);

  useEffect(() => {
    let active = true;
    navigator.xr?.isSessionSupported('immersive-ar').then(ok => {
      if (active) setSupported(ok);
    }).catch(() => {});
    return () => {
      active = false;
      attempt.current?.abort();
      void sessionRef.current?.end().catch(() => {});
    };
  }, []);

  async function start() {
    if (attempt.current || !overlay.current || !surface.current || !navigator.xr) return;
    const controller = new AbortController();
    attempt.current = controller;
    setBusy(true);
    setProblem('');
    setMessage('Opening room view…');
    let timer: number | undefined;
    let loading = false;
    function finish() {
      window.clearTimeout(timer);
      controller.abort();
      sessionRef.current = null;
      attempt.current = null;
      setBusy(false);
      setPresenting(false);
    }
    const offline = () => setMessage('Network disconnected. Reconnect to load the model.');
    try {
      // Request on the tap itself so Chrome can present its own permission sheet.
      const session = await navigator.xr.requestSession('immersive-ar', {
        requiredFeatures: ['hit-test', 'dom-overlay'], domOverlay: { root: overlay.current },
      });
      if (controller.signal.aborted) {
        await session.end();
        return;
      }
      sessionRef.current = session;
      setPresenting(true);
      session.addEventListener('end', finish, { once: true });
      setMessage('Loading model…');
      loading = true;
      const slow = () => setMessage('Loading is taking longer than usual. Your connection may be slow.');
      timer = window.setTimeout(() => navigator.onLine ? slow() : offline(), 6000);
      window.addEventListener('offline', () => { if (loading) offline(); }, { signal: controller.signal });
      window.addEventListener('online', () => { if (loading) setMessage('Connection restored. Loading model…'); }, { signal: controller.signal });
      if (!navigator.onLine) offline();
      const { renderRoom } = await import('./renderRoom');
      controller.signal.throwIfAborted();
      await renderRoom(session, surface.current, url, allowResize, controller.signal, text => {
        loading = false;
        window.clearTimeout(timer);
        setMessage(text);
      }, measurements);
    } catch (error) {
      if (controller.signal.aborted) return;
      const denied = error instanceof DOMException && ['NotAllowedError', 'SecurityError'].includes(error.name);
      setProblem(denied ? 'AR access was declined or blocked. Tap again to request access. If Chrome has blocked this site, allow AR in site settings.'
        : !navigator.onLine ? 'Network disconnected. Reconnect and try again.'
        : loading ? 'Room view could not load. Check your connection and try again, or open Android AR.'
        : 'Browser room view is unavailable. Try Android AR.');
      if (sessionRef.current) await sessionRef.current.end().catch(() => {});
      if (!controller.signal.aborted) finish();
    }
  }

  const buttonClass = 'inline-flex min-h-11 items-center bg-stone-900 px-4 text-sm text-white';
  return <>
    {supported ? <button type="button" disabled={busy} className={buttonClass} onClick={() => void start()}>
      {busy ? 'Opening room view…' : 'View in your room'}
    </button> : <a className={buttonClass} href={nativeUrl}>View in your room</a>}
    {problem && <p role="alert" className="w-full text-sm">{problem}{' '}
      <a className="underline" href={nativeUrl}>Open Android AR</a></p>}
    <div ref={overlay} hidden={!presenting} className="fixed inset-0 z-50 bg-transparent">
      <div ref={surface} className="absolute inset-0 touch-none" />
      <div className="pointer-events-none absolute inset-x-4 bottom-8 space-y-1 bg-black/75 p-3 text-center text-sm text-white">
        {measurements && <p className="font-medium">{measurements}</p>}
        <p role="status">{message}</p>
      </div>
      <button type="button" className="absolute right-4 top-6 bg-black/75 px-4 py-3 text-white"
        onClick={() => void sessionRef.current?.end().catch(() => {})}>Exit AR</button>
    </div>
  </>;
}
