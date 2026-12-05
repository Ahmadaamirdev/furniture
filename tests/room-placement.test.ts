import assert from 'node:assert/strict';
import test from 'node:test';
import { readFileSync } from 'node:fs';
import { Matrix4, PerspectiveCamera, type WebGLRenderer } from 'three';
import { renderRoom } from '../apps/web/src/features/demo-models/renderRoom';

void test('places the shipped sofa, handles touch through orientation changes and restarts floor marking', async t => {
  const bytes = readFileSync(new URL('../apps/web/public/assets/models/sample-sofa.glb', import.meta.url));
  const response = new Response(bytes);
  Object.defineProperty(response, 'url', { value: 'https://example.test/sample-sofa.glb' });
  t.mock.method(globalThis, 'fetch', () => Promise.resolve(response));
  let width = 360, height = 720;
  const surface = Object.assign(new EventTarget(), {
    setPointerCapture() {},
    getBoundingClientRect: () => ({ left: 0, top: 0, width, height }),
  });
  const camera = new PerspectiveCamera(60, width / height, 0.1, 50);
  camera.position.set(0, 1.55, 3);
  camera.lookAt(0, 0, 0);
  camera.updateMatrixWorld();
  let tick: ((time: number, frame: XRFrame) => void) | null = null;
  const renderer = {
    xr: { setReferenceSpaceType() {}, setSession() {}, getReferenceSpace: () => ({}),
      getCamera: () => ({cameras: [camera]}) },
    setClearColor() {}, render() {}, dispose() {}, domElement: { remove() {} },
    setAnimationLoop(loop: typeof tick) { tick = loop; },
  };
  const session = { requestReferenceSpace: () => Promise.resolve({}), requestHitTestSource: () => Promise.resolve({}) };
  const stop = new AbortController();
  let message = '';
  const reset = await renderRoom(session as unknown as XRSession, surface as unknown as HTMLElement,
    response.url, true, stop.signal, next => { message = next; }, () => renderer as unknown as WebGLRenderer);
  function touch(type: string, id: number, x: number, y: number) {
    surface.dispatchEvent(Object.assign(new Event(type), { pointerId: id, clientX: x, clientY: y }));
  }
  function mark(x: number, y: number, z: number) {
    const matrix = new Matrix4().makeTranslation(x,y,z).elements;
    tick!(0, {
      getHitTestResults: () => [{getPose: () => ({transform: {matrix}})}],
      getPose: () => ({emulatedPosition: false, transform: {position: {y: 0}}}),
      getViewerPose: () => ({transform: {position: {y: 1.55}}}),
    } as unknown as XRFrame);
    touch('pointerdown', 1, 180, 360);
    touch('pointerup', 1, 180, 360);
  }
  mark(-1.25, 0.75, -1);
  assert.match(message, /back-left/);
  mark(-1.25, 0, -1);
  mark(1.25, 0, -1);
  mark(1.25, 0, 1);
  assert.match(message, /210 × 90 × 85 cm.*left 20 cm free.*front 55 cm free/);
  for (const layout of [[360,720],[720,360]] as const) {
    [width,height] = layout;
    camera.aspect = width / height;
    camera.updateProjectionMatrix();
    const before = message;
    touch('pointerdown', 1, width/2, height/2);
    touch('pointermove', 1, width/2 + 20, height/2);
    touch('pointerup', 1, 0, 0);
    assert.notEqual(message, before);
  }
  touch('pointerdown', 1, 180, 180);
  touch('pointerdown', 2, 200, 180);
  touch('pointermove', 2, 180, 220);
  assert.match(message, /420 × 180 × 170 cm.*200%.*over/);
  reset!();
  assert.match(message, /back-left/);
  stop.abort();
});

void test('ignored native launch offers 3D and successful or cancelled launches clear the timer', async () => {
  const { watchNativeLaunch } = await import('../apps/web/src/features/demo-models/nativeLaunch');
  for (const outcome of ['ignored', 'hidden', 'pagehide', 'hashchange', 'unmount']) {
    let pending: (() => void) | undefined;
    const page = Object.assign(new EventTarget(), {
      setTimeout(fn: () => void) { pending = fn; return 1; },
      clearTimeout() { pending = undefined; },
    });
    const doc = Object.assign(new EventTarget(), { hidden: false, visibilityState: 'visible' });
    let notices = 0;
    const cancel = watchNativeLaunch(page as unknown as Window, doc as unknown as Document, () => notices++);
    if (outcome === 'hidden') {
      doc.hidden = true;
      doc.dispatchEvent(new Event('visibilitychange'));
    } else if (outcome === 'unmount') cancel();
    else if (outcome !== 'ignored') page.dispatchEvent(new Event(outcome));
    pending?.();
    assert.equal(notices, outcome === 'ignored' ? 1 : 0);
    assert.equal(pending, undefined);
  }
});
