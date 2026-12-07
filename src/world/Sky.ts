import * as THREE from 'three';
import { mulberry32 } from './rng';
import { PALETTE } from './SceneSetup';
import { toonMat } from './Toon';

interface PlanetDef {
  dir: [number, number, number];
  dist: number;
  r: number;
  color: number;
  ring?: number;
}

const PLANETS: PlanetDef[] = [
  { dir: [0.6, 0.3, -0.75], dist: 650, r: 46, color: PALETTE.teal },
  { dir: [-0.15, 0.55, -0.8], dist: 700, r: 24, color: 0xd96aa0 },
  { dir: [0.85, 0.18, 0.45], dist: 620, r: 34, color: 0x5a7fd6 },
  { dir: [-0.8, 0.42, 0.4], dist: 600, r: 28, color: PALETTE.cream, ring: 52 },
  { dir: [0.25, 0.62, 0.7], dist: 380, r: 12, color: 0x9a7bd6 },
  { dir: [-0.35, 0.2, 0.9], dist: 520, r: 18, color: 0x8fd0c0 },
];

/** Uzay hissi: gradyan gökyüzü, yıldızlar, gezegenler, güneş, karadelik ve süzülen parçacıklar. */
export class Sky {
  readonly group = new THREE.Group(); // kamerayı izler (paralaks yok)
  readonly dome: THREE.Mesh; // uçuşta gizlenir: evre rengi/sis sahne arka planından gelsin
  readonly hole = new THREE.Group(); // karadelik (uçuşta kendi kapımız var)
  private dust: THREE.Points;
  private ring: THREE.Mesh;
  private t = 0;

  constructor() {
    const rng = mulberry32(5);

    // Gradyan kubbe
    const dome = (this.dome = new THREE.Mesh(
      new THREE.SphereGeometry(900, 24, 16),
      new THREE.ShaderMaterial({
        side: THREE.BackSide,
        depthWrite: false,
        fog: false,
        uniforms: {
          top: { value: new THREE.Color(0x0a0a24) },
          mid: { value: new THREE.Color(PALETTE.purple) },
          low: { value: new THREE.Color(0x2a1a55) },
        },
        vertexShader: 'varying vec3 vP; void main(){ vP = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }',
        fragmentShader:
          'uniform vec3 top; uniform vec3 mid; uniform vec3 low; varying vec3 vP;\n' +
          'void main(){ float h = normalize(vP).y;\n' +
          ' vec3 c = h > 0.0 ? mix(mid, top, pow(h, 0.55)) : mix(mid, low, min(1.0, -h * 2.0));\n' +
          ' gl_FragColor = vec4(c, 1.0);\n' +
          '#include <colorspace_fragment>\n}',
      }),
    ));
    dome.renderOrder = -10;
    dome.frustumCulled = false;
    this.group.add(dome);

    // Yıldızlar
    const N = 800;
    const sp = new Float32Array(N * 3);
    for (let i = 0; i < N; i++) {
      const y = rng() * 1.2 - 0.2;
      const a = rng() * Math.PI * 2;
      const rr = Math.sqrt(Math.max(0, 1 - Math.min(1, y * y)));
      sp[i * 3] = Math.cos(a) * rr * 820;
      sp[i * 3 + 1] = y * 820;
      sp[i * 3 + 2] = Math.sin(a) * rr * 820;
    }
    const sg = new THREE.BufferGeometry();
    sg.setAttribute('position', new THREE.BufferAttribute(sp, 3));
    this.group.add(
      new THREE.Points(sg, new THREE.PointsMaterial({ color: PALETTE.cream, size: 2.4, sizeAttenuation: false, fog: false })),
    );

    // Güneş
    const sun = new THREE.Mesh(
      new THREE.SphereGeometry(42, 12, 8),
      new THREE.MeshBasicMaterial({ color: 0xfff0c8, fog: false }),
    );
    sun.position.set(12, 18, 8).normalize().multiplyScalar(800);
    this.group.add(sun);

    // Gezegenler (low poly)
    for (const p of PLANETS) {
      const m = toonMat(p.color);
      m.fog = false;
      const mesh = new THREE.Mesh(new THREE.IcosahedronGeometry(p.r, 1), m);
      mesh.position.set(...p.dir).normalize().multiplyScalar(p.dist);
      mesh.rotation.set(rng() * 3, rng() * 3, 0);
      this.group.add(mesh);
      if (p.ring) {
        const rm = new THREE.MeshBasicMaterial({ color: 0xe8d6b0, side: THREE.DoubleSide, fog: false });
        const rg = new THREE.Mesh(new THREE.RingGeometry(p.r * 1.35, p.ring, 24), rm);
        rg.position.copy(mesh.position);
        rg.rotation.set(1.2, 0.2, 0.3);
        this.group.add(rg);
      }
    }

    // Karadelik: siyah küre + renk geçişli parlak disk
    const hole = this.hole;
    hole.position.set(-0.55, 0.3, -0.78).normalize().multiplyScalar(760);
    hole.add(
      new THREE.Mesh(new THREE.SphereGeometry(60, 16, 12), new THREE.MeshBasicMaterial({ color: 0x03030c, fog: false })),
    );
    const rg = new THREE.RingGeometry(78, 150, 40, 3);
    const rp = rg.attributes.position;
    const cols = new Float32Array(rp.count * 3);
    const c0 = new THREE.Color(0xffe2b0);
    const c1 = new THREE.Color(0x7a3aa8);
    const tmp = new THREE.Color();
    for (let i = 0; i < rp.count; i++) {
      const t = (Math.hypot(rp.getX(i), rp.getY(i)) - 78) / 72;
      tmp.copy(c0).lerp(c1, t);
      cols[i * 3] = tmp.r;
      cols[i * 3 + 1] = tmp.g;
      cols[i * 3 + 2] = tmp.b;
    }
    rg.setAttribute('color', new THREE.BufferAttribute(cols, 3));
    this.ring = new THREE.Mesh(
      rg,
      new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.DoubleSide, fog: false }),
    );
    this.ring.rotation.set(1.25, 0, 0.3);
    hole.add(this.ring);
    this.group.add(hole);

    // Süzülen altın parçacıklar (dünya uzayında, kamerayı izlemez)
    const D = 180;
    const dp = new Float32Array(D * 3);
    for (let i = 0; i < D; i++) {
      const a = rng() * Math.PI * 2;
      const rr = Math.sqrt(rng()) * 55;
      dp[i * 3] = Math.cos(a) * rr;
      dp[i * 3 + 1] = 1 + rng() * 22;
      dp[i * 3 + 2] = Math.sin(a) * rr;
    }
    const dg = new THREE.BufferGeometry();
    dg.setAttribute('position', new THREE.BufferAttribute(dp, 3));
    this.dust = new THREE.Points(
      dg,
      new THREE.PointsMaterial({ color: 0xffe3a0, size: 3, sizeAttenuation: false, fog: false, transparent: true, opacity: 0.8 }),
    );
  }

  /** Parçacıklar sahneye ayrıca eklenir (kamerayı izlemez). */
  get particles(): THREE.Points {
    return this.dust;
  }

  update(camera: THREE.Camera, dt: number): void {
    this.t += dt;
    this.group.position.copy(camera.position);
    this.dust.rotation.y = this.t * 0.02;
    this.dust.position.y = Math.sin(this.t * 0.3) * 0.6;
    this.ring.rotation.z = 0.3 + this.t * 0.02;
  }
}
