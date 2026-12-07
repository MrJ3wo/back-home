import { describe, expect, it } from 'vitest';
import { BumpCooldown, overlaps, shouldBump } from './collision';

describe('shouldBump', () => {
  it('aynı taş bekleme süresi dolduktan sonra tekrar çarpmaz; yeni taş çarpar', () => {
    const cd = new BumpCooldown(1);
    const rock = { hit: false };
    expect(shouldBump(rock, true, cd)).toBe(true);
    cd.update(2); // bekleme bitti ama taş hâlâ üst üste
    expect(shouldBump(rock, true, cd)).toBe(false);
    const other = { hit: false };
    expect(shouldBump(other, true, cd)).toBe(true);
  });

  it('temas yoksa bump yok ve taş işaretlenmez', () => {
    const cd = new BumpCooldown(1);
    const rock = { hit: false };
    expect(shouldBump(rock, false, cd)).toBe(false);
    expect(rock.hit).toBe(false);
    expect(shouldBump(rock, true, cd)).toBe(true);
  });
});

describe('overlaps', () => {
  it('temas eden kürelerde true', () => {
    expect(overlaps(0, 0, 0, 1, 1.5, 0, 0, 1)).toBe(true);
  });
  it('temas etmeyen kürelerde false', () => {
    expect(overlaps(0, 0, 0, 1, 3, 0, 0, 1)).toBe(false);
  });
});

describe('BumpCooldown.grace', () => {
  it('grace(3) süresince tryBump false; sonra true; kısa grace mevcut beklemeyi kısaltmaz', () => {
    const c = new BumpCooldown(1);
    expect(c.active).toBe(false);
    c.grace(3);
    expect(c.active).toBe(true);
    expect(c.tryBump()).toBe(false);
    c.update(2.9);
    expect(c.tryBump()).toBe(false);
    c.update(0.2);
    expect(c.tryBump()).toBe(true);
    c.grace(0.1); // bekleme 1 sn: kısalmamalı
    expect(c.tryBump()).toBe(false);
  });
});

describe('BumpCooldown', () => {
  it('aynı karede ikinci tryBump false; 1 sn sonra tekrar true', () => {
    const c = new BumpCooldown(1);
    expect(c.tryBump()).toBe(true);
    expect(c.tryBump()).toBe(false);
    c.update(0.5);
    expect(c.tryBump()).toBe(false);
    c.update(0.6);
    expect(c.tryBump()).toBe(true);
  });
});
