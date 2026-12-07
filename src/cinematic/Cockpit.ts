import * as THREE from 'three';
import { createAstronaut } from '../entities/Player';
import { outlined } from '../world/Toon';

/**
 * Geminin kokpiti (sinematik için): karton paneller, ekranlar, ışıklı düğmeler, koltukta oturan astronot.
 * Yerel eksen: ileri = -Z, yukarı = +Y, sağ = +X. Pencere ön duvarda açık bırakılmıştır; dışarısı uzay sahnesidir.
 */

const KRAFT = 0xc79a6a;
const KRAFT_DARK = 0xa9784c;
const DARK = 0x6b5a4a;
const CREAM = 0xf0e2c8;
const TEAL = 0x2fb8a8;
const RED = 0xd8403a;

function box(w: number, h: number, d: number, color: number, x: number, y: number, z: number): THREE.Group {
  const o = outlined(new THREE.BoxGeometry(w, h, d), color, false);
  o.position.set(x, y, z);
  return o;
}

function basicBox(w: number, h: number, d: number, color: number, x: number, y: number, z: number): THREE.Mesh {
  const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), new THREE.MeshBasicMaterial({ color }));
  m.position.set(x, y, z);
  return m;
}

export class Cockpit {
  readonly group = new THREE.Group();
  private bulbs: THREE.MeshBasicMaterial[] = [];
  private alarmLight = new THREE.PointLight(RED, 0, 16, 1.2);
  private glowLight = new THREE.PointLight(0xffe2b0, 0, 20, 1.0);
  private charm = new THREE.Group();
  private astro = new THREE.Group();
  private head = new THREE.Group();
  private astroY = 0.32;

