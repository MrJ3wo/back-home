/** Trauma tabanlı ekran sarsıntısı (ofset trauma² ile orantılı). */
export class CameraShake {
  trauma = 0;
  private out = { x: 0, y: 0, z: 0 }; // her karede yeni nesne üretmemek için tekrar kullanılır

  add(amount: number): void {
    this.trauma = Math.min(1, this.trauma + amount);
  }

  update(dt: number): { x: number; y: number; z: number } {
    this.trauma = Math.max(0, this.trauma - dt * 0.12);
    const k = this.trauma * this.trauma * 0.9;
    if (k === 0) {
      this.out.x = this.out.y = this.out.z = 0;
    } else {
      this.out.x = (Math.random() - 0.5) * k;
      this.out.y = (Math.random() - 0.5) * k;
      this.out.z = (Math.random() - 0.5) * k;
    }
    return this.out;
  }
}
