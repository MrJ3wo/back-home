import * as THREE from 'three';
import { PALETTE } from './SceneSetup';

let steps: THREE.DataTexture | null = null;
function gradient(): THREE.DataTexture {
  if (!steps) {
    steps = new THREE.DataTexture(new Uint8Array([90, 170, 255]), 3, 1, THREE.RedFormat);
    steps.minFilter = steps.magFilter = THREE.NearestFilter;
    steps.needsUpdate = true;
  }
  return steps;
}

export function toonMat(color: number, vertexColors = false): THREE.MeshToonMaterial {
  return new THREE.MeshToonMaterial({ color, gradientMap: gradient(), vertexColors });
}

export const outlineMaterial = new THREE.MeshBasicMaterial({
  color: PALETTE.darkCardboard,
  side: THREE.BackSide,
});

/** Toon gövde + ters çevrilmiş kopya (inverted hull) kenar çizgisi. */
export function outlined(geo: THREE.BufferGeometry, color: number, cast = true): THREE.Group {
  const g = new THREE.Group();
  const m = new THREE.Mesh(geo, toonMat(color));
  m.castShadow = cast;
  const o = new THREE.Mesh(geo, outlineMaterial);
  o.scale.setScalar(1.07);
  g.add(m, o);
  return g;
}

/** Tekrarlayan nesneler için InstancedMesh (+ kenar çizgisi). Başlangıçta bir kez çalışır. */
export function makeInstanced(
  geo: THREE.BufferGeometry,
  color: number,
  count: number,
  place: (i: number, d: THREE.Object3D) => void,
  cast: boolean,
): THREE.Group {
  const g = new THREE.Group();
  const body = new THREE.InstancedMesh(geo, toonMat(color), count);
  const line = new THREE.InstancedMesh(geo, outlineMaterial, count);
  body.castShadow = cast;
  const d = new THREE.Object3D();
  for (let i = 0; i < count; i++) {
    d.position.set(0, 0, 0);
    d.rotation.set(0, 0, 0);
    d.scale.set(1, 1, 1);
    place(i, d);
    d.updateMatrix();
    body.setMatrixAt(i, d.matrix);
    d.scale.multiplyScalar(1.07);
    d.updateMatrix();
    line.setMatrixAt(i, d.matrix);
  }
  g.add(body, line);
  return g;
}
