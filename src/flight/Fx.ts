import * as THREE from 'three';

/**
 * Hafif toplama efektleri: genişleyen şok halkaları + yıldız kıvılcımları.
 * Her şey dünya akışıyla (+Z) birlikte geriye süzülür, böylece efekt toplandığı yerde "asılı" kalır.
 */
const MAX_P = 320;
const MAX_W = 10;

interface Wave {
  mesh: THREE.Mesh;
  t: number;
  dur: number;
  r0: number;
  r1: number;
  delay: number;
  op: number;
  active: boolean;
}

function spriteTexture(): THREE.Texture {
  const c = document.createElement('canvas');
  c.width = c.height = 64;
  const g = c.getContext('2d')!;
  const grad = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  grad.addColorStop(0, 'rgba(255,255,255,1)');
  grad.addColorStop(0.25, 'rgba(255,255,255,.85)');
  grad.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = grad;
  g.fillRect(0, 0, 64, 64);
  // ince dört köşeli yıldız parıltısı
  g.fillStyle = 'rgba(255,255,255,.9)';
  g.fillRect(30, 4, 4, 56);
  g.fillRect(4, 30, 56, 4);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

export class Fx {
  private pts: THREE.Points;
  private pos = new Float32Array(MAX_P * 3);
  private col = new Float32Array(MAX_P * 3);
  private vel = new Float32Array(MAX_P * 3);
  private life = new Float32Array(MAX_P);
  private maxLife = new Float32Array(MAX_P);
  private base = new Float32Array(MAX_P * 3);
  private next = 0;
  private waves: Wave[] = [];
  private tex = spriteTexture();
  private ringGeo = new THREE.RingGeometry(0.93, 1, 48);
  private c = new THREE.Color();

  constructor(private scene: THREE.Scene) {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(this.pos, 3));
    g.setAttribute('color', new THREE.BufferAttribute(this.col, 3));
    this.pos.fill(1e5);
    const m = new THREE.PointsMaterial({
      size: 0.22,
      map: this.tex,
      vertexColors: true,
      transparent: true,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      sizeAttenuation: true,
      fog: false,
    });
    this.pts = new THREE.Points(g, m);
    this.pts.frustumCulled = false;
    this.pts.renderOrder = 20;
    scene.add(this.pts);
    for (let i = 0; i < MAX_W; i++) {
      const mat = new THREE.MeshBasicMaterial({
        color: 0xffffff,
        transparent: true,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        side: THREE.DoubleSide,
        fog: false,
      });
      const mesh = new THREE.Mesh(this.ringGeo, mat);
      mesh.visible = false;
      mesh.renderOrder = 19;
      scene.add(mesh);
      this.waves.push({ mesh, t: 0, dur: 1, r0: 1, r1: 1, delay: 0, op: 1, active: false });
    }
  }

  private wave(x: number, y: number, z: number, color: number, r0: number, r1: number, dur: number, delay = 0, op = 0.9): void {
    const w = this.waves.find((q) => !q.active) ?? this.waves[0];
    w.active = true;
    w.t = -delay;
    w.dur = dur;
    w.r0 = r0;
    w.r1 = r1;
    w.op = op;
    (w.mesh.material as THREE.MeshBasicMaterial).color.setHex(color);
    w.mesh.position.set(x, y, z);
    w.mesh.scale.setScalar(r0);
    w.mesh.visible = false;
  }

  private spark(x: number, y: number, z: number, vx: number, vy: number, vz: number, color: number, life: number): void {
    const i = this.next;
    this.next = (this.next + 1) % MAX_P;
    this.pos[i * 3] = x;
    this.pos[i * 3 + 1] = y;
    this.pos[i * 3 + 2] = z;
    this.vel[i * 3] = vx;
    this.vel[i * 3 + 1] = vy;
    this.vel[i * 3 + 2] = vz;
    this.c.setHex(color);
    this.base[i * 3] = this.c.r;
    this.base[i * 3 + 1] = this.c.g;
    this.base[i * 3 + 2] = this.c.b;
    this.life[i] = this.maxLife[i] = life * (0.75 + Math.random() * 0.5);
  }

  /** Halka geçişi: tek, ince, hızlı sönen bir halka (seri arttıkça hafif altına döner). */
  ringPass(x: number, y: number, z: number, r: number, step: number): void {
    const col = new THREE.Color(0x8ff5e4).lerp(new THREE.Color(0xffe08a), Math.min(step, 4) / 4).getHex();
    this.wave(x, y, z, col, r * 0.95, r * 1.35, 0.32, 0, 0.55);
  }

  /** Kristal toplama: birkaç küçük, kısa ömürlü parıltı. */
  crystal(x: number, y: number, z: number, step: number): void {
    const n = step >= 7 ? 8 : 5;
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2 + Math.random() * 0.5;
      const sp = 1.2 + Math.random() * 1.2;
      this.spark(x, y, z, Math.cos(a) * sp, Math.sin(a) * sp, 0, 0xffd9a0, 0.35);
    }
  }

  update(dt: number, worldSpeed: number): void {
    const p = this.pos;
    for (let i = 0; i < MAX_P; i++) {
      let l = this.life[i];
      if (l <= 0) {
        p[i * 3] = 1e5;
        continue;
      }
      l -= dt;
      this.life[i] = l;
      const k = Math.max(0, l / this.maxLife[i]);
      const drag = Math.exp(-2.2 * dt);
      this.vel[i * 3] *= drag;
      this.vel[i * 3 + 1] *= drag;
      p[i * 3] += this.vel[i * 3] * dt;
      p[i * 3 + 1] += this.vel[i * 3 + 1] * dt;
      p[i * 3 + 2] += (this.vel[i * 3 + 2] + worldSpeed) * dt;
      const f = k * k;
      this.col[i * 3] = this.base[i * 3] * f;
      this.col[i * 3 + 1] = this.base[i * 3 + 1] * f;
      this.col[i * 3 + 2] = this.base[i * 3 + 2] * f;
    }
    (this.pts.geometry.attributes.position as THREE.BufferAttribute).needsUpdate = true;
    (this.pts.geometry.attributes.color as THREE.BufferAttribute).needsUpdate = true;
    for (const w of this.waves) {
      if (!w.active) continue;
      w.t += dt;
      if (w.t < 0) continue;
      const u = Math.min(1, w.t / w.dur);
      const e = 1 - (1 - u) * (1 - u) * (1 - u);
      w.mesh.visible = true;
      w.mesh.scale.setScalar(w.r0 + (w.r1 - w.r0) * e);
      w.mesh.position.z += worldSpeed * dt;
      (w.mesh.material as THREE.MeshBasicMaterial).opacity = w.op * (1 - u) * (1 - u);
      if (u >= 1) {
        w.active = false;
        w.mesh.visible = false;
      }
    }
  }

  dispose(): void {
    this.scene.remove(this.pts);
    this.pts.geometry.dispose();
    (this.pts.material as THREE.Material).dispose();
    for (const w of this.waves) {
      this.scene.remove(w.mesh);
      (w.mesh.material as THREE.Material).dispose();
    }
    this.ringGeo.dispose();
    this.tex.dispose();
  }
}
