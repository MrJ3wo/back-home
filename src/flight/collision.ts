export function overlaps(
  ax: number, ay: number, az: number, ar: number,
  bx: number, by: number, bz: number, br: number,
): boolean {
  const dx = ax - bx;
  const dy = ay - by;
  const dz = az - bz;
  const r = ar + br;
  return dx * dx + dy * dy + dz * dz <= r * r;
}

/**
 * Bu temas bir çarpma sayılır mı? Aynı taş yalnız bir kez sayılır (üst üste kalsa bile);
 * ayrıca bekleme süresi ardışık farklı taşları da sınırlar.
 */
export function shouldBump(item: { hit: boolean }, overlapping: boolean, cooldown: BumpCooldown): boolean {
  if (!overlapping || item.hit || !cooldown.tryBump()) return false;
  item.hit = true;
  return true;
}

/** Aynı çarpmanın birden çok kez sayılmasını önler. */
export class BumpCooldown {
  private left = 0;

  constructor(private seconds: number) {}

  tryBump(): boolean {
    if (this.left > 0) return false;
    this.left = this.seconds;
    return true;
  }

  update(dt: number): void {
    this.left = Math.max(0, this.left - dt);
  }

  /** Bekleme/dokunulmazlık sürüyor mu (gemiyi yanıp söndürmek için). */
  get active(): boolean {
    return this.left > 0;
  }

  /** Dokunulmazlık: en az `seconds` boyunca çarpma sayılmaz (mevcut bekleme kısalmaz). */
  grace(seconds: number): void {
    this.left = Math.max(this.left, seconds);
  }
}
