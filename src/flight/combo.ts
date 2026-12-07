/** Art arda toplanan kristallerin zinciri; collect() 0'dan başlayan basamağı döndürür. */
export class CrystalChain {
  private count = 0;
  private idle = 0;

  constructor(private timeout = 4, private maxStep = 9) {}

  collect(): number {
    const step = Math.min(this.count, this.maxStep);
    this.count++;
    this.idle = 0;
    return step;
  }

  update(dt: number): void {
    if (this.count === 0) return;
    this.idle += dt;
    if (this.idle > this.timeout) this.reset();
  }

  reset(): void {
    this.count = 0;
    this.idle = 0;
  }
}
