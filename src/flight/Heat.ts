/**
 * Motor ısısı: itme (Boşluk) basılı tutuldukça ısınır; 1'e ulaşınca motor kilitlenir ve ısı 0.35'in altına
 * inene kadar itme çalışmaz. İtme yokken soğur. Böylece itme sınırsız kullanılamaz.
 */
export class Heat {
  static readonly UNLOCK_AT = 0.35;
  value = 0;
  locked = false;

  /** riseSeconds: kesintisiz itmeyle 0 → 1 süresi; coolSeconds: 1 → 0 soğuma süresi. */
  constructor(private riseSeconds = 4.5, private coolSeconds = 3) {}

  get canThrust(): boolean {
    return !this.locked;
  }

  /** Bu karede kilit açıldıysa/kapandıysa 'lock' | 'unlock', değilse null. riseMul: ısınma çarpanı (<1 daha yavaş). */
  update(dt: number, thrusting: boolean, riseMul = 1): 'lock' | 'unlock' | null {
    if (thrusting) this.value = Math.min(1, this.value + (dt / this.riseSeconds) * riseMul);
    else this.value = Math.max(0, this.value - dt / this.coolSeconds);
    if (!this.locked && this.value >= 1) {
      this.locked = true;
      return 'lock';
    }
    if (this.locked && this.value <= Heat.UNLOCK_AT) {
      this.locked = false;
      return 'unlock';
    }
    return null;
  }

  reset(): void {
    this.value = 0;
    this.locked = false;
  }
}
