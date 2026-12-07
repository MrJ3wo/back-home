import * as THREE from 'three';
import './cinematic.css';
import type { AudioManager } from '../core/AudioManager';
import type { Player } from '../entities/Player';
import { Ship } from '../entities/Ship';
import { Cockpit } from './Cockpit';
import { Sky } from '../world/Sky';
import { outlineMaterial, toonMat } from '../world/Toon';
import { groundAt } from '../world/Terrain';

/**
 * Giriş sinematiği (~27 sn, atlanabilir).
 *  Perde 1 — uzay:  A) dışarıdan sakin bir Mars görevi, B) kokpit: astronot omuz üstü, alarm, pencere karadeliğe döner,
 *                   C) astronotun yüzüne yakın çekim, D) dışarıdan karadeliğe dalış, ışık patlaması.
 *  Perde 2 — gezegen: astronot enkazın yanında uyanır; kamera yüzden açılıp oyun kamerasına bağlanır.
 * Zamanlama sabit bir çizelgedir (update içinde saniyeye göre hesaplanır), bu yüzden atlama ve duraklama basit kalır.
 */

const CUT_IN = 3.4; // dış sakin çekim biter, kokpite geçilir
const ALARM = 5.2; // gerilim: alarm, sarsıntı, pencere karadeliğe döner
const CLOSE = 9.0; // astronotun yüzüne yakın çekim
const CUT_OUT = 11.0; // dışarıdan dalış
const SPACE_END = 14.4; // perde 1 biter, ışık patlaması → siyah
const BLACK_END = 15.4; // siyahta bekleme biter
const PLANET_LEN = 11.2;
const END = BLACK_END + PLANET_LEN;
const SKIP_FADE = 0.5;

interface Caption {
  t0: number;
  t1: number;
  text: string;
}
const CAPTIONS: Caption[] = [
  { t0: 0.8, t1: 3.2, text: 'Rutin bir Mars görevi olacaktı.' },
  { t0: 5.7, t1: 9.2, text: 'Sonra karadelik her şeyi içine çekti.' },
  { t0: BLACK_END + 1.6, t1: BLACK_END + 5.6, text: 'Dünya’dan milyarlarca ışık yılı uzakta, tanımadığın bir galakside uyandın.' },
  { t0: BLACK_END + 6.4, t1: BLACK_END + 10.6, text: 'Gemin hasarlı. Eve dönmek için parça toplaman gerek.' },
];

/** Dış dalış çekimi için kamera anahtarları: gemiye göre (ileri, yukarı, sağ) ofset ve görüş açısı. */
const PLUNGE: { t: number; f: number; u: number; r: number; fov: number }[] = [
  { t: CUT_OUT, f: -30, u: 8, r: -12, fov: 46 },
  { t: 12.6, f: -38, u: 3, r: -3, fov: 56 },
  { t: SPACE_END, f: -64, u: 0, r: 0, fov: 70 },
];

const smooth = (x: number): number => {
  const c = Math.min(1, Math.max(0, x));
  return c * c * (3 - 2 * c);
};
const lerp = (a: number, b: number, k: number): number => a + (b - a) * k;
const wrapPi = (a: number): number => Math.atan2(Math.sin(a), Math.cos(a));

export interface CinematicDeps {
  renderer: THREE.WebGLRenderer;
  scene: THREE.Scene; // gezegen sahnesi (ana)
  camera: THREE.PerspectiveCamera; // ana kamera
  player: Player;
  ship: Ship;
  audio: AudioManager;
}

export class IntroCinematic {
  active = false;
  private time = 0;
  private skipAt = -1;
  private resolve: (() => void) | null = null;

  // perde 1
  private space = new THREE.Scene();
  private spaceCam = new THREE.PerspectiveCamera(40, 1, 0.3, 1600);
  private spaceSky = new Sky();
  private pivot = new THREE.Group();
  private hero: Ship;
  private flame: THREE.Mesh;
  private mars: THREE.Group;
  private cockpit = new Cockpit();
  private baseQ = new THREE.Quaternion();
  private spin = new THREE.Quaternion();
  private dir = new THREE.Vector3(-0.55, 0.3, -0.78).normalize();
  private right = new THREE.Vector3();
  private up = new THREE.Vector3();

  // perde 2
  private goalCam = new THREE.PerspectiveCamera();
  private baseFov: number;
  private flags = { calm: false, drone: false, alarm: false, impact: false, awake: false, planet: false };
  private lastCaption = -1;

