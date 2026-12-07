const START = 0.2;
const THRUST_GAIN = 0.1; // itme + yakıt: saniyede net kazanç
const FUEL_OUT_GAIN = 0.05; // yakıt yokken kendiliğinden kurtulma

/** Evre 5: çekim zamanla artar; itme (yakıtla) karşı koyar; yakıt yoksa çekim hafifler. Kaybetmek yok. */
export class GravityWell {
  escape = START;
  private t = 0;
  private noFuelFor = 0;

  update(dt: number, thrusting: boolean, hasFuel: boolean): void {
    this.t += dt;
    if (hasFuel && thrusting) {
      this.escape += THRUST_GAIN * dt;
    } else if (hasFuel) {
      this.escape -= this.rawPull() * dt;
    } else {
      // Yakıt bitti: çekim her saniye yarıya iner, gemi yavaş yavaş kurtulur.
      this.noFuelFor += dt;
      this.escape += (FUEL_OUT_GAIN - this.rawPull() * Math.pow(0.5, this.noFuelFor)) * dt;
    }
    this.escape = Math.min(1, Math.max(0, this.escape));
  }

  /** 0–1: kamera titreşimi ve arayüz için. */
  get pull(): number {
    const decay = this.noFuelFor > 0 ? Math.pow(0.5, this.noFuelFor) : 1;
    return Math.min(1, this.rawPull() * decay);
  }

  get escaped(): boolean {
    return this.escape >= 1;
  }

  private rawPull(): number {
    return 0.12 + 0.01 * this.t;
  }
}
