import * as THREE from 'three';

export const PALETTE = {
  cardboard: 0xb8895a,
  darkCardboard: 0x6b4a2f,
  cream: 0xf0e2c8,
  teal: 0x2fb8a8,
  orange: 0xf2762e,
  purple: 0x4b2e83,
  night: 0x1b1b3a,
};

export interface SceneBundle {
  renderer: THREE.WebGLRenderer;
  scene: THREE.Scene;
  camera: THREE.PerspectiveCamera;
  sun: THREE.DirectionalLight;
}

export function createScene(): SceneBundle {
  const renderer = new THREE.WebGLRenderer({ antialias: true });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
  renderer.setSize(window.innerWidth, window.innerHeight);
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  // Karton renkleri solmasın diye şimdilik tonemapping kapalı (plan: Gün 1 stil testi).
  renderer.toneMapping = THREE.NoToneMapping;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  document.body.appendChild(renderer.domElement);

  const scene = new THREE.Scene();
  scene.background = new THREE.Color(PALETTE.purple);
  scene.fog = new THREE.Fog(0x3a2370, 70, 260);

  scene.add(new THREE.HemisphereLight(0xffd9a8, PALETTE.purple, 0.8));
  const sun = new THREE.DirectionalLight(0xffc58a, 1.6);
  sun.position.set(12, 18, 8);
  sun.castShadow = true;
  sun.shadow.mapSize.set(1024, 1024);
  const s = sun.shadow.camera;
  s.left = -22; s.right = 22; s.top = 22; s.bottom = -22; s.near = 1; s.far = 70;
  scene.add(sun, sun.target);

  const camera = new THREE.PerspectiveCamera(60, window.innerWidth / window.innerHeight, 0.3, 1600);
  camera.position.set(0, 6, 10);

  window.addEventListener('resize', () => {
    camera.aspect = window.innerWidth / window.innerHeight;
    camera.updateProjectionMatrix();
    renderer.setSize(window.innerWidth, window.innerHeight);
  });

  return { renderer, scene, camera, sun };
}
