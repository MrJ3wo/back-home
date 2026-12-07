import * as THREE from 'three';
import { PALETTE } from '../world/SceneSetup';
import { outlineMaterial, toonMat } from '../world/Toon';
import type { PhaseDef } from './phases';
import { buildPattern, patternGap, pickPatternKind } from './patterns';

export interface Item {
  x: number;
  y: number;
  z: number;
  r: number;
  alive: boolean;
  hit: boolean; // taşa bir kez çarpıldı (aynı taş iki kez sayılmasın)
  rx: number;
  ry: number;
  spin: number;
  vx: number; // ileri gidilen birim mesafe başına yanal sürüklenme (dev kaya / meteor)
  vy: number;
  vz: number; // dünya akışına ek ileri hız (birim/sn): meteorlar daha hızlı gelir
}

const SPAWN_Z = -420; // gemi z=0'da; nesneler +Z'ye doğru akar
const DESPAWN_Z = 25;
const AST_POOL = 220;
const CRY_POOL = 40;
const LANTERN_POOL = 6;
const RING_POOL = 16;
const METEOR_POOL = 24;
const GIANT_POOL = 3;
const METEOR_VZ = 42;
/** Meteor kuyruğu katmanları: dıştan içe kızıl alev, turuncu, sıcak çekirdek (uzunluk, yarıçap çarpanı, renk, saydamlık). */
const TAILS = [
  { len: 26, rad: 1.1, color: 0xff4a1a, op: 0.32 },
  { len: 16, rad: 0.7, color: 0xff9a2e, op: 0.55 },
  { len: 8, rad: 0.36, color: 0xfff0b0, op: 0.85 },
];

/** Yanan meteor parçası: girintili, yüzleri kömürleşmiş kahve / kor turuncu / sıcak sarı karışık. */
function meteorGeometry(): THREE.BufferGeometry {
  const g = new THREE.IcosahedronGeometry(1, 1);
  const p = g.attributes.position as THREE.BufferAttribute;
  const v = new THREE.Vector3();
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i).normalize();
    const n = Math.sin(v.x * 5.3 + 0.7) * Math.cos(v.y * 4.1) + Math.sin(v.z * 6.1 + v.x * 3.0) * 0.6;
    v.multiplyScalar(0.78 + 0.22 * (n * 0.5 + 0.5) + 0.12 * Math.sin(v.y * 9.0));
    p.setXYZ(i, v.x * 1.1, v.y * 0.92, v.z);
  }
  g.computeVertexNormals();
  const cols = new Float32Array(p.count * 3);
  const char = new THREE.Color(0x3b2a22);
  const rust = new THREE.Color(0x7a3a1c);
  const ember = new THREE.Color(0xff6a22);
  const hot = new THREE.Color(0xffc45a);
  const c = new THREE.Color();
  for (let i = 0; i < p.count; i += 3) {
    const x = (p.getX(i) + p.getX(i + 1) + p.getX(i + 2)) / 3;
    const y = (p.getY(i) + p.getY(i + 1) + p.getY(i + 2)) / 3;
    const z = (p.getZ(i) + p.getZ(i + 1) + p.getZ(i + 2)) / 3;
    const n = Math.sin(x * 7.1 + y * 3.3) * Math.sin(z * 6.3 + x * 2.2) * 0.5 + 0.5; // 0..1, deterministik
    if (n > 0.82) c.copy(hot);
    else if (n > 0.62) c.copy(ember);
    else if (n > 0.42) c.copy(rust);
    else c.copy(char);
    for (let j = 0; j < 3; j++) {
      cols[(i + j) * 3] = c.r;
      cols[(i + j) * 3 + 1] = c.g;
      cols[(i + j) * 3 + 2] = c.b;
    }
  }
  g.setAttribute('color', new THREE.BufferAttribute(cols, 3));
  return g;
}

