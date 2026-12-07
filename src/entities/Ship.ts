import * as THREE from 'three';
import gsap from 'gsap';
import { PALETTE } from '../world/SceneSetup';
import { heightAt } from '../world/Terrain';
import { makeInstanced, outlined } from '../world/Toon';

export const SHIP_SCALE = 2.2;
const BROKEN = new THREE.Color(0xc4b9a8);
const WHOLE = new THREE.Color(PALETTE.cream);

const matOf = (g: THREE.Group): THREE.MeshToonMaterial => (g.children[0] as THREE.Mesh).material as THREE.MeshToonMaterial;

interface Hull {
  root: THREE.Group;
  tilt: THREE.Group;
  nose: THREE.Group;
  mats: THREE.MeshToonMaterial[];
  accents: { mat: THREE.MeshToonMaterial; full: THREE.Color; dull: THREE.Color }[];
}

/** Sivri hatlı, altıgen gövdeli low poly gemi; tabanı y=0. */
function buildHull(color: number, tiltZ: number, noseZ: number): Hull {
  const root = new THREE.Group();
  const tilt = new THREE.Group();
  const body = outlined(new THREE.CylinderGeometry(1.1, 1.5, 4.5, 6), color);
  body.position.y = 2.4;
  const nose = outlined(new THREE.ConeGeometry(1.1, 2.2, 6), color);
  nose.position.y = 5.75;
  nose.rotation.z = noseZ;
  const win = outlined(new THREE.BoxGeometry(0.7, 0.5, 0.4), 0x2a3a6a, false);
  win.position.set(0, 3.5, 1.25);
  // Gövdeyi saran renkli bant ve kokpit kubbesi
  const band = outlined(new THREE.CylinderGeometry(1.42, 1.5, 0.45, 6), PALETTE.teal, false);
  band.position.y = 1.0;
  const band2 = outlined(new THREE.CylinderGeometry(1.2, 1.28, 0.3, 6), PALETTE.teal, false);
  band2.position.y = 3.9;
  const dome = outlined(new THREE.SphereGeometry(0.62, 8, 6), 0x7fd6e8, false);
  dome.scale.set(1, 1.15, 0.8);
  dome.position.set(0, 3.5, 1.15);
  // Sırt yüzgeci, yan kapsüller ve anten
  const dorsal = outlined(new THREE.BoxGeometry(0.2, 2.2, 1.4), PALETTE.cream);
  dorsal.position.set(0, 3.3, -1.5);
  dorsal.rotation.x = -0.25;
  const podL = outlined(new THREE.CylinderGeometry(0.28, 0.35, 2.4, 6), 0x6b5a4a);
  podL.position.set(-1.45, 2.2, 0.55);
  const podR = podL.clone();
  podR.position.x = 1.45;
  const mast = outlined(new THREE.CylinderGeometry(0.04, 0.04, 1.3, 4), 0x6b5a4a, false);
  mast.position.set(0, 7.2, 0);
  const tip = outlined(new THREE.IcosahedronGeometry(0.16, 0), 0xe88fb0, false);
  tip.position.set(0, 7.9, 0);
  tilt.add(body, nose, win, dome, band, band2, dorsal, podL, podR, mast, tip);
  tilt.rotation.z = tiltZ;
  root.add(tilt);
  // Aksan parçaları: kırıkken soluk, onarılınca asıl rengine döner.
  const accents = [
    { mat: matOf(band), full: new THREE.Color(PALETTE.teal) },
    { mat: matOf(band2), full: new THREE.Color(PALETTE.teal) },
    { mat: matOf(dome), full: new THREE.Color(0x7fd6e8) },
    { mat: matOf(tip), full: new THREE.Color(0xe88fb0) },
  ].map((a) => ({ ...a, dull: a.full.clone().lerp(BROKEN, 0.75) }));
  for (const a of accents) a.mat.color.copy(a.dull);
  return { root, tilt, nose, mats: [matOf(body), matOf(nose), matOf(dorsal)], accents };
}

/** Oyuncunun gemisi: 3 parça eksik, her parça yerleştikçe görünür ve gemi canlanır. */
export class Ship {
  readonly group: THREE.Group;
  installed = 0;
  static readonly SLOTS = 3;
  private hull: Hull;
  private slots: THREE.Group[] = [];

