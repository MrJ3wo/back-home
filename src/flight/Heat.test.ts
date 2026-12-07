import { describe, expect, it } from 'vitest';
import { Heat } from './Heat';

describe('Heat', () => {
  it('kesintisiz itmede riseSeconds sonunda kilitlenir', () => {
    const h = new Heat(4, 3);
    let ev: string | null = null;
    for (let i = 0; i < 500 && !ev; i++) ev = h.update(0.01, true);
    expect(ev).toBe('lock');
    expect(h.canThrust).toBe(false);
    expect(h.value).toBe(1);
  });

  it('kilitliyken soğuyup eşiğin altına inince açılır', () => {
    const h = new Heat(4, 3);
    h.value = 1;
    h.locked = true;
    let ev: string | null = null;
    let t = 0;
    while (!ev && t < 10) {
      ev = h.update(0.05, false);
      t += 0.05;
    }
    expect(ev).toBe('unlock');
    expect(t).toBeGreaterThan(1.8);
    expect(t).toBeLessThan(2.2);
    expect(h.canThrust).toBe(true);
  });

  it('riseMul ısınmayı yavaşlatır', () => {
    const a = new Heat(4, 3);
    const b = new Heat(4, 3);
    a.update(1, true);
    b.update(1, true, 0.5);
    expect(b.value).toBeCloseTo(a.value / 2);
  });

  it('değer her zaman [0, 1] içinde kalır', () => {
    const h = new Heat();
    for (let i = 0; i < 100; i++) h.update(1, false);
    expect(h.value).toBe(0);
    for (let i = 0; i < 100; i++) h.update(1, true);
    expect(h.value).toBe(1);
  });
});