  constructor() {
    const g = this.group;
    // kabuk
    g.add(box(8.4, 0.2, 7.8, KRAFT_DARK, 0, -0.1, 1.3)); // zemin
    g.add(box(8.4, 0.2, 7.8, KRAFT, 0, 4.5, 1.3)); // tavan
    g.add(box(0.2, 4.6, 7.8, KRAFT, -4.1, 2.25, 1.3)); // sol duvar
    g.add(box(0.2, 4.6, 7.8, KRAFT, 4.1, 2.25, 1.3)); // sağ duvar
    g.add(box(8.4, 4.6, 0.2, KRAFT, 0, 2.25, 5.3)); // arka duvar
    for (const z of [-1.6, 0, 1.6, 3.2]) g.add(box(8.2, 0.12, 0.25, TEAL, 0, 4.36, z)); // tavan kaburgaları
    // ön: konsol ve pencere çerçevesi (pencere açık)
    g.add(box(8.2, 1.2, 1.3, DARK, 0, 0.6, -2.0));
    g.add(box(8.2, 0.5, 0.3, KRAFT_DARK, 0, 4.25, -2.6));
    g.add(box(8.2, 0.12, 0.34, TEAL, 0, 3.95, -2.6));
    for (const x of [-3.85, 3.85]) {
      const p = box(0.5, 3.2, 0.3, KRAFT_DARK, x, 2.7, -2.6);
      p.rotation.z = x < 0 ? -0.08 : 0.08;
      g.add(p);
    }
    // ekranlar
    for (const [x, c] of [[-2.3, TEAL], [0, 0x1b1b3a], [2.3, TEAL]] as const) {
      const s = basicBox(1.6, 0.9, 0.06, c, x, 1.5, -1.9);
      s.rotation.x = -0.55;
      g.add(s);
    }
    const blip = basicBox(0.9, 0.05, 0.02, CREAM, 0, 1.52, -1.86);
    blip.rotation.x = -0.55;
    g.add(blip);
    // ışıklı düğmeler
    for (let i = 0; i < 9; i++) {
      const mat = new THREE.MeshBasicMaterial({ color: TEAL });
      const b = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.14, 0.1), mat);
      b.position.set(-3.2 + i * 0.8, 1.26, -1.45);
      g.add(b);
      this.bulbs.push(mat);
    }
    // konsol köşesinde yapıştırılmış küçük bir ev resmi: eve dönmek isteyen biri
    const photo = box(0.62, 0.5, 0.05, CREAM, -3.4, 1.6, -1.78);
    photo.rotation.set(-0.55, 0.1, 0.08);
    const roof = outlined(new THREE.ConeGeometry(0.2, 0.16, 4), TEAL, false);
    roof.rotation.y = Math.PI / 4;
    roof.position.set(0, 0.08, 0.06);
    const wall = outlined(new THREE.BoxGeometry(0.2, 0.14, 0.06), KRAFT, false);
    wall.position.set(0, -0.08, 0.06);
    photo.add(roof, wall);
    g.add(photo);
    // pencerede sallanan küçük kolye
    this.charm.position.set(0.9, 3.95, -2.2);
    const string = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, 0.6, 4), new THREE.MeshBasicMaterial({ color: CREAM }));
    string.position.y = -0.3;
    const bead = outlined(new THREE.IcosahedronGeometry(0.11, 0), CREAM, false);
    bead.position.y = -0.68;
    this.charm.add(string, bead);
    g.add(this.charm);
    // koltuk
    g.add(box(1.4, 0.5, 1.3, 0x4a3a2a, 0, 0.35, 0.8));
    g.add(box(1.4, 1.1, 0.28, 0x4a3a2a, 0, 1.0, 1.5)); // alçak sırt: astronot arkadan görünsün
    // astronot
    this.buildAstronaut();
    this.astro.position.set(0, this.astroY, 0.7);
    this.astro.rotation.y = Math.PI; // pencereye bakar
    g.add(this.astro);
    // ışıklar
    const tealLight = new THREE.PointLight(TEAL, 2, 14, 1.2);
    tealLight.position.set(0, 2.4, -1.4);
    this.alarmLight.position.set(0, 4.0, -0.4);
    this.glowLight.position.set(0, 2.8, -3.4);
    g.add(tealLight, this.alarmLight, this.glowLight);
  }

  private buildAstronaut(): void {
    // Oyundaki karakterle aynı model (Player.createAstronaut)
    const { body, head } = createAstronaut();
    this.head = head;
    this.astro.add(body);
  }

  /** Yerel noktayı dünyaya çevirir (kokpit grubunun güncel yönüyle). */
  toWorld(x: number, y: number, z: number): THREE.Vector3 {
    return this.group.localToWorld(new THREE.Vector3(x, y, z));
  }

  /**
   * t: sinematik saniyesi; alarm: gerilim başladı mı; glow: pencereden gelen karadelik ışığı (0–1);
   * shake: sarsıntı şiddeti (0–1).
   */
  update(t: number, alarm: boolean, glow: number, shake: number): void {
    for (let i = 0; i < this.bulbs.length; i++) {
      const m = this.bulbs[i];
      if (alarm) m.color.setHex(Math.sin(t * 8 + i * 0.7) > 0 ? RED : 0x3a1a1a);
      else m.color.setHex(Math.sin(t * 1.5 + i) > -0.2 ? TEAL : 0x1d6b63);
    }
    this.alarmLight.intensity = alarm ? (Math.sin(t * 8) > 0 ? 9 : 1.2) : 0;
    this.glowLight.intensity = 2.5 * glow;
    this.charm.rotation.z = Math.sin(t * 1.6) * 0.06 + Math.sin(t * 7.3) * 0.3 * shake;
    this.charm.rotation.x = Math.sin(t * 5.1) * 0.2 * shake;
    // astronot: sakinken hafif başını oynatır; alarmda pencereye kilitlenir, gövde sarsılır
    this.head.rotation.y = alarm ? Math.sin(t * 30) * 0.03 * shake : Math.sin(t * 0.7) * 0.14;
    this.head.rotation.x = alarm ? 0.08 : Math.sin(t * 0.9) * 0.04;
    this.astro.rotation.z = Math.sin(t * 9) * 0.03 * shake; // sarsıntıda gövde sallanır
    this.astro.position.y = this.astroY + Math.sin(t * 37) * 0.012 * shake;
  }
}
