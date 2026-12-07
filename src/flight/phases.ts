import { PALETTE } from '../world/SceneSetup';

export interface PhaseDef {
  id: 1 | 2 | 3 | 4 | 5;
  name: string;
  length: number; // evre mesafesi (birim)
  speed: number; // temel uçuş hızı (birim/sn)
  asteroidDensity: number; // 0–1
  crystalDensity: number; // 0–1
  fog: { color: number; near: number; far: number };
  bgColor: number;
  /** at: evre içi mesafe. note varsa fenere yaklaşınca (ya da evre sonunda) açılır. */
  lanterns: { at: number; note?: string }[];
  /** Set-piece olayları: evre içi mesafeye ulaşılınca bir kez tetiklenir. */
  events?: { at: number; kind: 'giant' | 'meteors' }[];
}

// Kayıp astronotun fenerlerde açılan notları.
const NOTE_1 =
  'Bu fenerleri sen yolunu bulasın diye bıraktım.\nKaradelik her şeyi içine çeker, ama bazen çıkışı da gösterir.\nIşığı takip et.';
const NOTE_2 =
  'Buraya kadar geldiysen gemim seni iyi taşımış demektir.\nKapıdan korkma.\nBen dönemedim ama biri dönerse bu yolun boşuna olmadığını bilirim.\nEve benden selam söyle.';

export const PHASES: PhaseDef[] = [
  {
    id: 1, name: 'Asteroit Kuşağı', length: 1000, speed: 32, asteroidDensity: 0.6, crystalDensity: 0.05,
    fog: { color: 0x2a1a55, near: 60, far: 260 }, bgColor: PALETTE.purple, lanterns: [], events: [{ at: 500, kind: 'giant' }],
  },
  {
    id: 2, name: 'Kristal Bulutu', length: 1200, speed: 35, asteroidDensity: 0.45, crystalDensity: 0.5,
    fog: { color: 0x3a2a6a, near: 60, far: 280 }, bgColor: 0x3a2a7a, lanterns: [], events: [{ at: 900, kind: 'giant' }],
  },
  {
    id: 3, name: 'Fener İzi', length: 1400, speed: 37, asteroidDensity: 0.65, crystalDensity: 0.2,
    fog: { color: 0x1b2a4a, near: 50, far: 240 }, bgColor: 0x1b2a55,
    lanterns: [{ at: 300, note: NOTE_1 }, { at: 700 }, { at: 1100 }],
    events: [{ at: 800, kind: 'giant' }],
  },
  {
    id: 4, name: 'Gaz Bulutu', length: 1400, speed: 41, asteroidDensity: 0.9, crystalDensity: 0.2,
    fog: { color: 0x5a3a5a, near: 20, far: 120 }, bgColor: 0x4a2f55,
    lanterns: [{ at: 400 }, { at: 800 }, { at: 1250, note: NOTE_2 }],
    events: [{ at: 250, kind: 'meteors' }, { at: 650, kind: 'giant' }, { at: 1000, kind: 'meteors' }],
  },
  {
    id: 5, name: 'Karadelik Kapısı', length: 1200, speed: 39, asteroidDensity: 0.85, crystalDensity: 0.3,
    fog: { color: 0x0a0a20, near: 50, far: 260 }, bgColor: PALETTE.night, lanterns: [],
    events: [{ at: 300, kind: 'meteors' }, { at: 650, kind: 'giant' }, { at: 900, kind: 'meteors' }],
  },
];

export type TrackerEvent = { type: 'phase'; phase: PhaseDef } | { type: 'note'; text: string };

/** Mesafeye göre evre ilerlemesi; olaylar kuyruğa yazılır, takeEvents() tüketir. */
export class PhaseTracker {
  private index = 0;
  private pos = 0; // evre içi mesafe
  private delivered = new Set<string>();
  private events: TrackerEvent[] = [];
  private finished = false;

  constructor(private phases: PhaseDef[]) {}

  get phase(): PhaseDef {
    return this.phases[this.index];
  }

  get progress(): number {
    return this.finished ? 1 : Math.min(1, this.pos / this.phase.length);
  }

  get done(): boolean {
    return this.finished;
  }

  advance(distance: number): void {
    let left = distance;
    while (left > 0 && !this.finished) {
      const p = this.phase;
      const step = Math.min(left, p.length - this.pos);
      this.pos += step;
      left -= step;
      this.deliverNotes(p, this.pos >= p.length);
      if (this.pos >= p.length) {
        if (this.index === this.phases.length - 1) {
          this.finished = true;
        } else {
          this.index++;
          this.pos = 0;
          this.events.push({ type: 'phase', phase: this.phase });
        }
      }
    }
  }

  /** Ölünce geriden başlama: aynı evrenin içinde geri sarar (evre başından öteye gitmez). Notlar tekrar edilmez. */
  rewind(distance: number): void {
    if (this.finished) return;
    this.pos = Math.max(0, this.pos - distance);
  }

  takeEvents(): TrackerEvent[] {
    const e = this.events;
    this.events = [];
    return e;
  }

  /** Fenere ulaşıldıysa (ya da evre bittiyse) o fenerin notu bir kez teslim edilir. */
  private deliverNotes(p: PhaseDef, phaseEnded: boolean): void {
    for (const l of p.lanterns) {
      if (!l.note) continue;
      const key = `${p.id}:${l.at}`;
      if (this.delivered.has(key)) continue;
      if (phaseEnded || this.pos >= l.at) {
        this.delivered.add(key);
        this.events.push({ type: 'note', text: l.note });
      }
    }
  }
}