  constructor(x: number, z: number) {
    this.hull = buildHull(BROKEN.getHex(), 0.05, 0.04);
    const engine = outlined(new THREE.CylinderGeometry(0.8, 1.05, 0.9, 6), 0x6b5a4a);
    engine.position.y = -0.1;
    const finL = outlined(new THREE.BoxGeometry(1.3, 1.5, 0.2), PALETTE.cream);
    finL.position.set(-1.6, 1, 0);
    finL.rotation.z = 0.35;
    const finR = outlined(new THREE.BoxGeometry(1.3, 1.5, 0.2), PALETTE.cream);
    finR.position.set(1.6, 1, 0);
    finR.rotation.z = -0.35;
    for (const s of [engine, finL, finR]) {
      s.visible = false;
      s.scale.setScalar(0.001);
      this.hull.tilt.add(s);
      this.slots.push(s);
    }
    this.group = this.hull.root;
    this.group.position.set(x, heightAt(x, z) - 0.2, z);
    this.group.rotation.y = 0.6;
    this.group.scale.setScalar(SHIP_SCALE);
    this.paint();
  }

  get complete(): boolean {
    return this.installed >= Ship.SLOTS;
  }

  install(): void {
    const s = this.slots[this.installed++];
    s.visible = true;
    gsap.to(s.scale, { x: 1, y: 1, z: 1, duration: 0.5, ease: 'back.out(2.2)' });
    this.paint();
  }

  /** Uçuş aşaması için gemiyi anında tam onarılmış, dik ve eksiksiz hâle getirir. */
  prepareForFlight(): void {
    this.hull.tilt.rotation.z = 0;
    this.hull.nose.rotation.z = 0;
    for (const s of this.slots) {
      gsap.killTweensOf(s.scale);
      s.visible = true;
      s.scale.setScalar(1);
    }
    this.installed = Ship.SLOTS;
    this.paint();
  }

  private paint(): void {
    const p = this.installed / Ship.SLOTS;
    for (const m of this.hull.mats) m.color.lerpColors(BROKEN, WHOLE, p);
    for (const a of this.hull.accents) a.mat.color.lerpColors(a.dull, a.full, p);
  }

  /** Gemiyi doğrult ve gökyüzüne kaldır; bitince onDone çağrılır. */
  takeOff(onDone: () => void): void {
    const tl = gsap.timeline({ onComplete: onDone });
    tl.to(this.hull.tilt.rotation, { z: 0, duration: 0.9, ease: 'power2.out' }, 0);
    tl.to(this.hull.nose.rotation, { z: 0, duration: 0.9, ease: 'power2.out' }, 0);
    tl.to(this.group.position, { y: this.group.position.y + 220, duration: 6, ease: 'power2.in' }, 1.4);
  }
}

const LOST_SCALE = 1.6;
const LOST_YAW = -0.8;

/** Enkaz yerel koordinatını (ölçeksiz) dünya XZ'sine çevirir. */
export function lostShipPoint(x: number, z: number, lx: number, lz: number): [number, number] {
  const c = Math.cos(LOST_YAW);
  const s = Math.sin(LOST_YAW);
  const sx = lx * LOST_SCALE;
  const sz = lz * LOST_SCALE;
  return [x + sx * c + sz * s, z - sx * s + sz * c];
}

/** Enkazın gövde, burun, kanat ve motorlarını kaplayan çarpışma daireleri (dünya koordinatı). */
export function lostShipColliders(x: number, z: number): { x: number; z: number; r: number }[] {
  // [yerel x, yerel z, yerel yarıçap]
  const local: [number, number, number][] = [
    [0, -3, 2.0], [0, -1, 2.0], [0, 1, 2.0], [0, 3, 2.0], // gövde
    [0, 4.8, 1.6], [0, 6.2, 0.9], // burun
    [-1, -4.3, 0.9], [1, -4.3, 0.9], // motorlar
    [-2.4, -0.5, 1.0], [-3.8, -0.5, 1.0], [-5.2, -0.5, 1.0], // sağlam kanat
    [2.6, -0.4, 1.0], [3.8, -0.3, 0.9], // kırık kanat
  ];
  return local.map(([lx, lz, lr]) => {
    const [wx, wz] = lostShipPoint(x, z, lx, lz);
    return { x: wx, z: wz, r: lr * LOST_SCALE };
  });
}

