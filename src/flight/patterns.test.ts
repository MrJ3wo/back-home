import { describe, expect, it } from 'vitest';
import { mulberry32 } from '../world/rng';
import { buildPattern, patternGap, pickPatternKind, type PatternKind } from './patterns';

const KINDS: PatternKind[] = ['gate', 'slalom', 'tunnel', 'stream', 'rings'];
const SHIP_R = 1.2; // FlightScene.SHIP_R ile aynı
const HIT = 0.9; // taşın çarpma yarıçapı çarpanı (FlightScene)
const SEEDS = Array.from({ length: 40 }, (_, i) => i + 1);

function pathAt(path: { x: number; y: number; dz: number }[], dz: number): { x: number; y: number } {
  for (let i = 0; i < path.length - 1; i++) {
    const a = path[i];
    const b = path[i + 1];
    if (dz >= a.dz && dz <= b.dz) {
      const t = b.dz === a.dz ? 0 : (dz - a.dz) / (b.dz - a.dz);
      return { x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t };
    }
  }
  const e = path[path.length - 1];
  return { x: e.x, y: e.y };
}

describe('buildPattern', () => {
  for (const kind of KINDS) {
    it(`${kind}: her zaman geçilebilir bir yol bırakır (taşlarla temas yok)`, () => {
      for (const seed of SEEDS) {
        const p = buildPattern(kind, mulberry32(seed));
        const rocks = p.items.filter((i) => i.kind === 'ast');
        for (let dz = p.path[0].dz; dz <= p.path[p.path.length - 1].dz; dz += 1) {
          const s = pathAt(p.path, dz);
          for (const r of rocks) {
            const d = Math.hypot(s.x - r.x, s.y - r.y, dz - r.dz);
            expect(d, `${kind} seed ${seed} dz ${dz}`).toBeGreaterThanOrEqual(SHIP_R + r.r * HIT + 0.3);
          }
        }
      }
    });

    it(`${kind}: yol koridorun içinde kalır`, () => {
      for (const seed of SEEDS) {
        const p = buildPattern(kind, mulberry32(seed));
        for (const w of p.path) {
          expect(Math.abs(w.x)).toBeLessThanOrEqual(12);
          expect(Math.abs(w.y)).toBeLessThanOrEqual(7);
        }
      }
    });

    it(`${kind}: tüm öğeler pozitif dz'de ve desen uzunluğu içinde`, () => {
      const p = buildPattern(kind, mulberry32(3));
      for (const i of p.items) {
        expect(i.dz).toBeGreaterThanOrEqual(0);
        expect(i.dz).toBeLessThanOrEqual(p.length);
      }
    });

    it(`${kind}: yolda kristal bulunur`, () => {
      const p = buildPattern(kind, mulberry32(5));
      expect(p.items.some((i) => i.kind === 'cry')).toBe(true);
    });
  }

  it('gate ve slalom ve tunnel taş içerir, stream taşsız', () => {
    const rocks = (k: PatternKind): number =>
      buildPattern(k, mulberry32(1)).items.filter((i) => i.kind === 'ast').length;
    expect(rocks('gate')).toBeGreaterThan(10);
    expect(rocks('slalom')).toBeGreaterThan(10);
    expect(rocks('tunnel')).toBeGreaterThan(10);
    expect(rocks('stream')).toBe(0);
  });

  it('aynı tohum aynı deseni üretir', () => {
    const a = buildPattern('gate', mulberry32(9));
    const b = buildPattern('gate', mulberry32(9));
    expect(a).toEqual(b);
  });
});

describe('pickPatternKind', () => {
  it('evre 1 tünel ve slalom içermez (kolay giriş)', () => {
    const rng = mulberry32(2);
    for (let i = 0; i < 300; i++) {
      const k = pickPatternKind(1, rng);
      expect(['gate', 'stream', 'rings']).toContain(k);
    }
  });

  it('her evre geçerli tür döndürür ve zamanla çeşitlenir', () => {
    for (const id of [1, 2, 3, 4, 5] as const) {
      const rng = mulberry32(id);
      const seen = new Set<PatternKind>();
      for (let i = 0; i < 200; i++) seen.add(pickPatternKind(id, rng));
      expect(seen.size).toBeGreaterThanOrEqual(2);
      for (const k of seen) expect(KINDS).toContain(k);
    }
  });
});

describe('patternGap', () => {
  it('yoğunluk arttıkça boşluk azalır ve hep pozitiftir', () => {
    expect(patternGap(0.9)).toBeLessThan(patternGap(0.3));
    expect(patternGap(1)).toBeGreaterThan(0);
  });
});
