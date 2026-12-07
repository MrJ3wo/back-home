import * as THREE from 'three';
import './cinematic.css';
import type { AudioManager } from '../core/AudioManager';
import { Ship } from '../entities/Ship';
import { Cockpit } from './Cockpit';
import { CreditCards } from './CreditCards';
import { Sky } from '../world/Sky';
import { mulberry32 } from '../world/rng';
import { outlineMaterial, toonMat } from '../world/Toon';

/**
 * Final sinematiği (~34 sn) ve kapanış kartları.
 *  1) Gemi karadelikten çıkar, kameranın yanından geçer; ufukta Dünya belirir.
 *  2) Kokpit: pencerede Dünya, konsoldaki ev resmi, astronotun yüzü.
 *  3) Dış çekim: gemi Dünya'ya süzülür, atmosfer ışığı → siyah.
 *  4) Kartlar: logo + teşekkür, yapım ekibi, "Tekrar oyna".
 * Zamanlama sabit çizelgedir (giriş sinematiğiyle aynı yaklaşım); atlama bir sonraki bölüme geçer.
 */

const OUT1 = 10.5; // dış çekim biter, kokpite geçilir
const PHOTO = 15.6; // kokpit: omuz üstünden ev resmine
const FACE = 19.0; // astronotun yüzüne yakın çekim
const OUT2 = 22.8; // dışarıdan Dünya'ya yaklaşma
const SCENE_END = 33.6;
const CARD = 34.8; // kartlar başlar (siyahta kısa bekleme sonrası)
const STEP2 = CARD + 8.6;
const STEP3 = CARD + 17.6;

interface Caption {
  t0: number;
  t1: number;
  text: string;
}
const CAPTIONS: Caption[] = [
  { t0: 1.8, t1: 5.4, text: 'Fenerlerin gösterdiği çıkıştan geçtin.' },
  { t0: 6.2, t1: 10.0, text: 'Ve uzakta, tanıdık bir mavi belirdi.' },
  { t0: 11.2, t1: 15.2, text: 'Fenerdeki not hâlâ aklında: “Eve benden selam söyle.”' },
  { t0: 16.2, t1: 20.4, text: 'Artık geri dönmek için bir yolun var.' },
  { t0: 24.0, t1: 28.0, text: 'Yolculuk burada biter.' },
  { t0: 28.6, t1: 32.6, text: 'Eve hoş geldin.' },
];

const smooth = (x: number): number => {
  const c = Math.min(1, Math.max(0, x));
  return c * c * (3 - 2 * c);
};
const lerp = (a: number, b: number, k: number): number => a + (b - a) * k;

export interface OutroDeps {
  renderer: THREE.WebGLRenderer;
  audio: AudioManager;
  onRestart: () => void;
}

export class OutroCinematic {
  active = false;
  private time = 0;

  private space = new THREE.Scene();
  private cam = new THREE.PerspectiveCamera(42, 1, 0.3, 4000);
  private sky = new Sky();
  private cockpit = new Cockpit();
  private hero: Ship;
  private pivot = new THREE.Group();
  private flame: THREE.Mesh;
  private earth: THREE.Group;
  private glow: THREE.Mesh;
  private dir = new THREE.Vector3(-0.55, 0.3, -0.78).normalize(); // karadeliğin yönü (giriş sinematiğiyle aynı)
  private right = new THREE.Vector3();
  private up = new THREE.Vector3();
  private earthPos = new THREE.Vector3();
  private look = new THREE.Vector3();
  private tmp = new THREE.Vector3();
  private lastCaption = -1;
  private themed = false;

  private root = document.createElement('div');
  private caption = document.createElement('p');
  private fade = document.createElement('div');
  private skipHint = document.createElement('div');
  private cards: CreditCards;