/** Kayıp astronotun gemisi: eski, yatay gövdeli mekik; solmuş, yosunlu, bir kanadı kırık. */
export function createLostShip(x: number, z: number): THREE.Group {
  const root = new THREE.Group();
  const ship = new THREE.Group();

  const hull = outlined(new THREE.CylinderGeometry(1.6, 1.9, 7, 8), 0xcdbfa6);
  hull.rotation.x = Math.PI / 2;
  hull.position.y = 1.9;
  const nose = outlined(new THREE.ConeGeometry(1.6, 3, 8), 0xcdbfa6);
  nose.rotation.x = Math.PI / 2 + 0.1; // hafif sarkık burun
  nose.position.set(0, 1.8, 5);
  const band = outlined(new THREE.CylinderGeometry(1.95, 1.95, 0.5, 8), 0x8a6a4a, false);
  band.rotation.x = Math.PI / 2;
  band.position.set(0, 1.9, -0.5);
  const cockpit = outlined(new THREE.SphereGeometry(1, 8, 6), 0x3a4a5a, false);
  cockpit.scale.set(1, 0.7, 1.4);
  cockpit.position.set(0, 3.0, 2.6);

  const wingL = outlined(new THREE.BoxGeometry(5, 0.25, 2.6), 0xb9ab92);
  wingL.position.set(-3.6, 1.3, -0.5);
  wingL.rotation.z = 0.2;
  const wingR = outlined(new THREE.BoxGeometry(3, 0.25, 2.2), 0xb9ab92); // kırık, kısalmış kanat
  wingR.position.set(3.0, 0.7, -0.4);
  wingR.rotation.set(0.15, 0.2, -0.65);
  const fin = outlined(new THREE.BoxGeometry(0.25, 2.4, 1.8), 0xa89a82);
  fin.position.set(0, 3.6, -3);
  fin.rotation.x = 0.15;
  const engL = outlined(new THREE.CylinderGeometry(0.55, 0.7, 1.2, 6), 0x5a5046);
  engL.rotation.x = Math.PI / 2;
  engL.position.set(-1, 1.5, -4);
  const engR = outlined(new THREE.CylinderGeometry(0.55, 0.7, 1.2, 6), 0x5a5046);
  engR.rotation.x = Math.PI / 2;
  engR.position.set(1, 1.5, -4);

  ship.add(hull, nose, band, cockpit, wingL, wingR, fin, engL, engR);
  // Yosun yamaları
  const moss: [number, number, number, number][] = [[-0.5, 3.5, 0.5, 1], [0.6, 3.5, -2, 0.8], [-3.4, 1.55, -0.5, 1], [-1.2, 3.5, -3, 0.6]];
  for (const [mx, my, mz, ms] of moss) {
    const m = outlined(new THREE.IcosahedronGeometry(0.8, 0), 0x6f9a78, false);
    m.position.set(mx, my, mz);
    m.scale.set(ms * 1.2, 0.3 * ms, ms);
    ship.add(m);
  }
  ship.rotation.set(-0.05, 0, 0.1);
  ship.position.y = -0.3;

  const g = new THREE.Group();
  g.add(ship);
  g.position.set(x, heightAt(x, z), z);
  g.rotation.y = LOST_YAW;
  g.scale.setScalar(LOST_SCALE);
  root.add(g);

  // Not kutusu ve kâğıt
  const cx = x + 6;
  const cz = z + 5;
  const cy = heightAt(cx, cz);
  const crate = outlined(new THREE.BoxGeometry(1, 0.7, 1), 0x8a6a4a);
  crate.position.set(cx, cy + 0.3, cz);
  crate.rotation.y = 0.4;
  const paper = outlined(new THREE.BoxGeometry(0.6, 0.05, 0.8), PALETTE.cream, false);
  paper.position.set(cx, cy + 0.68, cz);
  paper.rotation.set(0.05, 0.7, 0.04);
  // Kutunun üstünde dinlenen kask ve yanında solmuş bir bayrak: burada biri yaşamış.
  const helmet = outlined(new THREE.SphereGeometry(0.4, 8, 6), PALETTE.cream);
  helmet.position.set(cx - 0.15, cy + 1.05, cz + 0.15);
  const visor = outlined(new THREE.BoxGeometry(0.4, 0.2, 0.15), 0x2a3a6a, false);
  visor.position.set(cx - 0.15, cy + 1.05, cz + 0.5);
  const pole = outlined(new THREE.CylinderGeometry(0.06, 0.06, 3.4, 5), 0x8a6a4a, false);
  pole.position.set(cx + 1.8, cy + 1.6, cz - 1);
  const flag = outlined(new THREE.BoxGeometry(1.3, 0.8, 0.05), 0xc99aa8, false);
  flag.position.set(cx + 2.45, cy + 2.9, cz - 1);
  flag.rotation.z = -0.1;
  root.add(crate, paper, helmet, visor, pole, flag);

  const N = 12;
  const pts: [number, number][] = [];
  for (let i = 0; i < N; i++) {
    const a = (i / N) * Math.PI * 2 + (i % 3) * 0.3;
    const r = 8 + (i % 4) * 1.6;
    pts.push([x + Math.cos(a) * r, z + Math.sin(a) * r]);
  }
  root.add(
    makeInstanced(new THREE.CylinderGeometry(0.06, 0.08, 1, 5), PALETTE.teal, N, (i, d) => {
      d.position.set(pts[i][0], heightAt(pts[i][0], pts[i][1]) + 0.5, pts[i][1]);
    }, false),
    makeInstanced(new THREE.IcosahedronGeometry(0.38, 0), 0xe88fb0, N, (i, d) => {
      d.position.set(pts[i][0], heightAt(pts[i][0], pts[i][1]) + 1.1, pts[i][1]);
    }, false),
  );
  return root;
}