/** Çatlak, girintili dev kaya geometrisi (aynı köşe aynı bozulmayı alır: yırtık olmaz). */
function giantGeometry(): THREE.BufferGeometry {
  const g = new THREE.IcosahedronGeometry(1, 2);
  const p = g.attributes.position as THREE.BufferAttribute;
  const v = new THREE.Vector3();
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i).normalize();
    const n = Math.sin(v.x * 4.1 + 1.3) * Math.cos(v.y * 3.7) + Math.sin(v.z * 5.3 + v.x * 2.1) * 0.7;
    v.multiplyScalar(0.82 + 0.17 * n);
    p.setXYZ(i, v.x, v.y * 0.9, v.z);
  }
  g.computeVertexNormals();
  return g;
}
const LANTERN_LOOKAHEAD = 300;
const AST_RATE = 0.12; // birim mesafe başına (yoğunluk 1'de)
const CRY_RATE = 0.06;

function makeItems(n: number): Item[] {
  return Array.from({ length: n }, () => ({ x: 0, y: 0, z: 0, r: 1, alive: false, hit: false, rx: 0, ry: 0, spin: 0, vx: 0, vy: 0, vz: 0 }));
}

/** Kenar çizgili tek bir instanced katman: gövde + ters çevrilmiş kopya (2 draw call). */
class Layer {
  readonly body: THREE.InstancedMesh;
  readonly line: THREE.InstancedMesh;

  constructor(geo: THREE.BufferGeometry, mat: THREE.Material, count: number) {
    this.body = new THREE.InstancedMesh(geo, mat, count);
    this.line = new THREE.InstancedMesh(geo, outlineMaterial, count);
    this.body.frustumCulled = this.line.frustumCulled = false;
  }
}

/** Üretilen her taş/kristal/halka kaydedilir: ölünce geri sarılan bölüm aynen tekrar oynatılır. */
interface SpawnRec {
  ph: number;
  d: number; // doğduğu andaki evre içi mesafe
  kind: 'ast' | 'cry' | 'ring';
  x: number;
  y: number;
  r: number;
  z: number; // doğuş z'si
}

/** Uçuşun dünyası: gemiye doğru akan, havuzlu taşlar, kristaller ve fenerler. */
export class Field {
  readonly asteroids = makeItems(AST_POOL);
  readonly crystals = makeItems(CRY_POOL);
  readonly lanterns = makeItems(LANTERN_POOL);
  readonly rings = makeItems(RING_POOL);
  readonly meteors = makeItems(METEOR_POOL);
  readonly giants = makeItems(GIANT_POOL);
  /** Çarpışma kontrolü yapılan tüm engel havuzları. */
  readonly hazards: Item[][];
  private tails: THREE.InstancedMesh[] = [];
  private log: SpawnRec[] = [];
  private cursor = 0; // log'da sıradaki tekrar oynatılacak kayıt; log.length ise yeni üretim
  private clock = 0;
  private meteorLayer: Layer;
  private giantLayer: Layer;
  private layers: Layer[];
  private astLayer: Layer;
  private cryLayer: Layer;
  private lanLayer: Layer;
  private ringLayer: Layer;
  private d = new THREE.Object3D();
  private astAcc = 0;
  private cryAcc = 0;
  /** Zorluk: taş yoğunluğu çarpanı (kalıp sıklığı ve rastgele taşlar). */
  densityMul = 1;
  private patDist = 0; // son kalıptan beri kat edilen mesafe
  private nextGap = 0; // bir sonraki kalıp için gereken mesafe (0 = hemen)
  private spawned = new Set<string>();
  private disposables: { dispose(): void }[] = [];

