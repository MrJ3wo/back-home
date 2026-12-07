import { describe, expect, it } from 'vitest';
import { ShipControl } from './ShipControl';

const B = { x: 12, y: 7 };

describe('ShipControl', () => {
  it('koridor sınırı aşılmaz (dt=10)', () => {
    const c = new ShipControl(B);
    c.update(10, { x: 1, y: 1 }, false, 30);
    expect(c.x).toBe(12);
    expect(c.y).toBe(7);
    c.update(10, { x: -1, y: -1 }, false, 30);
    expect(c.x).toBe(-12);
    expect(c.y).toBe(-7);
  });

  it('eksen yokken gemi yerinde kalır', () => {
    const c = new ShipControl(B);
    c.update(0.5, { x: 1, y: 0 }, false, 30);
    const x = c.x;
    c.update(1, { x: 0, y: 0 }, false, 30);
    expect(c.x).toBe(x);
  });

  it('boost hızı baseSpeed in 1.4 katına çıkarır', () => {
    const c = new ShipControl(B);
    c.update(2, { x: 0, y: 0 }, true, 30);
    expect(c.speed).toBeCloseTo(42, 3);
    c.update(2, { x: 0, y: 0 }, false, 30);
    expect(c.speed).toBeCloseTo(30, 3);
  });

  it('slow() hızı yarıya indirir ve 1.5 sn içinde toparlanır', () => {
    const c = new ShipControl(B);
    c.update(0.016, { x: 0, y: 0 }, false, 30);
    c.slow();
    c.update(0.016, { x: 0, y: 0 }, false, 30);
    expect(c.speed).toBeCloseTo(15, 0);
    for (let i = 0; i < 40; i++) c.update(0.05, { x: 0, y: 0 }, false, 30);
    expect(c.speed).toBeCloseTo(30, 3);
  });

  it('nudgeX gemiyi yana iter ama koridor sınırında durdurur', () => {
    const c = new ShipControl(B);
    c.nudgeX(5);
    expect(c.x).toBe(5);
    c.nudgeX(100);
    expect(c.x).toBe(B.x);
    c.nudgeX(-1000);
    expect(c.x).toBe(-B.x);
  });
});
