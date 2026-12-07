export type GameState = 'MENU' | 'PLAYING' | 'PAUSED' | 'ENDING' | 'FLIGHT' | 'CINEMATIC';

const MAX_DT = 0.05;

/** Durum makinesi + tek requestAnimationFrame döngüsü. */
export class GameEngine {
  state: GameState = 'MENU';
  private last = 0;
  private running = false;

  constructor(
    private update: (dt: number) => void,
    private render: () => void,
  ) {}

  setState(s: GameState): void {
    this.state = s;
  }

  start(): void {
    if (this.running) return; // ikinci döngü açılmasın
    this.running = true;
    this.last = performance.now();
    requestAnimationFrame(this.frame);
  }

  private frame = (now: number): void => {
    const dt = Math.min((now - this.last) / 1000, MAX_DT);
    this.last = now;
    if (this.state !== 'PAUSED') this.update(dt);
    this.render();
    requestAnimationFrame(this.frame);
  };
}
