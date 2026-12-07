/**
 * Tasarlanmış engel kalıpları. Her kalıp geçilebilir bir `path` (güvenli rota) garanti eder;
 * kristaller bu rotayı gösterir. dz: kalıbın başından ileriye doğru mesafe (büyük = geç gelir).
 */
export type PatternKind = 'gate' | 'slalom' | 'tunnel' | 'stream' | 'rings';

export interface PatternItem {
  kind: 'ast' | 'cry' | 'ring';
  x: number;
  y: number;
  dz: number;
  r: number;
}

export interface PatternPoint {
  x: number;
  y: number;
  dz: number;
}

export interface Pattern {
  kind: PatternKind;
  length: number;
  items: PatternItem[];
  path: PatternPoint[];
}

type Rng = () => number;

const ROCK_R = 3; // duvar taşı yarıçapı
const GRID = 5; // duvar ızgara aralığı
const LEAD = 30; // kalıbın ilk engele kadar boşluğu
const CRY_R = 0.9;

const range = (lo: number, hi: number, rng: Rng): number => lo + (hi - lo) * rng();

/** Duvarın önünde, rotanın üzerine 3 kristal: a → b noktaları arasında, duvardan 24/16/8 önce. */
function leadCrystals(items: PatternItem[], from: PatternPoint, to: PatternPoint): void {
  for (const back of [24, 16, 8]) {
    const dz = to.dz - back;
    const t = (dz - from.dz) / (to.dz - from.dz || 1);
    items.push({
      kind: 'cry',
      x: from.x + (to.x - from.x) * t,
      y: from.y + (to.y - from.y) * t,
      dz,
      r: CRY_R,
    });
  }
}

function wallWithGap(items: PatternItem[], dz: number, gx: number, gy: number): void {
  for (let x = -15; x <= 15; x += GRID) {
    for (let y = -10; y <= 10; y += GRID) {
      if (Math.hypot(x - gx, y - gy) < 5.2) continue;
      items.push({ kind: 'ast', x, y, dz, r: ROCK_R });
    }
  }
}

function gate(rng: Rng): Pattern {
  const items: PatternItem[] = [];
  const start: PatternPoint = { x: 0, y: 0, dz: 10 };
  const path: PatternPoint[] = [start];
  let prev = start;
  let gx = range(-8, 8, rng);
  const walls = [LEAD + 20, LEAD + 80];
  for (const dz of walls) {
    const gy = range(-3, 3, rng);
    gx = Math.max(-8, Math.min(8, gx + range(-6, 6, rng)));
    const pt: PatternPoint = { x: gx, y: gy, dz };
    leadCrystals(items, prev, pt);
    wallWithGap(items, dz, gx, gy);
    path.push(pt);
    prev = pt;
  }
  const end: PatternPoint = { ...prev, dz: prev.dz + 20 };
  path.push(end);
  return { kind: 'gate', length: end.dz, items, path };
}

function slalom(rng: Rng): Pattern {
  const items: PatternItem[] = [];
  const path: PatternPoint[] = [{ x: 0, y: 0, dz: 10 }];
  let side = rng() < 0.5 ? -1 : 1; // açık olan taraf
  let prev = path[0];
  for (let i = 0; i < 3; i++) {
    const dz = LEAD + 20 + i * 50;
    const pt: PatternPoint = { x: side * 7.5, y: range(-2, 2, rng), dz };
    leadCrystals(items, prev, pt);
    // Açık tarafın tersindeki yarıyı kapat: 4 sütun, 5 satır.
    for (let c = 0; c < 4; c++) {
      const x = -side * c * GRID;
      for (let y = -10; y <= 10; y += GRID) items.push({ kind: 'ast', x, y, dz, r: ROCK_R });
    }
    path.push(pt);
    prev = pt;
    side = -side;
  }
  const end: PatternPoint = { ...prev, dz: prev.dz + 20 };
  path.push(end);
  return { kind: 'slalom', length: end.dz, items, path };
}

