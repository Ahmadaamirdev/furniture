import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { floorDrag, pinchScale, twistYaw } from './roomGestures';

export async function renderRoom(session: XRSession, surface: HTMLElement, url: string,
  allowResize: boolean, signal: AbortSignal, status: (message: string) => void, measurements?: string) {
  signal.throwIfAborted();
  const renderer = new THREE.WebGLRenderer({ alpha: true, antialias: true });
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
  // The XR compositor displays the framebuffer. Keep the DOM overlay transparent for input.
  renderer.setClearColor(0x000000, 0);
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
  const marker = new THREE.Mesh(new THREE.RingGeometry(0.07, 0.084, 48),
    new THREE.MeshBasicMaterial({ color: 0xffffff }));
  marker.rotation.x = -Math.PI / 2;
  marker.visible = false;
  scene.add(marker);
  furniture.visible = false;
  status('Aim at a clear patch of floor and move your phone slowly.');
  renderer.setAnimationLoop((_, frame) => {
    const space = renderer.xr.getReferenceSpace();
    if (!placed && frame && space) {
      const pose = frame.getHitTestResults(hits)[0]?.getPose(space);
      const matrix = pose?.transform.matrix;
      const nextValid = Boolean(matrix && matrix[5]! > 0.9);
      if (nextValid !== validFloor) status(nextValid ? (allowResize || measurements ? 'Tap to place here.' : footprintLabel + '. Tap to place here.') : 'Aim at a clear patch of floor.');
      validFloor = nextValid;
      marker.visible = validFloor;
      if (validFloor && matrix) {
        floor.fromArray(matrix, 12);
        marker.position.copy(floor);
      }
    }
    renderer.render(scene, camera);
  });
  const options = { signal };
  const ray = new THREE.Raycaster();
  const plane = new THREE.Plane(new THREE.Vector3(0, 1, 0));
  const ndc = new THREE.Vector2();
  surface.addEventListener('beforexrselect', event => event.preventDefault(), options);
  surface.addEventListener('pointerdown', event => {
    if (touchPoints.size >= 2) return;
    if (!placed) {
      if (!validFloor) return;
      placed = true;
      marker.visible = false;
      furniture.position.copy(floor);
      const eye = renderer.xr.getCamera().cameras[0];
      if (eye) {
        const origin = new THREE.Vector3().setFromMatrixPosition(eye.matrixWorld);
        furniture.rotation.y = Math.atan2(origin.x - floor.x, origin.z - floor.z);
      }
      furniture.visible = true;
      const fixedSizeHint = 'Actual size locked. Drag to move. Twist to rotate.';
      status(allowResize ? 'Drag to move. Twist to rotate. Pinch to resize.'
        : measurements ? fixedSizeHint : footprintLabel + '. ' + fixedSizeHint);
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
        const rect = surface.getBoundingClientRect();
        if (!rect.width || !rect.height) return;
        plane.constant = -floor.y;
        const hit = (point: THREE.Vector2) => {
          ndc.set(2 * (point.x - rect.left) / rect.width - 1,
            1 - 2 * (point.y - rect.top) / rect.height);
          ray.setFromCamera(ndc, cam);
          return ray.ray.direction.y < -0.15
            ? ray.ray.intersectPlane(plane, new THREE.Vector3()) : null;
        };
        const from = hit(last);
        const to = hit(current);
        if (from && to) {
          furniture.position.add(to.sub(from));
        } else {
          // Near the horizon use relative movement instead of a distant floor intersection.
          const m = cam.matrixWorld.elements;
          const distance = Math.max(0.35, Math.min(4, Math.hypot(m[12] - furniture.position.x, m[14] - furniture.position.z)));
          const sensitivity = 2 * distance / (Math.max(0.5, Math.abs(cam.projectionMatrix.elements[5])) * rect.height);
          const delta = floorDrag(current.x - last.x, current.y - last.y, sensitivity, Math.atan2(-m[2], m[0]));
          furniture.position.x += delta.x;
          furniture.position.z += delta.z;
        }
      }
    } else if (touchPoints.size === 2) {
      const other = [...touchPoints.values()].find(point => point !== last)!;
      furniture.rotation.y += twistYaw(last.x - other.x, last.y - other.y, current.x - other.x, current.y - other.y);
      if (allowResize) {
        furniture.scale.setScalar(pinchScale(furniture.scale.x, last.distanceTo(other), current.distanceTo(other)));
      }
    }
    last.copy(current);
  }, options);
  const remove = (event: PointerEvent) => touchPoints.delete(event.pointerId);
  surface.addEventListener('pointerup', remove, options);
  surface.addEventListener('pointercancel', remove, options);
  surface.addEventListener('lostpointercapture', remove, options);
}
