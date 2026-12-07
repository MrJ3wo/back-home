import { describe, expect, it } from 'vitest';
import { Lives } from './Lives';

describe('Lives', () => {
  it('3 canla başlar', () => {
    const l = new Lives();
    expect(l.value).toBe(3);
    expect(Lives.MAX).toBe(3);
  });

  it('hit() canı düşürür; son canda true (öldü) döner', () => {
    const l = new Lives();
    expect(l.hit()).toBe(false);
    expect(l.value).toBe(2);
    expect(l.hit()).toBe(false);
    expect(l.value).toBe(1);
    expect(l.hit()).toBe(true);
    expect(l.value).toBe(0);
  });

  it('can 0 ın altına inmez', () => {
    const l = new Lives();
    for (let i = 0; i < 10; i++) l.hit();
    expect(l.value).toBe(0);
  });

  it('reset() canları 3 e döndürür', () => {
    const l = new Lives();
    l.hit();
    l.hit();
    l.reset();
    expect(l.value).toBe(3);
  });
});
