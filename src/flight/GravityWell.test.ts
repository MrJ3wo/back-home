import { describe, expect, it } from 'vitest';
import { GravityWell } from './GravityWell';

function run(w: GravityWell, seconds: number, thrusting: boolean, hasFuel: boolean, dt = 0.05): number {
  let t = 0;
  while (t < seconds && !w.escaped) {
    w.update(dt, thrusting, hasFuel);
    t += dt;
  }
  return t;
}

describe('GravityWell', () => {
  it('itmeden ve yakıtsız da ≤ 40 sn içinde kurtulur (kaybetmek yok)', () => {
    const w = new GravityWell();
    run(w, 40, false, false);
    expect(w.escaped).toBe(true);
  });

  it('tam yakıt + sürekli itme ile ≤ 15 sn içinde kurtulur', () => {
    const w = new GravityWell();
    run(w, 15, true, true);
    expect(w.escaped).toBe(true);
  });

  it('yakıt varken itmezsen escape düşer ama 0 ın altına inmez', () => {
    const w = new GravityWell();
    run(w, 200, false, true);
    expect(w.escape).toBe(0);
    expect(w.escaped).toBe(false);
  });

  it('küçük ve büyük dt de [0,1] aralığında kalır', () => {
    const a = new GravityWell();
    for (let i = 0; i < 2000; i++) a.update(0.05, i % 2 === 0, true);
    const b = new GravityWell();
    b.update(10, true, true);
    for (const w of [a, b]) {
      expect(w.escape).toBeGreaterThanOrEqual(0);
      expect(w.escape).toBeLessThanOrEqual(1);
    }
  });
});
