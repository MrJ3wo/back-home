import { describe, expect, it } from 'vitest';
import { Dash } from './Dash';

describe('Dash', () => {
  it('hazırken tetiklenir, sürerken dokunulmazdır ve yana kayar', () => {
    const d = new Dash();
    expect(d.trigger(1)).toBe(true);
    expect(d.active).toBe(true);
    expect(d.velocityX).toBeGreaterThan(0);
  });

  it('yön negatifse sola kayar', () => {
    const d = new Dash();
    d.trigger(-1);
    expect(d.velocityX).toBeLessThan(0);
  });

  it('süresince yaklaşık DISTANCE kadar yer değiştirir', () => {
    const d = new Dash();
    d.trigger(1);
    let x = 0;
    while (d.active) {
      x += d.velocityX * 0.01;
      d.update(0.01);
    }
    expect(x).toBeGreaterThan(Dash.DISTANCE * 0.95);
    expect(x).toBeLessThan(Dash.DISTANCE * 1.05);
  });

  it('süre bitince dokunulmazlık biter, ikinci şarjla hemen tekrar atılabilir', () => {
    const d = new Dash();
    d.trigger(1);
    d.update(Dash.DURATION + 0.01);
    expect(d.active).toBe(false);
    expect(d.velocityX).toBe(0);
    expect(d.ready).toBe(true);
    expect(d.trigger(-1)).toBe(true);
  });

  it('iki şarj bitince bekler, bir şarj dolunca yeniden hazır olur', () => {
    const d = new Dash();
    d.trigger(1);
    d.update(Dash.DURATION + 0.01);
    d.trigger(1);
    d.update(Dash.DURATION + 0.01);
    expect(d.ready).toBe(false);
    expect(d.trigger(1)).toBe(false);
    d.update(Dash.COOLDOWN);
    expect(d.ready).toBe(true);
  });

  it('dash sürerken ikinci kez tetiklenmez', () => {
    const d = new Dash();
    d.trigger(1);
    d.update(0.1);
    expect(d.trigger(-1)).toBe(false);
  });

  it('reset şarjları doldurur', () => {
    const d = new Dash();
    d.trigger(1);
    d.update(Dash.DURATION + 0.01);
    d.trigger(1);
    d.reset();
    expect(d.ready).toBe(true);
    expect(d.active).toBe(false);
    expect(d.chargeLevel).toBe(Dash.CHARGES);
  });

  it('şarj tam doluyken fazla dolmaz, kullanınca kesirli dolar', () => {
    const d = new Dash();
    d.update(10);
    expect(d.chargeLevel).toBe(Dash.CHARGES);
    d.trigger(1);
    d.update(Dash.DURATION + Dash.COOLDOWN / 2);
    expect(d.chargeLevel).toBeGreaterThan(1.4);
    expect(d.chargeLevel).toBeLessThan(1.7);
  });
});
