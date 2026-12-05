import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { floorArea, fitClearance, type FloorArea } from './roomFit';
import { floorDrag, pinchScale, twistYaw } from './roomGestures';

export async function renderRoom(session: XRSession, surface: HTMLElement, url: string,
  allowResize: boolean, signal: AbortSignal, status: (message: string) => void,
  createRenderer = () => new THREE.WebGLRenderer({ alpha: true, antialias: true })) {
  signal.throwIfAborted();
  const renderer = createRenderer();
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera();
  const furniture = new THREE.Group();
  const touchPoints = new Map<number, THREE.Vector2>();
  const floor = new THREE.Vector3();
  let placed = false;
  let validFloor = false;
  function disposeModel(root: THREE.Object3D) {
    root.traverse(node => {
      if (!(node instanceof THREE.Mesh || node instanceof THREE.Line)) return;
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
  const trackedFloor = await session.requestReferenceSpace('local-floor').catch(() => null);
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
  const bounds = new THREE.Box3().setFromObject(model, true);
  const center = bounds.getCenter(new THREE.Vector3());
  model.position.sub(new THREE.Vector3(center.x, bounds.min.y, center.z));
  furniture.add(model);
  const size = bounds.getSize(new THREE.Vector3());
  {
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
  const corners: THREE.Vector3[] = [];
  const guides = new THREE.Group();
  scene.add(guides);
  let area: FloorArea | null = null;
  const instructions = [
    'Aim at the back-left floor corner of your available space and tap.',
    'Aim at the back-right corner on the same floor and tap.',
    'Aim at the front edge of your space on the same floor and tap.',
  ];
  function reset() {
    placed = false;
    validFloor = false;
    area = null;
    corners.length = 0;
    touchPoints.clear();
    furniture.visible = marker.visible = false;
    furniture.scale.setScalar(1);
    disposeModel(guides);
    guides.clear();
    status(instructions[0]!);
  }
  function readout() {
    if (!area) return;
    const scale = furniture.scale.x;
    const w = size.x * scale, d = size.z * scale;
    const gaps = fitClearance(area, furniture.position, furniture.rotation.y, w, d);
    const cm = (m: number) => Math.round(m * 100);
    const edges = Object.entries(gaps).map(([edge, gap]) =>
      edge + ' ' + Math.abs(cm(gap)) + ' cm' + (gap < -0.005 ? ' over' : ' free'));
    status(cm(w) + ' × ' + cm(d) + ' × ' + cm(size.y * scale) + ' cm (W × D × H), ' +
      Math.round(scale * 100) + '% of actual size. Approx. ' + edges.join(' · '));
  }
  reset();
  renderer.setAnimationLoop((_, frame) => {
    const space = renderer.xr.getReferenceSpace();
    if (!placed && frame && space) {
      const pose = frame.getHitTestResults(hits)[0]?.getPose(space);
      const matrix = pose?.transform.matrix;
      const previous = corners[0];
      const floorPose = trackedFloor && frame.getPose(trackedFloor, space);
      const floorY = floorPose && !floorPose.emulatedPosition ? floorPose.transform.position.y : undefined;
      const viewerY = frame.getViewerPose(space)?.transform.position.y;
      validFloor = Boolean(matrix && viewerY !== undefined && matrix[5]! > 0.95 &&
        viewerY > matrix[13]! + 0.15 && (floorY === undefined || Math.abs(matrix[13]! - floorY) <= 0.15) && (!previous || Math.abs(matrix[13]! - previous.y) <= 0.06));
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
      if (!validFloor) {
        status('Scan a level floor until the white ring appears. ' + instructions[corners.length]);
        return;
      }
      if (corners.length < 2) {
        if (corners.length && corners[0]!.distanceTo(floor) < 0.16) {
          status('Move the marker farther along the back edge.');
          return;
        }
        corners.push(floor.clone());
        const dot = new THREE.Mesh(new THREE.CircleGeometry(0.035, 24), new THREE.MeshBasicMaterial({color: 0xffffff}));
        dot.rotation.x = -Math.PI / 2;
        dot.position.copy(floor);
        guides.add(dot);
        status(instructions[corners.length]!);
        return;
      }
      area = floorArea(corners[0]!, corners[1]!, floor);
      if (!area) {
        status('Stand facing the back edge. Mark a front edge closer to you, or tap Mark again.');
        return;
      }
      const left = corners[0]!, right = corners[1]!;
      const forward = new THREE.Vector3(-area.uz, 0, area.ux).multiplyScalar(area.depth);
      const edge = new THREE.LineLoop(new THREE.BufferGeometry().setFromPoints([
        left, right, right.clone().add(forward), left.clone().add(forward),
      ]), new THREE.LineBasicMaterial({color: 0xffffff}));
      guides.add(edge);
      floor.copy(left);
      furniture.position.copy(left).lerp(right, 0.5).addScaledVector(forward, 0.5);
      furniture.position.y = floor.y;
      furniture.rotation.y = area.yaw;
      placed = true;
      marker.visible = false;
      furniture.visible = true;
      readout();
      return;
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
      // Keep the centre within the marked floor. The footprint can still show an overhang.
      if (area) {
        const dx = furniture.position.x - area.left.x, dz = furniture.position.z - area.left.z;
        const x = THREE.MathUtils.clamp(dx * area.ux + dz * area.uz, 0, area.width);
        const z = THREE.MathUtils.clamp(dz * area.ux - dx * area.uz, 0, area.depth);
        furniture.position.x = area.left.x + x * area.ux - z * area.uz;
        furniture.position.z = area.left.z + x * area.uz + z * area.ux;
      }
    } else if (touchPoints.size === 2) {
      const other = [...touchPoints.values()].find(point => point !== last)!;
      furniture.rotation.y += twistYaw(last.x - other.x, last.y - other.y, current.x - other.x, current.y - other.y);
      if (allowResize) {
        furniture.scale.setScalar(pinchScale(furniture.scale.x, last.distanceTo(other), current.distanceTo(other)));
      }
    }
    readout();
    last.copy(current);
  }, options);
  const remove = (event: PointerEvent) => touchPoints.delete(event.pointerId);
  surface.addEventListener('pointerup', remove, options);
  surface.addEventListener('pointercancel', remove, options);
  surface.addEventListener('lostpointercapture', remove, options);
  return reset;
}
