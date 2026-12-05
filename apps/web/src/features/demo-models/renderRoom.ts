import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { floorDrag, pinchScale } from './roomGestures';

export async function renderRoom(session: XRSession, surface: HTMLElement, url: string,
  allowResize: boolean, signal: AbortSignal, status: (message: string) => void) {
  signal.throwIfAborted();
  const renderer = new THREE.WebGLRenderer({ alpha: true, antialias: false });
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera();
  const furniture = new THREE.Group();
  const touchPoints = new Map<number, THREE.Vector2>();
  const floor = new THREE.Vector3();
  let placed = false;
  let validFloor = false;
  function disposeModel(root: THREE.Object3D) {
    root.traverse(node => {
      if (!(node instanceof THREE.Mesh)) return;
      const mesh = node as THREE.Mesh;
      mesh.geometry.dispose();
      for (const material of [mesh.material].flat()) {
        for (const property of Object.values(material)) {
          if (property instanceof THREE.Texture) property.dispose();
        }
        material.dispose();
      }
    });
  }
  signal.addEventListener('abort', () => {
    renderer.setAnimationLoop(null);
    disposeModel(scene);
    renderer.domElement.remove();
    renderer.dispose();
  }, { once: true });
  surface.append(renderer.domElement);
  renderer.xr.enabled = true;
  renderer.xr.setReferenceSpaceType('local');
  await renderer.xr.setSession(session);
  signal.throwIfAborted();
  const viewer = await session.requestReferenceSpace('viewer');
  const hits = await session.requestHitTestSource?.({ space: viewer });
  signal.throwIfAborted();
  if (!hits) throw new Error('Floor tracking unavailable');
  const response = await fetch(url, { signal });
  if (!response.ok) throw new Error('Model download failed');
  const bytes = await response.arrayBuffer();
  signal.throwIfAborted();
  const { scene: model } = await new GLTFLoader().parseAsync(bytes, new URL('.', response.url).href);
  if (signal.aborted) {
    disposeModel(model);
    return;
  }
  const bounds = new THREE.Box3().setFromObject(model);
  const center = bounds.getCenter(new THREE.Vector3());
  model.position.sub(new THREE.Vector3(center.x, bounds.min.y, center.z));
  furniture.add(model);
  const size = bounds.getSize(new THREE.Vector3());
  const footprintLabel = `${Math.round(size.x * 100)} cm wide × ${Math.round(size.z * 100)} cm deep`;
  if (!allowResize) {
    // Draw the border inside the calibrated bounds so its outer edge marks the footprint.
    const x = size.x / 2;
    const z = size.z / 2;
    const inset = Math.min(0.012, x / 2, z / 2);
    const frame = new THREE.Shape();
    frame.moveTo(-x, -z).lineTo(-x, z).lineTo(x, z).lineTo(x, -z).closePath();
    const hole = new THREE.Path();
    hole.moveTo(-x + inset, -z + inset).lineTo(x - inset, -z + inset)
      .lineTo(x - inset, z - inset).lineTo(-x + inset, z - inset).closePath();
    frame.holes.push(hole);
    const outline = new THREE.Mesh(new THREE.ShapeGeometry(frame),
      new THREE.MeshBasicMaterial({ color: 0x00e5b0 }));
    outline.rotation.x = -Math.PI / 2;
    outline.position.y = 0.003;
    furniture.add(outline);
  }
  scene.add(furniture, new THREE.HemisphereLight(0xffffff, 0xbab2a6, 2));
  const light = new THREE.DirectionalLight(0xffffff, 2);
  light.position.set(2, 5, 3);
  scene.add(light);
  furniture.visible = false;
  status('Aim at a clear patch of floor and move your phone slowly.');
  renderer.setAnimationLoop((_, frame) => {
    const space = renderer.xr.getReferenceSpace();
    if (!placed && frame && space) {
      const pose = frame.getHitTestResults(hits)[0]?.getPose(space);
      const matrix = pose?.transform.matrix;
      const nextValid = Boolean(matrix && matrix[5]! > 0.9);
      if (nextValid !== validFloor) status(nextValid ? (allowResize ? 'Tap to place here.' : footprintLabel + '. Tap to place here.') : 'Aim at a clear patch of floor.');
      validFloor = nextValid;
      furniture.visible = validFloor;
      if (validFloor && matrix) {
        floor.fromArray(matrix, 12);
        furniture.position.copy(floor);
      }
    }
    renderer.render(scene, camera);
  });
  const options = { signal };
  surface.addEventListener('pointerdown', event => {
    if (!placed) {
      if (!validFloor) return;
      placed = true;
      status(allowResize ? 'Drag to move. Pinch with two fingers to resize.' : footprintLabel + '. Actual size locked. Drag to move.');
    }
    surface.setPointerCapture(event.pointerId);
    touchPoints.set(event.pointerId, new THREE.Vector2(event.clientX, event.clientY));
  }, options);
  surface.addEventListener('pointermove', event => {
    const last = touchPoints.get(event.pointerId);
    if (!last) return;
    const current = new THREE.Vector2(event.clientX, event.clientY);
    if (touchPoints.size === 1) {
      const cam = renderer.xr.getCamera().cameras[0];
      if (cam) {
        const m = cam.matrixWorld.elements;
        const distance = Math.max(0.35, Math.min(4, Math.hypot(m[12] - furniture.position.x, m[14] - furniture.position.z)));
        const sensitivity = 2 * distance / (cam.projectionMatrix.elements[5] * Math.max(1, surface.clientHeight));
        const delta = floorDrag(current.x - last.x, current.y - last.y, sensitivity, Math.atan2(-m[2], m[0]));
        furniture.position.x += delta.x;
        furniture.position.z += delta.z;
      }
    } else if (touchPoints.size === 2 && allowResize) {
      const other = [...touchPoints.values()].find(point => point !== last)!;
      furniture.scale.setScalar(pinchScale(furniture.scale.x, last.distanceTo(other), current.distanceTo(other)));
    }
    last.copy(current);
  }, options);
  const remove = (event: PointerEvent) => touchPoints.delete(event.pointerId);
  surface.addEventListener('pointerup', remove, options);
  surface.addEventListener('pointercancel', remove, options);
  surface.addEventListener('lostpointercapture', remove, options);
}
