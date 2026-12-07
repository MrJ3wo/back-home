/** Yakıt deposu: kristalle dolar, çarpmada azalır, itmede harcanır. Değer her zaman [0, MAX]. */
export class FuelSystem {
  static readonly MAX = 10;
  private static readonly BUMP_LOSS = 2;
  value = 0;

  add(n: number): void {
    this.value = Math.min(FuelSystem.MAX, this.value + n);
  }

  /** Çarpışmada en fazla 2 yakıt düşer; düşen miktarı döndürür. */
  bump(): number {
    const lost = Math.min(FuelSystem.BUMP_LOSS, this.value);
    this.value -= lost;
    return lost;
  }

  /** İtme için harcar (saniyede ≈1); yakıt yetmediyse false. */
  burn(dt: number): boolean {
    if (this.value <= 0) return false;
    this.value = Math.max(0, this.value - dt);
    return true;
  }
}
