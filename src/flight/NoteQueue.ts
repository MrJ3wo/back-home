export type NoteEvent = { type: 'show'; text: string } | { type: 'hide' } | null;

/** Uçuş notları sırayla gösterilir: aynı anda tek not, hiçbiri kaybolmaz; açıkken gemi yavaşlar. */
export class NoteQueue {
  private queue: string[] = [];
  private left = 0;
  private showing = false;

  constructor(private seconds: number) {}

  push(text: string): void {
    this.queue.push(text);
  }

  get active(): boolean {
    return this.showing;
  }

  /** Not açıkken hız çarpanı (okunabilsin). */
  get speedFactor(): number {
    return this.showing ? 0.4 : 1;
  }

  update(dt: number): NoteEvent {
    if (this.showing) {
      this.left -= dt;
      if (this.left <= 0) {
        this.showing = false;
        return { type: 'hide' };
      }
      return null;
    }
    const next = this.queue.shift();
    if (next === undefined) return null;
    this.showing = true;
    this.left = this.seconds;
    return { type: 'show', text: next };
  }
}
