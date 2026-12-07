import { describe, expect, it } from 'vitest';
import { FuelSystem } from './FuelSystem';

describe('FuelSystem', () => {
  it('add(3) yakıtı 3 yapar', () => {
    const f = new FuelSystem();
    f.add(3);
    expect(f.value).toBe(3);
  });

  it('add üst sınırı (10) aşmaz', () => {
    const f = new FuelSystem();
    f.add(99);
    expect(f.value).toBe(FuelSystem.MAX);
    expect(FuelSystem.MAX).toBe(10);
  });

  it('bump 5 yakıttan 2 düşürür ve 2 döner', () => {
    const f = new FuelSystem();
    f.add(5);
    expect(f.bump()).toBe(2);
    expect(f.value).toBe(3);
  });

  it('bump 1 yakıttan yalnız 1 düşürür, 0 yakıtta 0 döner', () => {
    const f = new FuelSystem();
    f.add(1);
    expect(f.bump()).toBe(1);
    expect(f.value).toBe(0);
    expect(f.bump()).toBe(0);
    expect(f.value).toBe(0);
  });

  it('burn(1) 10 yakıttan 9 bırakır ve true döner', () => {
    const f = new FuelSystem();
    f.add(10);
    expect(f.burn(1)).toBe(true);
    expect(f.value).toBe(9);
  });

  it('burn yakıt yokken false döner ve değer 0 kalır', () => {
    const f = new FuelSystem();
    expect(f.burn(1)).toBe(false);
    expect(f.value).toBe(0);
  });
});