  // arayüz
  private root = document.createElement('div');
  private caption = document.createElement('p');
  private fade = document.createElement('div');
  private skipHint = document.createElement('div');

  constructor(private d: CinematicDeps) {
    this.baseFov = d.camera.fov;

    // uzay sahnesi: Sky (gezegenler + karadelik), ışık, gemi
    this.space.add(this.spaceSky.group);
    this.space.add(new THREE.HemisphereLight(0xffd9a8, 0x4b2e83, 0.8));
    const sun = new THREE.DirectionalLight(0xffc58a, 1.6);
    sun.position.set(6, 9, 7);
    this.space.add(sun);

    // Mars: arkada, sol altta; düz renkli yüzler + kenar çizgisi (oyunun karton diliyle)
    this.right.crossVectors(this.dir, new THREE.Vector3(0, 1, 0)).normalize();
    this.up.crossVectors(this.right, this.dir).normalize();
    this.mars = this.buildMars();
    this.space.add(this.mars);

    // Kokpit: ilk bakış yönü Mars'a (−dir); sonra pencere karadeliğe (+dir) döner
    const basis = new THREE.Matrix4();
    this.right.crossVectors(this.dir, new THREE.Vector3(0, 1, 0)).normalize();
    this.up.crossVectors(this.right, this.dir).normalize();
    basis.makeBasis(this.right.clone().negate(), this.up, this.dir);
    this.baseQ.setFromRotationMatrix(basis);
    this.cockpit.group.quaternion.copy(this.baseQ);
    this.cockpit.group.visible = false;
    this.space.add(this.cockpit.group);

    this.hero = new Ship(0, 0);
    this.hero.prepareForFlight(); // tam, onarılmış ve dik
    this.hero.group.position.set(0, -7.2, 0); // pivot gövdenin ortasında olsun
    this.hero.group.rotation.set(0, 0, 0);
    this.pivot.add(this.hero.group);
    this.flame = new THREE.Mesh(
      new THREE.ConeGeometry(0.9, 4.2, 6),
      new THREE.MeshBasicMaterial({ color: 0xffe3a0 }),
    );
    this.flame.rotation.x = Math.PI; // ucu geriye
    this.flame.position.set(0, -9.2, 0);
    this.pivot.add(this.flame);
    this.pivot.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), this.dir);
    this.space.add(this.pivot);

    this.right.crossVectors(this.dir, new THREE.Vector3(0, 1, 0)).normalize();
    this.up.crossVectors(this.right, this.dir).normalize();

    // arayüz katmanı
    this.root.className = 'cine';
    this.caption.className = 'cine-caption';
    this.fade.className = 'cine-fade';
    this.skipHint.className = 'cine-skip';
    this.skipHint.innerHTML = '<kbd>Boşluk</kbd> atla';
    const top = document.createElement('div');
    top.className = 'cine-bar top';
    const bottom = document.createElement('div');
    bottom.className = 'cine-bar bottom';
    this.root.append(this.fade, top, bottom, this.caption, this.skipHint);
    this.root.hidden = true;
    document.body.appendChild(this.root);
  }

  /** Sinematiği oynatır; bitince (ya da atlanınca) çözülür. */
  play(): Promise<void> {
    this.active = true;
    this.time = 0;
    this.skipAt = -1;
    this.lastCaption = -1;
    this.flags = { calm: false, drone: false, alarm: false, impact: false, awake: false, planet: false };
    this.caption.classList.remove('on');
    this.fade.style.opacity = '1';
    this.fade.style.background = '#000';
    this.root.hidden = false;
    this.root.classList.remove('out');
    void this.root.offsetWidth;
    this.root.classList.add('in');
    window.addEventListener('keydown', this.onKey, true);
    window.addEventListener('pointerdown', this.onPointer, true);
    this.d.audio.duck(true);
    return new Promise((res) => (this.resolve = res));
  }

  /** Yalnız geliştirme: zaman çizelgesinde belirli ana atla. */
  seek(t: number): void {
    this.time = t;
    this.flags.planet = false;
    this.flags.awake = t > BLACK_END + 0.6;
  }

  skip(): void {
    if (this.active && this.skipAt < 0) this.skipAt = this.time;
  }

  private onKey = (e: KeyboardEvent): void => {
    if (e.code === 'Space' || e.code === 'Escape' || e.code === 'Enter') {
      e.preventDefault();
      e.stopPropagation();
      this.skip();
    }
  };
  private onPointer = (): void => this.skip();

  // ---------- kare ----------

  update(dt: number): void {
    if (!this.active) return;
    this.time += dt;
    const t = this.time;

    if (this.skipAt >= 0) {
      const k = (t - this.skipAt) / SKIP_FADE;
      this.fade.style.background = '#000';
      this.fade.style.opacity = String(Math.min(1, k));
      this.caption.classList.remove('on');
      if (k >= 1) this.finish();
      return;
    }

    this.updateCaption(t);
    if (t < BLACK_END) this.updateSpace(t);
    else this.updatePlanet(t - BLACK_END);
    this.skipHint.classList.toggle('on', t > 1.5 && t < END - 2);
    if (t >= END) this.finish();
  }

  /** Aktif perdenin sahnesini çizer. */
  render(): void {
    const { renderer } = this.d;
    if (this.time < BLACK_END && this.skipAt < 0) {
      const size = renderer.getSize(new THREE.Vector2());
      const aspect = size.x / size.y;
      if (Math.abs(this.spaceCam.aspect - aspect) > 1e-3) {
        this.spaceCam.aspect = aspect;
        this.spaceCam.updateProjectionMatrix();
      }
      renderer.render(this.space, this.spaceCam);
    } else {
      renderer.render(this.d.scene, this.d.camera);
    }
  }

  private updateCaption(t: number): void {
    const i = CAPTIONS.findIndex((c) => t >= c.t0 && t < c.t1);
    if (i === this.lastCaption) return;
    this.lastCaption = i;
    if (i < 0) {
      this.caption.classList.remove('on');
    } else {
      this.caption.textContent = CAPTIONS[i].text;
      this.caption.classList.add('on');
    }
  }

  // ---------- perde 1: uzay ----------

  private updateSpace(t: number): void {
    const { audio } = this.d;
    if (!this.flags.calm) {
      this.flags.calm = true;
      audio.introCalm();
    }
    if (!this.flags.drone && t > ALARM - 0.3) {
      this.flags.drone = true;
      audio.introDrone(true); // gerilim
    }
    if (!this.flags.alarm && t > ALARM + 0.2) {
      this.flags.alarm = true;
      audio.introAlarm();
    }

    const interior = t >= CUT_IN && t < CUT_OUT;
    this.cockpit.group.visible = interior;
    this.pivot.visible = !interior;
    this.mars.rotation.y = t * 0.03;

    const cam = this.spaceCam;
    let fov = 40;
    // Karadelik: önce fark edilmez, pencere dönünce belirir, sonra dev olur.
    this.spaceSky.hole.scale.setScalar(1 + 5 * smooth((t - 5.8) / 7) ** 1.3);

    if (interior) {
      // kokpit sarsıntısı: alarmla birlikte artar
      const shake = t < ALARM ? 0.04 : 0.25 + 0.75 * smooth((t - ALARM) / 5);
      const sw = smooth((t - ALARM) / 3.8); // pencere Mars'tan karadeliğe döner
      this.spin.setFromAxisAngle(this.up, Math.PI * sw);
      this.cockpit.group.quaternion.copy(this.spin).multiply(this.baseQ);
      this.cockpit.group.updateMatrixWorld(true);
      this.cockpit.update(t, t > ALARM, sw, shake);

      let px: number;
      let py: number;
      let pz: number;
      let lx: number;
      let ly: number;
      let lz: number;
      if (t < CLOSE) {
        // omuz üstü: astronot ve pencere
        const k = (t - CUT_IN) / (CLOSE - CUT_IN);
        px = 1.7 - 0.25 * k;
        py = 3.0;
        pz = 3.2 - 0.3 * k;
        lx = -0.3;
        ly = 2.35;
        lz = -2.8;
        fov = 56;
      } else {
        // yakın çekim: ışıklı vizör ve kasket
        const k = (t - CLOSE) / (CUT_OUT - CLOSE);
        px = 0.45 - 0.08 * k;
        py = 2.5;
        pz = -1.15 + 0.12 * k; // yavaşça yaklaşır
        lx = 0;
        ly = 2.2;
        lz = 0.7;
        fov = 44;
      }
      cam.position.copy(this.cockpit.toWorld(px, py, pz));
      const jx = (Math.sin(t * 53) * 0.03 + Math.sin(t * 31) * 0.025) * shake;
      const jy = Math.cos(t * 47) * 0.03 * shake;
      cam.position.addScaledVector(this.right, jx).addScaledVector(this.up, jy);
      cam.lookAt(this.cockpit.toWorld(lx, ly, lz));
      cam.rotateZ(Math.sin(t * 9) * 0.02 * shake);
    } else {
      // dış çekimler: A (sakin) ve D (dalış)
      let f: number;
      let u: number;
      let r: number;
      if (t < CUT_IN) {
        this.pivot.position.copy(this.dir).multiplyScalar(3 * t);
        this.hero.group.rotation.y = 0.12 * t;
        this.flame.scale.set(1 + Math.sin(t * 40) * 0.12, 0.7, 1);
        f = 54 - 0.8 * t;
        r = 20;
        u = 7;
        fov = 38;
      } else {
        const tau = t - CUT_OUT;
        this.pivot.position.copy(this.dir).multiplyScalar(14 * tau + 6 * tau * tau);
        this.hero.group.rotation.y = 0.8 * tau + 0.25 * tau * tau * tau;
        const flick = 1 + Math.sin(t * 40) * 0.12;
        this.flame.scale.set(flick, 1.6 + tau * 0.4, flick);
        let i = 0;
        while (i < PLUNGE.length - 2 && t >= PLUNGE[i + 1].t) i++;
        const a = PLUNGE[i];
        const b = PLUNGE[i + 1];
        const k = smooth((t - a.t) / (b.t - a.t));
        f = lerp(a.f, b.f, k);
        u = lerp(a.u, b.u, k);
        r = lerp(a.r, b.r, k);
        fov = lerp(a.fov, b.fov, k);
      }
      // yutulma: son saniyelerde küçülüp kaybolur
      const gone = smooth((t - (SPACE_END - 1.7)) / 1.6);
      this.pivot.scale.setScalar(Math.max(0.001, 0.75 * (1 - gone)));
      cam.position
        .copy(this.pivot.position)
        .addScaledVector(this.dir, f)
        .addScaledVector(this.up, u)
        .addScaledVector(this.right, r);
      const shake = t < CUT_IN ? 0 : 0.7;
      cam.position.x += (Math.sin(t * 53) * 0.12 + Math.sin(t * 31) * 0.1) * shake;
      cam.position.y += Math.cos(t * 47) * 0.12 * shake;
      cam.lookAt(this.pivot.position.clone().addScaledVector(this.dir, 3));
    }
    if (Math.abs(cam.fov - fov) > 0.01) {
      cam.fov = fov;
      cam.updateProjectionMatrix();
    }
    this.spaceSky.update(cam, 1 / 60 + t * 0.002); // kamera yerleştikten sonra: Sky onu izler

    // Açılış (siyahtan) ve ışık patlaması: krem → siyah
    let op = 0;
    let color = '#fff0c8';
    if (t < 1.6) {
      op = 1 - smooth(t / 1.6);
      color = '#000';
    } else if (t > SPACE_END - 1.4 && t < SPACE_END) {
      op = smooth((t - (SPACE_END - 1.4)) / 1.3);
      if (!this.flags.impact && t > SPACE_END - 0.7) {
        this.flags.impact = true;
        audio.introImpact();
      }
    } else if (t >= SPACE_END) {
      op = 1;
      color = lerpColor('#fff0c8', '#000000', smooth((t - SPACE_END) / 0.9));
      if (this.flags.drone) {
        this.flags.drone = false;
        audio.introDrone(false);
      }
    }
    this.fade.style.background = color;
    this.fade.style.opacity = String(op);
  }

  /** Düz renkli yüzlerden Mars: koyu kızıl-kahve, açık ve koyu kuşaklar, kenar çizgili. */
  private buildMars(): THREE.Group {
    const R = 80;
    const geo = new THREE.IcosahedronGeometry(R, 2);
    const pos = geo.attributes.position;
    const cols = new Float32Array(pos.count * 3);
    const base = new THREE.Color(0xb9552f);
    const light = new THREE.Color(0xd98a58);
    const dark = new THREE.Color(0x8a3a24);
    const c = new THREE.Color();
    for (let i = 0; i < pos.count; i += 3) {
      // yüz merkezine göre sabit (deterministik) gürültü: üçgen başına tek renk
      const y = (pos.getY(i) + pos.getY(i + 1) + pos.getY(i + 2)) / 3 / R;
      const x = (pos.getX(i) + pos.getX(i + 1) + pos.getX(i + 2)) / 3 / R;
      const n = Math.sin(y * 7 + x * 3) * 0.5 + Math.sin(x * 11 - y * 5) * 0.5;
      c.copy(base);
      if (n > 0.35) c.lerp(light, Math.min(1, (n - 0.35) * 1.3));
      else if (n < -0.4) c.lerp(dark, Math.min(1, (-0.4 - n) * 1.3));
      if (y > 0.86) c.set(0xf0e2c8); // kutup başlığı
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
    line.scale.setScalar(1.03);
    g.add(body, line);
    // Geminin arkasında (kamera önden bakarken), solda ve aşağıda
    g.position
      .copy(this.dir)
      .multiplyScalar(-520)
      .addScaledVector(this.right, -215)
      .addScaledVector(this.up, -80);
    g.rotation.set(0.35, 0, 0.2);
    return g;
  }

  // ---------- perde 2: uyanış ----------

  private updatePlanet(u: number): void {
    const { camera, player, audio } = this.d;
    if (!this.flags.planet) {
      this.flags.planet = true;
      // oyun kamerasının bitiş konumunu bir kez hesapla
      player.updateCamera(this.goalCam, 0, true);
      camera.fov = 26;
      camera.updateProjectionMatrix();
    }
    if (!this.flags.awake && u > 0.6) {
      this.flags.awake = true;
      audio.introAwake();
    }
    const p = player.pos;
    const face = player.facing;
    const g = this.goalCam.position;
    const r1 = Math.hypot(g.x - p.x, g.z - p.z);
    const th1 = Math.atan2(g.x - p.x, g.z - p.z);
    const h1 = g.y - p.y;
    const r0 = 2.3;
    const th0 = face;
    const h0 = 1.75;

    const e = smooth((u - 0.5) / 9.6); // kamera hareketi
    const th = th0 + wrapPi(th1 - th0) * e;
    const r = lerp(r0, r1, e) + 2.2 * Math.sin(Math.PI * e); // açılırken biraz fazla geri çekilir
    const h = lerp(h0, h1, e) + 1.6 * Math.sin(Math.PI * e);
    const cam = camera;
    cam.position.set(p.x + Math.sin(th) * r, p.y + h, p.z + Math.cos(th) * r);
    cam.position.y = Math.max(cam.position.y, groundAt(cam.position.x, cam.position.z) + 0.8);
    // hafif nefes
    cam.position.y += Math.sin(u * 1.3) * 0.03;

    // Bakış: önce kask, sonra gemiye doğru süzülür, sonunda oyun kamerasının hedefi
    const ship = this.d.ship.group.position;
    const reveal = Math.sin(Math.PI * smooth((u - 1.5) / 7)) ** 1.5;
    const lx = lerp(p.x, ship.x, 0.55 * reveal);
    const lz = lerp(p.z, ship.z, 0.55 * reveal);
    const ly = lerp(lerp(p.y + 1.75, p.y + 1.4, e), ship.y + 5, 0.5 * reveal);
    cam.lookAt(lx, ly, lz);
    cam.fov = lerp(26, this.baseFov, smooth((u - 0.3) / 9));
    cam.updateProjectionMatrix();

    // Perdeyi aç / çubukları çek
    const open = smooth((u + 0.0) / 1.8); // siyahtan açılış
    this.fade.style.background = '#000';
    this.fade.style.opacity = String(1 - open);
    if (u > PLANET_LEN - 1.1) this.root.classList.add('out');
  }

  private finish(): void {
    if (!this.active) return;
    this.active = false;
    window.removeEventListener('keydown', this.onKey, true);
    window.removeEventListener('pointerdown', this.onPointer, true);
    const { audio, player, camera } = this.d;
    audio.introDrone(false);
    audio.duck(false);
    camera.fov = this.baseFov;
    camera.updateProjectionMatrix();
    player.updateCamera(camera, 0, true); // oyun kamerasına tam otur
    this.fade.style.opacity = '0';
    this.root.classList.add('out');
    this.caption.classList.remove('on');
    window.setTimeout(() => (this.root.hidden = true), 900);
    this.resolve?.();
    this.resolve = null;
  }
}

function lerpColor(a: string, b: string, k: number): string {
  const ca = new THREE.Color(a);
  const cb = new THREE.Color(b);
  return `#${ca.lerp(cb, k).getHexString()}`;
}
