import { describe, expect, it } from 'vitest';
import { DIFFICULTIES, formatTime, rankFor } from './difficulty';

describe('difficulty', () => {
  it('zorluk arttıkça hız yükselir, can ve hedef süre azalır', () => {
    for (let i = 1; i < DIFFICULTIES.length; i++) {
      expect(DIFFICULTIES[i].speedMul).toBeGreaterThan(DIFFICULTIES[i - 1].speedMul);
      expect(DIFFICULTIES[i].lives).toBeLessThanOrEqual(DIFFICULTIES[i - 1].lives);
      expect(DIFFICULTIES[i].par).toBeLessThan(DIFFICULTIES[i - 1].par);
    }
  });

  it('rütbe: hızlı ve temiz = S, yavaş = C, hasar ceza getirir', () => {
    expect(rankFor(150, 170, 0, 0)).toBe('S');
    expect(rankFor(170, 170, 0, 0)).toBe('A');
    expect(rankFor(200, 170, 0, 0)).toBe('B');
    expect(rankFor(260, 170, 0, 0)).toBe('C');
    expect(rankFor(150, 170, 0, 1)).not.toBe('S');
  });

  it('süre biçimi m:ss.d', () => {
    expect(formatTime(5.04)).toBe('0:05.0');
    expect(formatTime(125.46)).toBe('2:05.5');
  });
});
