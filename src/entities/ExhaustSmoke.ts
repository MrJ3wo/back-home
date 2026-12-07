import * as THREE from 'three';

interface Puff {
  sprite: THREE.Sprite;
  vel: THREE.Vector3;
  age: number;
  life: number;
  size: number;
  grow: number;
  alive: boolean;
}

function softTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = c.height = 64;
  const g = c.getContext('2d')!;
  const grad = g.createRadialGradient(32, 32, 2, 32, 32, 32);
  grad.addColorStop(0, 'rgba(255,255,255,1)');
  grad.addColorStop(0.5, 'rgba(255,255,255,0.55)');
  grad.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = grad;
  g.fillRect(0, 0, 64, 64);
  return new THREE.CanvasTexture(c);
}

const FIRE = new THREE.Color(0xffb35a);
const SMOKE = new THREE.Color(0xe9e4dc);

/** Kalkış sırasında geminin altından çıkan duman: yerde yanlara yayılır, yükseldikçe iz bırakır. */
export class ExhaustSmoke {
  emitting = false;
  /** Yerden uzakta egzoz yönü (varsayılan: aşağı). Uçuşta +Z (geriye). */
  readonly axis = new THREE.Vector3(0, -1, 0);
  /** Dünyanın akışı (uçuşta puff'ları gemiye göre geriye taşır). */
  readonly wind = new THREE.Vector3();
  /** Boyut çarpanı. */
  sizeScale = 1;
  private pool: Puff[] = [];
  private acc = 0;

  constructor(scene: THREE.Scene, count = 140) {
    const map = softTexture();
    for (let i = 0; i < count; i++) {
      const mat = new THREE.SpriteMaterial({ map, transparent: true, depthWrite: false, opacity: 0 });
      const sprite = new THREE.Sprite(mat);
      sprite.visible = false;
      scene.add(sprite);
      this.pool.push({ sprite, vel: new THREE.Vector3(), age: 0, life: 1, size: 1, grow: 1, alive: false });
    }
  }

  private spawn(base: THREE.Vector3, groundY: number): void {
    const p = this.pool.find((q) => !q.alive);
    if (!p) return;
    const nearGround = base.y - groundY < 14;
    const a = Math.random() * Math.PI * 2;
    const spread = nearGround ? 2.5 + Math.random() * 3.5 : 0.6 + Math.random() * 0.8;
    if (nearGround) p.vel.set(Math.cos(a) * spread, 0.4 + Math.random() * 1.2, Math.sin(a) * spread);
    else p.vel.set(Math.cos(a) * spread, 0, Math.sin(a) * spread).addScaledVector(this.axis, 3 + Math.random() * 2);
    p.sprite.position.set(base.x + Math.cos(a) * 0.8, base.y + 0.3, base.z + Math.sin(a) * 0.8);
    p.age = 0;
    p.life = nearGround ? 2.6 + Math.random() * 1.2 : 1.6 + Math.random();
    p.size = 2.2 + Math.random() * 1.2;
    p.grow = nearGround ? 4.5 : 3;
    p.alive = true;
    p.sprite.visible = true;
  }

  /** base: geminin alt ucu (dünya), groundY: zemin yüksekliği. */
  update(dt: number, base: THREE.Vector3, groundY: number): void {
    if (this.emitting) {
      this.acc += dt * 55;
      while (this.acc >= 1) {
        this.acc -= 1;
        this.spawn(base, groundY);
      }
    }
    for (const p of this.pool) {
      if (!p.alive) continue;
      p.age += dt;
      const t = p.age / p.life;
      if (t >= 1) {
        p.alive = false;
        p.sprite.visible = false;
        continue;
      }
      p.vel.multiplyScalar(1 - Math.min(1, dt * 1.2)); // sürtünme
      p.sprite.position.addScaledVector(p.vel, dt);
      p.sprite.position.addScaledVector(this.wind, dt);
      p.sprite.position.y += dt * 0.8; // sıcak duman hafifçe yükselir
      const s = (p.size + p.grow * t) * this.sizeScale;
      p.sprite.scale.set(s, s, 1);
      const m = p.sprite.material;
      m.color.copy(FIRE).lerp(SMOKE, Math.min(1, t * 3));
      m.opacity = (t < 0.1 ? t / 0.1 : 1 - (t - 0.1) / 0.9) * 0.6;
    }
  }
}