  constructor(private scene: THREE.Scene) {
    const ag = new THREE.IcosahedronGeometry(1, 0);
    const cg = new THREE.OctahedronGeometry(0.7, 0);
    const lg = new THREE.IcosahedronGeometry(1, 1);
    const am = toonMat(0x9a8068);
    const cm = toonMat(PALETTE.orange);
    const lm = new THREE.MeshBasicMaterial({ color: 0xfff0c8 });
    const rg = new THREE.TorusGeometry(1, 0.15, 8, 32);
    const rm = new THREE.MeshBasicMaterial({ color: 0x6ff0dc });
    this.astLayer = new Layer(ag, am, AST_POOL);
    this.cryLayer = new Layer(cg, cm, CRY_POOL);
    this.lanLayer = new Layer(lg, lm, LANTERN_POOL);
    this.ringLayer = new Layer(rg, rm, RING_POOL);
    const mg = meteorGeometry();
    const mm = new THREE.MeshBasicMaterial({ vertexColors: true, fog: false });
    this.meteorLayer = new Layer(mg, mm, METEOR_POOL);
    const gg = giantGeometry();
    const gm = new THREE.MeshToonMaterial({ color: 0x5a4636, gradientMap: (toonMat(0).gradientMap as THREE.Texture), emissive: 0x2a0e06 });
    this.giantLayer = new Layer(gg, gm, GIANT_POOL);
    const tg = new THREE.ConeGeometry(1, 1, 6, 1, true);
    tg.translate(0, 0.5, 0);
    for (const t of TAILS) {
      const mat = new THREE.MeshBasicMaterial({ color: t.color, transparent: true, opacity: t.op, fog: false, depthWrite: false, blending: THREE.AdditiveBlending });
      const im = new THREE.InstancedMesh(tg, mat, METEOR_POOL);
      im.frustumCulled = false;
      scene.add(im);
      this.tails.push(im);
      this.disposables.push(mat);
    }
    this.layers = [this.astLayer, this.cryLayer, this.lanLayer, this.ringLayer, this.meteorLayer, this.giantLayer];
    this.hazards = [this.asteroids, this.meteors, this.giants];
    for (const l of this.layers) scene.add(l.body, l.line);
    this.disposables.push(ag, cg, lg, am, cm, lm, rg, rm, mg, mm, gg, gm, tg);
    this.hideAll();
  }

  update(dt: number, shipSpeed: number, phase: PhaseDef, phaseDist: number): void {
    this.clock += dt;
    const move = shipSpeed * dt;
    this.advance(this.asteroids, move, dt);
    this.advance(this.crystals, move, dt);
    this.advance(this.lanterns, move, dt);
    this.advance(this.rings, move, dt);
    this.advance(this.meteors, move, dt);
    this.advance(this.giants, move, dt);

    if (this.cursor < this.log.length) {
      // Geri sarıldıktan sonra: daha önce üretilen düzen aynen tekrar gelir (üretici dondurulur)
      while (this.cursor < this.log.length) {
        const r = this.log[this.cursor];
        if (r.ph !== phase.id || r.d > phaseDist) break;
        this.place(r, r.z + (phaseDist - r.d));
        this.cursor++;
      }
    } else {
      this.generate(dt, move, phase, phaseDist);
    }
    this.spawnLanterns(phase, phaseDist);

    this.write(this.astLayer, this.asteroids, dt, true);
    this.write(this.cryLayer, this.crystals, dt, true);
    this.write(this.lanLayer, this.lanterns, dt, false);
    this.write(this.ringLayer, this.rings, dt, false);
    this.write(this.meteorLayer, this.meteors, dt, true);
    this.write(this.giantLayer, this.giants, dt, true);
    this.writeTails();
  }

