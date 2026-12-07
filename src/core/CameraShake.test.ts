import { describe, expect, it } from 'vitest';
import { CameraShake } from './CameraShake';

describe('CameraShake', () => {
  it('add sonrası ofset sınırlıdır ve zamanla 0 a iner', () => {
    const s = new CameraShake();
    s.add(0.8);
    const o = s.update(0.016);
    expect(Math.abs(o.x)).toBeLessThanOrEqual(0.5);
    for (let i = 0; i < 200; i++) s.update(0.05); // 10 sn
    const z = s.update(0.05);
    expect(z).toEqual({ x: 0, y: 0, z: 0 });
  });

  it('add toplamı 1 in üstüne çıkmaz', () => {
    const s = new CameraShake();
    s.add(0.9);
    s.add(0.9);
    expect(s.trauma).toBe(1);
  });
});
