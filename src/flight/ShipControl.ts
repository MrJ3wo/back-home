const LATERAL = 14; // birim/sn
const VERTICAL = 9;
const BOOST = 1.4;
const SLOW_TIME = 1.5;

/** Koridor içinde kayma ve hız: gemi ileri uçar, oyuncu yalnız x/y hareket ettirir. */
export class ShipControl {
  x = 0;
  y = 0;
  speed = 0;
  private slowLeft = 0;

  constructor(private bounds: { x: number; y: number }) {}

  update(dt: number, axis: { x: number; y: number }, boost: boolean, baseSpeed: number): void {
    this.x = Math.max(-this.bounds.x, Math.min(this.bounds.x, this.x + axis.x * LATERAL * dt));
    this.y = Math.max(-this.bounds.y, Math.min(this.bounds.y, this.y + axis.y * VERTICAL * dt));
    this.slowLeft = Math.max(0, this.slowLeft - dt);
    // Çarpma yavaşlaması: %50'den başlayıp 1.5 sn'de normale döner.
    const slowMul = this.slowLeft > 0 ? 0.5 + 0.5 * (1 - this.slowLeft / SLOW_TIME) : 1;
    this.speed = baseSpeed * (boost ? BOOST : 1) * slowMul;
  }

  /** Dash gibi dış itmeler: koridor sınırları içinde yana kaydırır. */
  nudgeX(dx: number): void {
    this.x = Math.max(-this.bounds.x, Math.min(this.bounds.x, this.x + dx));
  }

  slow(): void {
    this.slowLeft = SLOW_TIME;
  }
}