  /** Yeni düzen üretir ve kaydeder. */
  private generate(_dt: number, move: number, phase: PhaseDef, phaseDist: number): void {
    const emit = (kind: SpawnRec['kind'], x: number, y: number, r: number, z: number): void => {
      const rec: SpawnRec = { ph: phase.id, d: phaseDist, kind, x, y, r, z };
      this.log.push(rec);
      this.cursor = this.log.length;
      this.place(rec, z);
    };
    // Tasarlanmış engel kalıbı (duvar/slalom/tünel/kristal nehri): aralıklarla, evre yoğunluğuna göre.
    this.patDist += move;
    if (this.patDist >= this.nextGap) {
      const p = buildPattern(pickPatternKind(phase.id, Math.random), Math.random);
      for (const i of p.items) emit(i.kind, i.x, i.y, i.r, SPAWN_Z - i.dz);
      this.patDist = 0;
      this.nextGap = p.length + patternGap(phase.asteroidDensity * this.densityMul);
    }

    // Rastgele taşlar yalnız koridorun dışında (görsel zenginlik); kalıpların rotasını bozmaz.
    this.astAcc += move * AST_RATE * phase.asteroidDensity * this.densityMul * 0.6;
    while (this.astAcc >= 1) {
      this.astAcc -= 1;
      const side = Math.random() < 0.5 ? -1 : 1;
      const wide = Math.random() < 0.7;
      const x = wide ? side * (15 + Math.random() * 14) : (Math.random() - 0.5) * 48;
      const y = wide ? (Math.random() - 0.5) * 28 : (Math.random() < 0.5 ? -1 : 1) * (10 + Math.random() * 5);
      emit('ast', x, y, 1.5 + Math.random() * 3, SPAWN_Z - Math.random() * 40);
    }
    this.cryAcc += move * CRY_RATE * phase.crystalDensity;
    while (this.cryAcc >= 1) {
      this.cryAcc -= 1;
      emit('cry', (Math.random() - 0.5) * 22, (Math.random() - 0.5) * 12, 0.9, SPAWN_Z - Math.random() * 40);
    }
  }

  private place(r: SpawnRec, z: number): void {
    const pool = r.kind === 'ast' ? this.asteroids : r.kind === 'ring' ? this.rings : this.crystals;
    const it = this.spawn(pool, r.x, r.y, r.r, z);
    if (it && r.kind === 'ring') it.spin = it.rx = it.ry = 0;
  }

  /**
   * Ölüm sonrası: havuzlar boşalır; geri sarılan evre mesafesinden (`dist`) itibaren kayıtlı düzen aynen yeniden kurulur,
   * görüş alanındaki nesneler hemen yerine konur. Hiç kayıt yoksa (ilk geçiş) yeni üretim sürer.
   */
  reset(phaseId: number, dist: number): void {
    for (const items of [this.asteroids, this.crystals, this.lanterns, this.rings, this.meteors, this.giants]) for (const it of items) it.alive = false;
    this.spawned.clear();
    let c = this.log.findIndex((r) => r.ph > phaseId || (r.ph === phaseId && r.d > dist));
    if (c < 0) c = this.log.length;
    for (let i = 0; i < c; i++) {
      const r = this.log[i];
      if (r.ph !== phaseId) continue;
      const z = r.z + (dist - r.d);
      if (z <= DESPAWN_Z && z > SPAWN_Z - 45) this.place(r, z);
    }
    this.cursor = c;
  }

  /** Dev kaya: bir kenardan başlayıp koridoru yavaşça süpürür; karşı kenar güvenlidir. */
  spawnGiant(side: number, y: number, dist = -SPAWN_Z): void {
    const it = this.spawn(this.giants, side * 27, y, 7.5, -dist, (-side * 32) / dist, 0);
    if (it) it.spin = 0.18;
  }

  /** Meteor: çapraz süzülen tek taş; hedef (tx,ty) noktasına yaklaşık `dist` birimde varır. */
  spawnMeteor(tx: number, ty: number, side: number, dist = 190): void {
    const it = this.spawn(this.meteors, tx + side * 16, ty + 5, 2.1, -dist, (-side * 16) / dist, -5 / dist);
    if (it) it.vz = METEOR_VZ;
  }

  collectCrystal(index: number): void {
    this.crystals[index].alive = false;
  }

  dispose(): void {
    for (const t of this.tails) {
      this.scene.remove(t);
      t.dispose();
    }
    for (const l of this.layers) {
      this.scene.remove(l.body, l.line);
      l.body.dispose();
      l.line.dispose();
    }
    for (const x of this.disposables) x.dispose();
  }

  private advance(items: Item[], move: number, dt: number): void {
    for (const it of items) {
      if (!it.alive) continue;
      const dz = move + it.vz * dt;
      it.z += dz;
      it.x += it.vx * dz;
      it.y += it.vy * dz;
      if (it.z > DESPAWN_Z) it.alive = false;
    }
  }

