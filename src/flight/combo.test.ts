import { describe, expect, it } from 'vitest';
import { CrystalChain } from './combo';

describe('CrystalChain', () => {
  it('art arda toplanan kristaller basamağı yükseltir', () => {
    const c = new CrystalChain(4);
    expect(c.collect()).toBe(0);
    expect(c.collect()).toBe(1);
    expect(c.collect()).toBe(2);
  });

  it('süre dolunca zincir başa döner', () => {
    const c = new CrystalChain(4);
    c.collect();
    c.collect();
    c.update(3.9);
    expect(c.collect()).toBe(2); // süre dolmadı; zincir sürdü, süre yenilendi
    c.update(4.1);
    expect(c.collect()).toBe(0);
  });

  it('reset zinciri bozar', () => {
    const c = new CrystalChain(4);
    c.collect();
    c.collect();
    c.reset();
    expect(c.collect()).toBe(0);
  });

  it('basamak sınırlıdır', () => {
    const c = new CrystalChain(4, 5);
    for (let i = 0; i < 9; i++) c.collect();
    expect(c.collect()).toBe(5);
  });
});
