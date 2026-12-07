import { describe, expect, it } from 'vitest';
import { PHASES, PhaseTracker, type TrackerEvent } from './phases';

const total = PHASES.reduce((s, p) => s + p.length, 0);
const notes = (ev: TrackerEvent[]): string[] => ev.flatMap((e) => (e.type === 'note' ? [e.text] : []));

describe('PHASES verisi', () => {
  it('beş evre vardır ve toplam uzunluk 6200', () => {
    expect(PHASES).toHaveLength(5);
    expect(total).toBe(6200);
    expect(PHASES.map((p) => p.length)).toEqual([1000, 1200, 1400, 1400, 1200]);
    expect(PHASES.map((p) => p.speed)).toEqual([32, 35, 37, 41, 39]);
  });
});

describe('PhaseTracker', () => {
  it('evre 1 uzunluğu kadar ilerleyince Evre 2 ye geçer ve bir phase olayı üretir', () => {
    const t = new PhaseTracker(PHASES);
    t.advance(PHASES[0].length);
    expect(t.phase.id).toBe(2);
    const ev = t.takeEvents();
    expect(ev.filter((e) => e.type === 'phase')).toHaveLength(1);
  });

  it('tek devasa adım tüm evreleri sırayla geçer ve done olur', () => {
    const t = new PhaseTracker(PHASES);
    t.advance(1e9);
    expect(t.done).toBe(true);
    const ids = t.takeEvents().flatMap((e) => (e.type === 'phase' ? [e.phase.id] : []));
    expect(ids).toEqual([2, 3, 4, 5]);
  });

  it('ilk fenere ulaşılınca Not 1 bir kez gelir', () => {
    const t = new PhaseTracker(PHASES);
    t.advance(PHASES[0].length + PHASES[1].length); // Evre 3 başı
    t.takeEvents();
    t.advance(PHASES[2].lanterns[0].at + 1);
    expect(notes(t.takeEvents())).toHaveLength(1);
    t.advance(10);
    expect(notes(t.takeEvents())).toHaveLength(0);
  });

  it('fener atlanırsa (büyük adım) not yine gelir; iki not sırayla tüketilir', () => {
    const t = new PhaseTracker(PHASES);
    t.advance(1e9);
    expect(notes(t.takeEvents())).toHaveLength(2);
    expect(t.takeEvents()).toHaveLength(0);
  });

  it('not evre sonunda da teslim edilir (fenere yaklaşılmasa bile)', () => {
    const t = new PhaseTracker(PHASES);
    t.advance(PHASES[0].length + PHASES[1].length + PHASES[2].length); // Evre 3 tamamen bitti
    expect(notes(t.takeEvents())).toHaveLength(1);
  });

  it('rewind evre içinde geri sarar, evre başının gerisine geçmez, notu tekrar vermez', () => {
    const t = new PhaseTracker(PHASES);
    t.advance(PHASES[0].length + PHASES[1].length); // Evre 3 başı
    t.advance(1000); // Not 1 (at=500) teslim edildi
    expect(notes(t.takeEvents())).toHaveLength(1);
    t.rewind(600);
    expect(t.phase.id).toBe(3);
    expect(t.progress).toBeCloseTo(400 / PHASES[2].length, 5);
    t.rewind(99999);
    expect(t.phase.id).toBe(3);
    expect(t.progress).toBe(0);
    t.advance(1000); // fenerden tekrar geçiş
    expect(notes(t.takeEvents())).toHaveLength(0);
  });

  it('progress evre içinde 0–1', () => {
    const t = new PhaseTracker(PHASES);
    t.advance(PHASES[0].length / 2);
    expect(t.progress).toBeCloseTo(0.5, 5);
  });
});
