/** Uçuş canları: taşa çarpmak 1 can götürür; canlar bitince oyuncu geriden başlar (oyun bitmez). */
export class Lives {
  static readonly MAX = 3;
  value: number;

  constructor(readonly max: number = Lives.MAX) {
    this.value = max;
  }

  /** Bir can düşer; son can gittiyse true (öldü). */
  hit(): boolean {
    this.value = Math.max(0, this.value - 1);
    return this.value === 0;
  }

  reset(): void {
    this.value = this.max;
  }
}