  constructor(private d: OutroDeps) {
    this.space.add(this.sky.group);
    this.space.add(new THREE.HemisphereLight(0xffe6c4, 0x4b2e83, 0.9));
    const sun = new THREE.DirectionalLight(0xffd7a0, 1.7);
    sun.position.set(6, 9, 7);
    this.space.add(sun);

    this.right.crossVectors(this.dir, new THREE.Vector3(0, 1, 0)).normalize();
    this.up.crossVectors(this.right, this.dir).normalize();

    // Dünya: geminin gideceği yönde (-dir), sağda ve biraz aşağıda
    this.earthPos.copy(this.dir).multiplyScalar(-1150).addScaledVector(this.right, 70).addScaledVector(this.up, -30);
    this.earth = this.buildEarth(200);
    this.earth.position.copy(this.earthPos);
    this.space.add(this.earth);
    this.glow = new THREE.Mesh(
      new THREE.SphereGeometry(200 * 1.13, 32, 20),
      new THREE.MeshBasicMaterial({ color: 0x8fe8ff, transparent: true, opacity: 0.22, side: THREE.BackSide, depthWrite: false, fog: false }),
    );
    this.glow.position.copy(this.earthPos);
    this.space.add(this.glow);

    // Kokpit: pencere Dünya'ya (−dir) bakar
    const basis = new THREE.Matrix4().makeBasis(this.right.clone().negate(), this.up, this.dir);
    this.cockpit.group.quaternion.setFromRotationMatrix(basis);
    this.cockpit.group.visible = false;
    this.space.add(this.cockpit.group);

    this.hero = new Ship(0, 0);
    this.hero.prepareForFlight();
    this.hero.group.position.set(0, -7.2, 0);
    this.hero.group.rotation.set(0, 0, 0);
    this.pivot.add(this.hero.group);
    this.flame = new THREE.Mesh(new THREE.ConeGeometry(0.9, 4.2, 6), new THREE.MeshBasicMaterial({ color: 0xffe3a0 }));
    this.flame.rotation.x = Math.PI;
    this.flame.position.set(0, -9.2, 0);
    this.pivot.add(this.flame);
    // geminin burnu yerel +Y; seyir yönü −dir
    this.pivot.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), this.dir.clone().negate());
    this.pivot.scale.setScalar(0.75);
    this.space.add(this.pivot);

    this.cards = new CreditCards({ intro: 'Oynadığınız için teşekkürler', farewell: 'Eve döndün. Görüşürüz.', buttonLabel: 'Tekrar oyna', onButton: () => this.d.onRestart() });
    this.buildUi();
  }

  // ---------- arayüz ----------

  private buildUi(): void {
    this.root.className = 'cine outro-root';
    this.caption.className = 'cine-caption';
    this.fade.className = 'cine-fade';
    this.skipHint.className = 'cine-skip';
    this.skipHint.innerHTML = '<kbd>Boşluk</kbd> atla';
    const top = document.createElement('div');
    top.className = 'cine-bar top';
    const bottom = document.createElement('div');
    bottom.className = 'cine-bar bottom';

    this.root.append(this.fade, top, bottom, this.caption, this.skipHint, this.cards.el);
    this.root.hidden = true;
    document.body.appendChild(this.root);
  }

  // ---------- akış ----------

  play(): void {
    this.active = true;
    this.time = 0;
    this.lastCaption = -1;
    this.themed = false;
    this.cards.show(0);
    this.caption.classList.remove('on');
    this.fade.style.opacity = '1';
    this.fade.style.background = '#fff0c8';
    this.root.hidden = false;
    this.root.classList.remove('out');
    void this.root.offsetWidth;
    this.root.classList.add('in');
    this.pivot.visible = true;
    this.cockpit.group.visible = false;
    this.earth.visible = true;
    this.glow.visible = true;
    this.d.audio.duck(true);
    window.addEventListener('keydown', this.onKey, true);
    window.addEventListener('pointerdown', this.onPointer, true);
  }

  /** Yalnız geliştirme: zaman çizelgesinde belirli ana atla. */
  seek(t: number): void {
    this.time = t;
    this.cards.show(0);
  }

  /** Atla: sahne → kartlar; kart adımları → sonraki adım. Son adımda bir şey yapmaz. */
  skip(): void {
    if (!this.active) return;
    if (this.time < CARD) this.time = CARD;
    else if (this.time < STEP2) this.time = STEP2;
    else if (this.time < STEP3) this.time = STEP3;
  }

  private onKey = (e: KeyboardEvent): void => {
    if (this.time >= STEP3) return; // son kartta Enter/Boşluk düğmeye aittir
    if (e.code === 'Space' || e.code === 'Escape' || e.code === 'Enter') {
      e.preventDefault();
      e.stopPropagation();
      this.skip();
    }
  };
  private onPointer = (e: PointerEvent): void => {
    if (e.target === this.cards.button) return;
    this.skip();
  };

  update(dt: number): void {
    if (!this.active) return;
    this.time += dt;
    const t = this.time;
    if (!this.themed) {
      this.themed = true;
      this.d.audio.outroTheme();
    }
    if (t < SCENE_END) {
      this.updateCaption(t);
      this.updateScene(t);
    } else {
      this.caption.classList.remove('on');
      this.updateCards(t);
    }
    this.skipHint.classList.toggle('on', t > 2 && t < SCENE_END - 2);
  }

  render(): void {
    if (this.time > CARD + 1) return; // kartlar opak; sahneyi çizmeye gerek yok
    const { renderer } = this.d;
    const size = renderer.getSize(new THREE.Vector2());
    const aspect = size.x / size.y;
    if (Math.abs(this.cam.aspect - aspect) > 1e-3) {
      this.cam.aspect = aspect;
      this.cam.updateProjectionMatrix();
    }
    renderer.render(this.space, this.cam);
  }

  private updateCaption(t: number): void {
    const i = CAPTIONS.findIndex((c) => t >= c.t0 && t < c.t1);
    if (i === this.lastCaption) return;
    this.lastCaption = i;
    if (i < 0) this.caption.classList.remove('on');
    else {
      this.caption.textContent = CAPTIONS[i].text;
      this.caption.classList.add('on');
    }
  }

  // ---------- sahneler ----------

  private updateScene(t: number): void {
    const cam = this.cam;
    const interior = t >= OUT1 && t < OUT2;
    this.cockpit.group.visible = interior;
    this.pivot.visible = !interior;
    this.earth.rotation.y = t * 0.012;
    let fov = 42;

    // karadelik: gemi uzaklaştıkça küçülür
    this.sky.hole.scale.setScalar(Math.max(0.6, 6 - 5.4 * smooth(t / 9)));

    if (t < OUT1) {
      // 1) gemi karadelikten gelir, kameranın yanından geçer; kamera sonda Dünya'ya döner
      const s = 150 - 29 * t;
      this.pivot.position.copy(this.dir).multiplyScalar(s);
      this.hero.group.rotation.y = 0.1 * t;
      this.flame.scale.set(1 + Math.sin(t * 40) * 0.1, 0.9, 1);
      cam.position
        .copy(this.right).multiplyScalar(19)
        .addScaledVector(this.up, 6)
        .addScaledVector(this.dir, -4 * t);
      this.look.copy(this.pivot.position);
      const toEarth = smooth((t - 6.2) / 4);
      this.look.lerp(this.tmp.copy(this.earthPos), toEarth * 0.9);
      cam.lookAt(this.look);
      fov = lerp(40, 34, smooth(t / OUT1));
    } else if (t < OUT2) {
      // 2) kokpit
      this.cockpit.group.updateMatrixWorld(true);
      this.cockpit.update(t, false, 0.45, 0.03);
      let px: number;
      let py: number;
      let pz: number;
      let lx: number;
      let ly: number;
      let lz: number;
      if (t < PHOTO) {
        const k = (t - OUT1) / (PHOTO - OUT1);
        px = 1.8 - 0.3 * k;
        py = 3.0;
        pz = 3.3 - 0.35 * k;
        lx = -0.3;
        ly = 2.45;
        lz = -2.8;
        fov = 56;
      } else if (t < FACE) {
        // konsoldaki ev resmi
        const k = (t - PHOTO) / (FACE - PHOTO);
        px = -3.95 + 0.2 * k;
        py = 2.65;
        pz = -0.1 - 0.15 * k;
        lx = -3.4;
        ly = 1.62;
        lz = -1.78;
        fov = 46;
      } else {
        const k = (t - FACE) / (OUT2 - FACE);
        px = 0.45 - 0.08 * k;
        py = 2.5;
        pz = -1.15 + 0.12 * k;
        lx = 0;
        ly = 2.2;
        lz = 0.7;
        fov = 44;
      }
      cam.position.copy(this.cockpit.toWorld(px, py, pz));
      cam.lookAt(this.cockpit.toWorld(lx, ly, lz));
      cam.rotateZ(Math.sin(t * 0.8) * 0.004);
    } else {
      // 3) Dünya'ya yaklaşma: gemi atmosfere süzülür
      const u = t - OUT2;
      const s = 330 + 40 * u;
      this.pivot.position.copy(this.dir).multiplyScalar(-s);
      this.hero.group.rotation.y = 0.05 * u;
      this.flame.scale.set(1 + Math.sin(t * 40) * 0.1, 1.0 + 0.2 * smooth(u / 8), 1);
      const k = smooth(u / (SCENE_END - OUT2));
      cam.position
        .copy(this.pivot.position)
        .addScaledVector(this.dir, 28)
        .addScaledVector(this.up, 8 - 3 * k)
        .addScaledVector(this.right, lerp(-9, 6, k));
      this.look.copy(this.pivot.position).addScaledVector(this.dir, -70);
      cam.lookAt(this.look);
      fov = lerp(48, 62, k);
    }
    if (Math.abs(cam.fov - fov) > 0.01) {
      cam.fov = fov;
      cam.updateProjectionMatrix();
    }
    this.sky.update(cam, 1 / 60 + t * 0.002);

    // geçişler: krem ışıktan açılış, son atmosfer ışığı → siyah
    let op = 0;
    let color = '#fff0c8';
    if (t < 2.2) {
      op = 1 - smooth(t / 2.2);
    } else if (t > OUT1 - 0.4 && t < OUT1 + 0.5) {
      op = Math.sin(Math.PI * smooth((t - (OUT1 - 0.4)) / 0.9)) * 0.9; // iç/dış kesmede kısa ışık
    } else if (t > OUT2 - 0.4 && t < OUT2 + 0.6) {
      op = Math.sin(Math.PI * smooth((t - (OUT2 - 0.4)) / 1.0)) * 0.9;
    } else if (t > SCENE_END - 2.2) {
      const k = smooth((t - (SCENE_END - 2.2)) / 1.4);
      op = Math.max(op, k);
      color = lerpColor('#fff0c8', '#000000', smooth((t - (SCENE_END - 0.9)) / 0.9));
    }
    this.fade.style.background = color;
    this.fade.style.opacity = String(op);
    if (t > SCENE_END - 1.5) this.root.classList.add('out');
  }

  private updateCards(t: number): void {
    this.fade.style.background = '#000';
    this.fade.style.opacity = '1';
    this.root.classList.add('out');
    if (t < CARD) return;
    this.cards.show(t >= STEP3 ? 3 : t >= STEP2 ? 2 : 1);
  }

  // ---------- Dünya ----------

  /** Düz renkli yüzlerden gezegen: okyanus, kara, kutup başlıkları + bulutlar. Oyunun karton diliyle kenar çizgili. */
  private buildEarth(R: number): THREE.Group {
    const geo = new THREE.IcosahedronGeometry(R, 3);
    const pos = geo.attributes.position;
    const cols = new Float32Array(pos.count * 3);
    const c = new THREE.Color();
    const deep = new THREE.Color(0x2a6fc9);
    const shallow = new THREE.Color(0x4aa6e8);
    const green = new THREE.Color(0x5fa35a);
    const dry = new THREE.Color(0xc2ae74);
    for (let i = 0; i < pos.count; i += 3) {
      const x = (pos.getX(i) + pos.getX(i + 1) + pos.getX(i + 2)) / 3 / R;
      const y = (pos.getY(i) + pos.getY(i + 1) + pos.getY(i + 2)) / 3 / R;
      const z = (pos.getZ(i) + pos.getZ(i + 1) + pos.getZ(i + 2)) / 3 / R;
      const n = Math.sin(x * 3.7 + 1.2) * Math.sin(y * 3.1 + 0.4) + Math.sin(z * 4.3 + x * 2.0) * 0.8 + Math.sin(y * 7.3 + z * 2.1) * 0.25;
      if (n > 0.3) c.copy(green).lerp(dry, Math.min(1, Math.max(0, (n - 0.9) * 1.4)));
      else c.copy(deep).lerp(shallow, Math.min(1, Math.max(0, (n + 0.2) * 1.2)));
      if (Math.abs(y) > 0.88) c.set(0xf0e2c8);
      for (let j = 0; j < 3; j++) {
        cols[(i + j) * 3] = c.r;
        cols[(i + j) * 3 + 1] = c.g;
        cols[(i + j) * 3 + 2] = c.b;
      }
    }
    geo.setAttribute('color', new THREE.BufferAttribute(cols, 3));
    const g = new THREE.Group();
    const body = new THREE.Mesh(geo, toonMat(0xffffff, true));
    const line = new THREE.Mesh(geo, outlineMaterial);
    line.scale.setScalar(1.015);
    g.add(body, line);

    // bulutlar: yüzeye yayılmış yassı beyaz kümeler
    const rng = mulberry32(11);
    const cloudMat = new THREE.MeshToonMaterial({ color: 0xffffff, gradientMap: toonMat(0).gradientMap });
    const cg = new THREE.IcosahedronGeometry(1, 1);
    for (let i = 0; i < 34; i++) {
      const u = rng() * 2 - 1;
      const a = rng() * Math.PI * 2;
      const rr = Math.sqrt(1 - u * u);
      const n = new THREE.Vector3(Math.cos(a) * rr, u, Math.sin(a) * rr);
      const m = new THREE.Mesh(cg, cloudMat);
      m.position.copy(n).multiplyScalar(R * 1.035);
      m.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), n);
      const s = R * (0.03 + rng() * 0.04);
      m.scale.set(s * 2.0, s * 0.3, s * 0.8);
      g.add(m);
    }
    return g;
  }
}

function lerpColor(a: string, b: string, k: number): string {
  const ca = new THREE.Color(a);
  const cb = new THREE.Color(b);
  return `#${ca.lerp(cb, k).getHexString()}`;
}
