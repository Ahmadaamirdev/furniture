/** An ignored Android intent can leave the page visible without visiting its fallback URL. */
export function watchNativeLaunch(page: Window, doc: Document, unavailable: () => void) {
  function cancel() {
    page.clearTimeout(timer);
    page.removeEventListener('pagehide', cancel);
    page.removeEventListener('hashchange', cancel);
    doc.removeEventListener('visibilitychange', visibilityChanged);
  }
  function visibilityChanged() {
    if (doc.hidden) cancel();
  }
  const timer = page.setTimeout(() => {
    cancel();
    if (doc.visibilityState === 'visible') unavailable();
  }, 3500);
  page.addEventListener('pagehide', cancel);
  page.addEventListener('hashchange', cancel);
  doc.addEventListener('visibilitychange', visibilityChanged);
  return cancel;
}
