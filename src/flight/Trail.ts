import * as THREE from 'three';

const N = 26; // örnek sayısı
const INTERVAL = 0.02; // sn; iz uzunluğu = N * INTERVAL * hız

/**
 * Geminin kanat ucundan akan şerit iz. Dünya +Z'ye aktığı için örnekler geride kalır;
 * uca doğru solar (additive renk → siyaha). `boost` izi parlatır.
 */
export class Trail {
  readonly mesh: THREE.Mesh;
  private pos = new Float32Array(N * 2 * 3);
  private col = new Float32Array(N * 2 * 3);
  private xs = new Float32Array(N);
  private ys = new Float32Array(N);
  private zs = new Float32Array(N);
  private count = 0;
  private acc = 0;
  private base: THREE.Color;

  constructor(private offsetX: number, color: number, private halfWidth = 0.08) {
    this.base = new THREE.Color(color);
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(this.pos, 3));
    g.setAttribute('color', new THREE.BufferAttribute(this.col, 3));
    const idx: number[] = [];
    for (let i = 0; i < N - 1; i++) {
      const a = i * 2;
      idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2);
    }
    g.setIndex(idx);
    this.mesh = new THREE.Mesh(
      g,
      new THREE.MeshBasicMaterial({
        vertexColors: true, transparent: true, blending: THREE.AdditiveBlending,
        depthWrite: false, side: THREE.DoubleSide, fog: false,
      }),
    );
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 2;
  }

  /** Gemi (x, y) konumunda; speed dünya akış hızı; boost 0–1. */
  update(dt: number, speed: number, x: number, y: number, boost: number, visible: boolean): void {
    this.mesh.visible = visible;
    for (let i = 0; i < this.count; i++) this.zs[i] += speed * dt;
    this.acc += dt;
    if (this.acc >= INTERVAL) {
      this.acc = 0;
      // en eskiyi at, hepsini bir kaydır
      const n = Math.min(this.count + 1, N);
      for (let i = n - 1; i > 0; i--) {
        this.xs[i] = this.xs[i - 1];
        this.ys[i] = this.ys[i - 1];
        this.zs[i] = this.zs[i - 1];
      }
      this.count = n;
      this.xs[0] = x;
      this.ys[0] = y;
      this.zs[0] = 1;
    }
    const k = 0.22 + 0.33 * boost;
    for (let i = 0; i < N; i++) {
      const live = i < this.count;
      const px = (live ? this.xs[i] : x) + this.offsetX;
      const py = live ? this.ys[i] : y;
      const pz = live ? this.zs[i] : 1;
      // baş örnek her karede gemiyle birlikte hareket eder (kopukluk olmasın)
      const hx = i === 0 ? x + this.offsetX : px;
      const hy = i === 0 ? y : py;
      const hz = i === 0 ? 1 : pz;
      const fade = live ? (1 - i / N) ** 1.6 * k : 0;
      for (let s = 0; s < 2; s++) {
        const o = (i * 2 + s) * 3;
        this.pos[o] = hx + (s === 0 ? -this.halfWidth : this.halfWidth) * (1 - i / N);
        this.pos[o + 1] = hy;
        this.pos[o + 2] = hz;
        this.col[o] = this.base.r * fade;
        this.col[o + 1] = this.base.g * fade;
        this.col[o + 2] = this.base.b * fade;
      }
    }
    (this.mesh.geometry.attributes.position as THREE.BufferAttribute).needsUpdate = true;
    (this.mesh.geometry.attributes.color as THREE.BufferAttribute).needsUpdate = true;
  }

  /** Respawn gibi kopuşlarda eski izi sil. */
  clear(): void {
    this.count = 0;
  }
}