function tunnel(rng: Rng): Pattern {
  const items: PatternItem[] = [];
  const path: PatternPoint[] = [{ x: 0, y: 0, dz: 10 }];
  let cx = 0;
  let cy = 0;
  let prev = path[0];
  for (let i = 0; i < 3; i++) {
    const dz = LEAD + 10 + i * 34;
    cx = Math.max(-3, Math.min(3, cx + range(-2.5, 2.5, rng)));
    cy = Math.max(-1, Math.min(1, cy + range(-1, 1, rng)));
    const pt: PatternPoint = { x: cx, y: cy, dz };
    leadCrystals(items, prev, pt);
    for (let k = 0; k < 10; k++) {
      const a = (k / 10) * Math.PI * 2;
      items.push({ kind: 'ast', x: cx + Math.cos(a) * 7.5, y: cy + Math.sin(a) * 5.5, dz, r: 2.4 });
    }
    path.push(pt);
    prev = pt;
  }
  const end: PatternPoint = { ...prev, dz: prev.dz + 20 };
  path.push(end);
  return { kind: 'tunnel', length: end.dz, items, path };
}

/** Taşsız nefes alma bölümü: kıvrılan bir kristal nehri. */
function stream(rng: Rng): Pattern {
  const items: PatternItem[] = [];
  const phase = range(0, Math.PI * 2, rng);
  const ax = range(5, 8, rng);
  const ay = range(2, 4, rng);
  const path: PatternPoint[] = [];
  for (let dz = 10; dz <= 190; dz += 10) {
    const x = Math.sin(phase + dz / 22) * ax;
    const y = Math.sin(phase * 0.7 + dz / 31) * ay;
    path.push({ x, y, dz });
    if (dz > 20 && dz < 180 && dz % 10 === 0) items.push({ kind: 'cry', x, y, dz, r: CRY_R });
  }
  return { kind: 'stream', length: 190, items, path };
}

/** Işıklı halka dizisi: kıvrılan bir rotada 7 halka; her geçiş seri + turbo kazandırır, yan taraflar taşlıdır. */
export const RING_R = 3.3;
function rings(rng: Rng): Pattern {
  const items: PatternItem[] = [];
  const path: PatternPoint[] = [{ x: 0, y: 0, dz: 10 }];
  const ph = range(0, Math.PI * 2, rng);
  const ax = range(4, 7, rng);
  const ay = range(1.5, 3, rng);
  const STEP = 28;
  const N = 7;
  let last: PatternPoint = path[0];
  for (let i = 0; i < N; i++) {
    const dz = LEAD + i * STEP;
    const x = Math.sin(ph + i * 0.9) * ax;
    const y = Math.sin(ph * 0.7 + i * 0.7) * ay;
    items.push({ kind: 'ring', x, y, dz, r: RING_R });
    if (i > 0) {
      const mx = (x + last.x) / 2;
      const my = (y + last.y) / 2;
      items.push({ kind: 'cry', x: mx, y: my, dz: dz - STEP / 2, r: CRY_R });
    }
    if (i % 2 === 1) {
      items.push({ kind: 'ast', x: x - 10.5, y, dz, r: 2.5 });
      items.push({ kind: 'ast', x: x + 10.5, y, dz, r: 2.5 });
    }
    last = { x, y, dz };
    path.push(last);
  }
  const end: PatternPoint = { ...last, dz: last.dz + 20 };
  path.push(end);
  return { kind: 'rings', length: end.dz, items, path };
}

export function buildPattern(kind: PatternKind, rng: Rng): Pattern {
  switch (kind) {
    case 'gate': return gate(rng);
    case 'slalom': return slalom(rng);
    case 'tunnel': return tunnel(rng);
    case 'rings': return rings(rng);
    default: return stream(rng);
  }
}

const WEIGHTS: Record<1 | 2 | 3 | 4 | 5, Partial<Record<PatternKind, number>>> = {
  1: { gate: 2, stream: 1, rings: 2 },
  2: { stream: 2, rings: 3, slalom: 1 },
  3: { rings: 3, gate: 2, slalom: 1, tunnel: 1 },
  4: { slalom: 1, tunnel: 2, rings: 2, gate: 1 },
  5: { tunnel: 1, gate: 1, slalom: 1, rings: 2 },
};

export function pickPatternKind(phaseId: 1 | 2 | 3 | 4 | 5, rng: Rng): PatternKind {
  const w = Object.entries(WEIGHTS[phaseId]) as [PatternKind, number][];
  let r = rng() * w.reduce((s, [, n]) => s + n, 0);
  for (const [k, n] of w) {
    r -= n;
    if (r < 0) return k;
  }
  return w[0][0];
}

/** İki kalıp arasındaki boşluk (birim); yoğunluk arttıkça kısalır. */
export function patternGap(density: number): number {
  return Math.max(30, 170 - 110 * density);
}
