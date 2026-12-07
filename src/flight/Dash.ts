/** Shift ile yana atılma: kısa süre dokunulmaz; iki şarj, her şarj ayrı ayrı dolar. */
export class Dash {
  static readonly DURATION = 0.35;
  static readonly COOLDOWN = 3; // bir şarjın dolma süresi
  static readonly DISTANCE = 14; // birim
  static readonly CHARGES = 2;

  private elapsed = Dash.DURATION; // atılma süresi sayacı
  private charges = Dash.CHARGES;
  private dir = 1;

  /** Yön (-1 sol, +1 sağ); şarj varsa ve atılma sürmüyorsa başlar, true döner. */
  trigger(dir: number): boolean {
    if (!this.ready) return false;
    this.dir = dir < 0 ? -1 : 1;
    this.elapsed = 0;
    this.charges -= 1;
    return true;
  }

  update(dt: number): void {
    this.elapsed = Math.min(this.elapsed + dt, Dash.DURATION);
    this.charges = Math.min(Dash.CHARGES, this.charges + dt / Dash.COOLDOWN);
  }

  reset(): void {
    this.elapsed = Dash.DURATION;
    this.charges = Dash.CHARGES;
  }

  /** Dokunulmazlık süresi içinde mi. */
  get active(): boolean {
    return this.elapsed < Dash.DURATION;
  }

  get ready(): boolean {
    return !this.active && this.charges >= 1;
  }

  /** Dolu şarj sayısı (kesirli: dolmakta olan şarj ilerlemesi dahil), 0–CHARGES. */
  get chargeLevel(): number {
    return this.charges;
  }

  /** Dash sürerken yanal hız (birim/sn), değilse 0. */
  get velocityX(): number {
    return this.active ? (this.dir * Dash.DISTANCE) / Dash.DURATION : 0;
  }

  /** Dash ilerlemesi 0–1 (takla animasyonu için); aktif değilse 0. */
  get progress(): number {
    return this.active ? this.elapsed / Dash.DURATION : 0;
  }

  get direction(): number {
    return this.dir;
  }
}
