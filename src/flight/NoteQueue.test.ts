import { describe, expect, it } from 'vitest';
import { NoteQueue } from './NoteQueue';

describe('NoteQueue', () => {
  it('boşken olay yok, active false', () => {
    const q = new NoteQueue(4);
    expect(q.update(0.1)).toBeNull();
    expect(q.active).toBe(false);
  });

  it('push sonrası ilk update show üretir ve active olur', () => {
    const q = new NoteQueue(4);
    q.push('A');
    expect(q.update(0.016)).toEqual({ type: 'show', text: 'A' });
    expect(q.active).toBe(true);
  });

  it('süre dolana kadar hide gelmez; sonra hide', () => {
    const q = new NoteQueue(4);
    q.push('A');
    q.update(0.016);
    expect(q.update(3.9)).toBeNull();
    expect(q.update(0.2)).toEqual({ type: 'hide' });
    expect(q.active).toBe(false);
  });

  it('aynı anda iki not: ikincisi birincisi kapanmadan gösterilmez, sonra gösterilir (kaybolmaz)', () => {
    const q = new NoteQueue(4);
    q.push('A');
    q.push('B');
    expect(q.update(0.016)).toEqual({ type: 'show', text: 'A' });
    expect(q.update(1)).toBeNull();
    q.push('C'); // not açıkken gelen de sıraya girer
    expect(q.update(3.1)).toEqual({ type: 'hide' });
    expect(q.update(0.016)).toEqual({ type: 'show', text: 'B' });
    expect(q.update(4.1)).toEqual({ type: 'hide' });
    expect(q.update(0.016)).toEqual({ type: 'show', text: 'C' });
  });

  it('active iken speedFactor 0.4, değilken 1', () => {
    const q = new NoteQueue(4);
    expect(q.speedFactor).toBe(1);
    q.push('A');
    q.update(0.016);
    expect(q.speedFactor).toBe(0.4);
  });
});
