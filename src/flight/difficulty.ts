/** Hız yarışı zorluk seviyeleri ve sonuç değerlendirmesi. Hikâye uçuşu NORMAL kullanır. */
export type DifficultyId = 'easy' | 'normal' | 'hard' | 'nightmare';

export interface DifficultyDef {
  id: DifficultyId;
  name: string;
  blurb: string;
  speedMul: number; // evre hızı çarpanı
  densityMul: number; // taş yoğunluğu çarpanı
  lives: number;
  heatRise: number; // kesintisiz itmeyle aşırı ısınma süresi (sn)
  startFuel: number;
  par: number; // hedef süre (sn): rütbe buna göre verilir
  hazardMul: number; // meteor yağmuru yoğunluğu çarpanı
}

export const DIFFICULTIES: DifficultyDef[] = [
  { id: 'easy', name: 'Kolay', blurb: 'Daha yavaş, daha seyrek taşlar, 5 can.', speedMul: 0.9, densityMul: 0.7, lives: 5, heatRise: 6, startFuel: 3, par: 195, hazardMul: 0.7 },
  { id: 'normal', name: 'Normal', blurb: 'Hikâyedeki uçuşla aynı. 3 can.', speedMul: 1, densityMul: 1, lives: 3, heatRise: 4.5, startFuel: 0, par: 170, hazardMul: 1 },
  { id: 'hard', name: 'Zor', blurb: 'Hızlı ve yoğun. 2 can, motor çabuk ısınır.', speedMul: 1.12, densityMul: 1.3, lives: 2, heatRise: 3.5, startFuel: 0, par: 150, hazardMul: 1.25 },
  { id: 'nightmare', name: 'Kabus', blurb: 'Acımasız hız, yoğun taşlar, sık meteor yağmuru. Tek can.', speedMul: 1.38, densityMul: 1.9, lives: 1, heatRise: 2.5, startFuel: 0, par: 120, hazardMul: 1.7 },
];

export const NORMAL = DIFFICULTIES[1];

export function difficultyById(id: DifficultyId): DifficultyDef {
  return DIFFICULTIES.find((d) => d.id === id) ?? NORMAL;
}

export type Rank = 'S' | 'A' | 'B' | 'C';

/** Süre hedefe oranlanır; her çarpma ve geri dönüş küçük bir ceza ekler. */
export function rankFor(timeS: number, par: number, hits: number, deaths: number): Rank {
  const s = timeS / par + hits * 0.015 + deaths * 0.1;
  if (s <= 0.95) return 'S';
  if (s <= 1.1) return 'A';
  if (s <= 1.3) return 'B';
  return 'C';
}

const BEST_KEY = (id: DifficultyId): string => `back-home.best.${id}`;

export function loadBest(id: DifficultyId): number | null {
  try {
    const v = Number(localStorage.getItem(BEST_KEY(id)));
    return Number.isFinite(v) && v > 0 ? v : null;
  } catch {
    return null;
  }
}

/** Yeni süre rekorsa kaydeder ve true döner. */
export function saveBest(id: DifficultyId, timeS: number): boolean {
  const prev = loadBest(id);
  if (prev !== null && prev <= timeS) return false;
  try {
    localStorage.setItem(BEST_KEY(id), String(timeS));
  } catch {
    /* depolama kapalıysa rekor tutulmaz */
  }
  return true;
}

export function formatTime(s: number): string {
  const m = Math.floor(s / 60);
  const r = s - m * 60;
  return `${m}:${r.toFixed(1).padStart(4, '0')}`;
}

/** Uçuş boyunca toplanan istatistikler. */
export interface FlightStats {
  timeS: number;
  hits: number; // taşa çarpma
  deaths: number; // geri sarılma
  crystals: number;
  rings: number;
  ringsSeen: number;
  bestRingStreak: number;
  bestChain: number;
  dashes: number;
  overheats: number;
}

export function newStats(): FlightStats {
  return { timeS: 0, hits: 0, deaths: 0, crystals: 0, rings: 0, ringsSeen: 0, bestRingStreak: 0, bestChain: 0, dashes: 0, overheats: 0 };
}

export interface RunResult {
  difficulty: DifficultyDef;
  stats: FlightStats;
  rank: Rank;
  best: number | null; // kaydedilmiş en iyi süre (bu koşu dahil)
  newRecord: boolean;
}
