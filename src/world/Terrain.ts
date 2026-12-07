import * as THREE from 'three';
import { mulberry32 } from './rng';
import { toonMat } from './Toon';
import { PALETTE } from './SceneSetup';

/** Yüzen ada: tepeler, kraterler, kenarda kayalık sırt ve altta sarkan kaya. */
export const TERRAIN_RADIUS = 60;
const EDGE_Y = -4;

const CRATERS = [
  { x: 18, z: 10, r: 9, d: 2.2 },
  { x: -22, z: -20, r: 12, d: 3 },
  { x: 25, z: -35, r: 8, d: 2 },
  { x: -30, z: 30, r: 10, d: 2.5 },
];

function hash(ix: number, iz: number): number {
  let h = Math.imul(ix, 374761393) + Math.imul(iz, 668265263);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

function vnoise(x: number, z: number): number {
  const ix = Math.floor(x);
  const iz = Math.floor(z);
  let fx = x - ix;
  let fz = z - iz;
  fx = fx * fx * (3 - 2 * fx);
  fz = fz * fz * (3 - 2 * fz);
  const a = hash(ix, iz);
  const b = hash(ix + 1, iz);
  const c = hash(ix, iz + 1);
  const d = hash(ix + 1, iz + 1);
  return a + (b - a) * fx + (c - a) * fz + (a - b - c + d) * fx * fz;
}

function fbm(x: number, z: number): number {
  return vnoise(x, z) * 0.55 + vnoise(x * 2, z * 2) * 0.3 + vnoise(x * 4, z * 4) * 0.15;
}

function smooth(a: number, b: number, x: number): number {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
}

/** Kuzeyde, tepesinde gemi parçası olan yumuşak tepe. */
export const HILL = { x: 10, z: 30, r: 14, flat: 3, top: 5 };

/** Doğuda atlama parkuru: bu çizgi boyunca zemin düzlenir, üstüne sütunlar dikilir. */
export const PARK_START: [number, number] = [16, -6];
export const PARK_END: [number, number] = [34, -22];
const PARK_Y = 0.5;

function distToSegment(x: number, z: number, a: [number, number], b: [number, number]): number {
  const abx = b[0] - a[0];
  const abz = b[1] - a[1];
  const t = Math.min(1, Math.max(0, ((x - a[0]) * abx + (z - a[1]) * abz) / (abx * abx + abz * abz)));
  return Math.hypot(x - (a[0] + abx * t), z - (a[1] + abz * t));
}

/** Zemin yüksekliği: hem görüntü hem oyuncu/kamera çarpışması bunu kullanır. */
export function heightAt(x: number, z: number): number {
  const r = Math.hypot(x, z);
  let h = (fbm(x * 0.045, z * 0.045) - 0.5) * 11 + (fbm(x * 0.13 + 50, z * 0.13) - 0.5) * 1.6;
  h *= smooth(5, 16, Math.hypot(x, z - 3)); // doğuş alanı düz
  h *= smooth(6, 14, Math.hypot(x + 9, z + 5)); // gemi alanı düz
  for (let i = 0; i < CRATERS.length; i++) {
    const c = CRATERS[i];
    const d = Math.hypot(x - c.x, z - c.z) / c.r;
    if (d < 1) h -= (1 - d * d) * c.d;
    h += Math.exp(-(d - 1.05) * (d - 1.05) * 18) * c.d * 0.5;
  }
  // Parkur koridoru düz, tepe sabit yükseklikte
  h += (PARK_Y - h) * (1 - smooth(5, 12, distToSegment(x, z, PARK_START, PARK_END)));
  h += (HILL.top - h) * (1 - smooth(HILL.flat, HILL.r, Math.hypot(x - HILL.x, z - HILL.z)));
  // Kenarda kısmen kapalı kayalık sırt: arada boşluklar kalır, uzay görünür.
  h += smooth(32, 48, r) * Math.max(0, fbm(x * 0.03 + 9, z * 0.03 + 9) - 0.42) * 24;
  const edge = smooth(TERRAIN_RADIUS - 6, TERRAIN_RADIUS, r);
  return h + (EDGE_Y - h) * edge;
}

export interface Platform {
  x: number;
  z: number;
  r: number;
  top: number;
}

/** Parkur sütunları: üstüne zıplanır, yandan geçilmez. Basamak 1.0, yatay boşluk ~1.5-2. */
export const PLATFORMS: Platform[] = (() => {
  const dx = PARK_END[0] - PARK_START[0];
  const dz = PARK_END[1] - PARK_START[1];
  const len = Math.hypot(dx, dz);
  const ux = dx / len;
  const uz = dz / len;
  const list: Platform[] = [];
  const N = 5;
  for (let i = 1; i <= N; i++) {
    const side = i === N ? 0 : i % 2 ? 1.0 : -1.0; // hafif zikzak
    const d = (i / N) * len;
    list.push({
      x: PARK_START[0] + ux * d - uz * side,
      z: PARK_START[1] + uz * d + ux * side,
      r: i === N ? 2.6 : 1.7,
      top: PARK_Y + 1.2 + (i - 1) * 1.0,
    });
  }
  return list;
})();

/** Oyuncunun sütunun üstünde sayılması için en fazla bu kadar altında olabilir. */
export const PLAT_TOL = 0.3;

/** heightAt + sütun üstleri. y: oyuncunun (önceki) yüksekliği; sütun yalnızca üstündeyse zemin sayılır. */
export function groundAt(x: number, z: number, y = Infinity): number {
  let g = heightAt(x, z);
  for (let i = 0; i < PLATFORMS.length; i++) {
    const p = PLATFORMS[i];
    if (p.top > g && y >= p.top - PLAT_TOL && Math.hypot(x - p.x, z - p.z) <= p.r - 0.1) g = p.top;
  }
  return g;
}

const BANDS = [0x7a5232, PALETTE.cardboard, 0xc79a68, 0xdcb887];

function bandColor(h: number, r: number): number {
  if (r > TERRAIN_RADIUS - 5) return PALETTE.darkCardboard;
  if (h < -0.8) return BANDS[0];
  if (h < 1.5) return BANDS[1];
  if (h < 3.5) return BANDS[2];
  return BANDS[3];
}

export function createTerrain(): THREE.Group {
  const R = TERRAIN_RADIUS;
  const RINGS = 44;
  const SEG = 96;
  const rng = mulberry32(21);
  const vx = new Float32Array((RINGS + 1) * SEG);
  const vy = new Float32Array((RINGS + 1) * SEG);
  const vz = new Float32Array((RINGS + 1) * SEG);
  const step = R / RINGS;
  for (let i = 0; i <= RINGS; i++) {
    for (let j = 0; j < SEG; j++) {
      const inner = i > 0 && i < RINGS;
      const ang = ((j + (i % 2) * 0.5 + (inner ? (rng() - 0.5) * 0.5 : 0)) / SEG) * Math.PI * 2;
      const rad = i * step + (inner ? (rng() - 0.5) * step * 0.6 : 0);
      const k = i * SEG + j;
      vx[k] = Math.cos(ang) * rad;
      vz[k] = Math.sin(ang) * rad;
      vy[k] = heightAt(vx[k], vz[k]);
    }
  }

  const idx: number[] = [];
  for (let i = 0; i < RINGS; i++) {
    for (let j = 0; j < SEG; j++) {
      const a = i * SEG + j;
      const b = i * SEG + ((j + 1) % SEG);
      const c = (i + 1) * SEG + j;
      const d = (i + 1) * SEG + ((j + 1) % SEG);
      idx.push(a, b, c, b, d, c);
    }
  }

  const pos = new Float32Array(idx.length * 3);
  const col = new Float32Array(idx.length * 3);
  const color = new THREE.Color();
  for (let t = 0; t < idx.length; t += 3) {
    let h = 0;
    let rr = 0;
    for (let k = 0; k < 3; k++) {
      const v = idx[t + k];
      h += vy[v] / 3;
      rr += Math.hypot(vx[v], vz[v]) / 3;
    }
    color.setHex(bandColor(h, rr)).multiplyScalar(0.93 + rng() * 0.12);
    for (let k = 0; k < 3; k++) {
      const v = idx[t + k];
      const o = (t + k) * 3;
      pos[o] = vx[v];
      pos[o + 1] = vy[v];
      pos[o + 2] = vz[v];
      col[o] = color.r;
      col[o + 1] = color.g;
      col[o + 2] = color.b;
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
  geo.computeVertexNormals(); // üçgen başına ayrı köşe: düz (faceted) gölge
  const top = new THREE.Mesh(geo, toonMat(0xffffff, true));
  top.receiveShadow = true;

  // Altta sarkan kayalık: ucu aşağı bakan, köşeleri sarsılmış koni
  const cone = new THREE.ConeGeometry(R, 34, 14, 3).toNonIndexed();
  const p = cone.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i);
    const y = p.getY(i);
    const z = p.getZ(i);
    const j = 1 + (hash(Math.round(x * 10), Math.round(z * 10) + Math.round(y * 7)) - 0.5) * 0.35;
    const inner = y < 16 ? 1 : 0; // üst kenarı sabit tut
    p.setXYZ(i, x * (inner ? j : 1), y, z * (inner ? j : 1));
  }
  cone.rotateX(Math.PI);
  cone.translate(0, EDGE_Y - 17, 0);
  cone.computeVertexNormals();
  const under = new THREE.Mesh(cone, toonMat(PALETTE.darkCardboard));

  const g = new THREE.Group();
  g.add(top, under);
  return g;
}