  private spawn(items: Item[], x: number, y: number, r: number, z = SPAWN_Z - Math.random() * 40, vx = 0, vy = 0): Item | null {
    const it = items.find((q) => !q.alive);
    if (!it) return null;
    it.vx = vx;
    it.vy = vy;
    it.vz = 0;
    it.x = x;
    it.y = y;
    it.z = z;
    it.r = r;
    it.hit = false;
    it.rx = Math.random() * 6;
    it.ry = Math.random() * 6;
    it.spin = (Math.random() - 0.5) * 1.2;
    it.alive = true;
    return it;
  }

  /** Fener, evre içi `at` mesafesinde gemiyi geçecek şekilde ileriden gelir; koridorun içinde durur. */
  private spawnLanterns(phase: PhaseDef, phaseDist: number): void {
    phase.lanterns.forEach((l, i) => {
      const key = `${phase.id}:${l.at}`;
      const ahead = l.at - phaseDist;
      if (this.spawned.has(key) || ahead < 0 || ahead > LANTERN_LOOKAHEAD) return;
      const it = this.lanterns.find((q) => !q.alive);
      if (!it) return;
      this.spawned.add(key);
      it.x = Math.sin(i * 2.1 + phase.id) * 7;
      it.y = Math.cos(i * 1.7 + phase.id) * 3.5;
      it.z = -ahead;
      it.r = 1.3;
      it.rx = it.ry = 0;
      it.spin = 0.6;
      it.alive = true;
    });
  }

  private write(layer: Layer, items: Item[], dt: number, tumble: boolean): void {
    const d = this.d;
    for (let i = 0; i < items.length; i++) {
      const it = items[i];
      const s = it.alive ? it.r : 0;
      if (it.alive) {
        it.rx += it.spin * dt;
        it.ry += it.spin * 0.7 * dt;
      }
      d.position.set(it.x, it.y, it.z);
      d.rotation.set(tumble ? it.rx : 0, it.ry, 0);
      d.scale.setScalar(s);
      d.updateMatrix();
      layer.body.setMatrixAt(i, d.matrix);
      d.scale.setScalar(s * 1.07);
      d.updateMatrix();
      layer.line.setMatrixAt(i, d.matrix);
    }
    layer.body.instanceMatrix.needsUpdate = true;
    layer.line.instanceMatrix.needsUpdate = true;
  }

  /** Meteor kuyrukları: hareketin tersine uzanan, titreşen üç katmanlı alev (toplamalı karışım parlak görünür). */
  private writeTails(): void {
    const d = this.d;
    const up = new THREE.Vector3(0, 1, 0);
    const dir = new THREE.Vector3();
    for (let i = 0; i < this.meteors.length; i++) {
      const m = this.meteors[i];
      if (m.alive) {
        dir.set(-m.vx, -m.vy, -1).normalize();
        d.quaternion.setFromUnitVectors(up, dir);
      }
      this.tails.forEach((t, k) => {
        if (!m.alive) {
          d.scale.setScalar(0);
        } else {
          const def = TAILS[k];
          const flick = 1 + 0.12 * Math.sin(this.clock * 31 + i * 1.7 + k * 2.1);
          d.position.set(m.x, m.y, m.z);
          d.scale.set(m.r * def.rad * (1 + 0.06 * Math.sin(this.clock * 23 + k)), def.len * flick * (m.r / 2.1) ** 0.5, m.r * def.rad);
        }
        d.updateMatrix();
        t.setMatrixAt(i, d.matrix);
      });
      d.quaternion.identity();
    }
    for (const t of this.tails) t.instanceMatrix.needsUpdate = true;
  }

  private hideAll(): void {
    const d = this.d;
    d.scale.setScalar(0);
    d.updateMatrix();
    for (const l of this.layers) {
      for (let i = 0; i < l.body.count; i++) {
        l.body.setMatrixAt(i, d.matrix);
        l.line.setMatrixAt(i, d.matrix);
      }
    }
  }
}
