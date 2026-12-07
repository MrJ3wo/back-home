import * as THREE from 'three';
import { PALETTE } from './SceneSetup';
import { mulberry32 } from './rng';
import { createTerrain, heightAt, PLATFORMS, TERRAIN_RADIUS } from './Terrain';
import { makeInstanced, outlined } from './Toon';

export interface Collider {
  x: number;
  z: number;
  r: number;
  /** Varsa: oyuncu bu yüksekliğin üstündeyse (sütunun üstü) çarpışma yok sayılır. */
  top?: number;
}

export class LevelBuilder {
  readonly group = new THREE.Group();
  readonly colliders: Collider[] = [];
  private rng = mulberry32(7);

  /** avoid: toplanabilirlerin konumları; kaya/bitki bunların üstüne gelmez. */
  constructor(avoid: Collider[]) {
    this.group.add(createTerrain());
    this.buildPlatforms();
    this.buildRocks(avoid);
    this.buildPlants(avoid);
    this.buildFloatingRocks();
  }

  private free(x: number, z: number, margin: number, avoid: Collider[]): boolean {
    if (Math.hypot(x, z - 3) < 4) return false; // doğuş alanı
    for (const c of this.colliders) if (Math.hypot(x - c.x, z - c.z) < c.r + margin) return false;
    for (const c of avoid) if (Math.hypot(x - c.x, z - c.z) < c.r + margin) return false;
    return true;
  }

  private randomSpot(minR: number, maxR: number): [number, number] {
    const ang = this.rng() * Math.PI * 2;
    const rad = minR + Math.sqrt(this.rng()) * (maxR - minR);
    return [Math.cos(ang) * rad, Math.sin(ang) * rad];
  }

  /** Parkur sütunları: görsel + yandan çarpışma (üstüne çıkılınca devre dışı kalır). */
  private buildPlatforms(): void {
    for (const p of PLATFORMS) {
      const base = Math.min(heightAt(p.x, p.z), p.top) - 3;
      const h = p.top - base;
      const pillar = outlined(new THREE.CylinderGeometry(p.r, p.r * 1.15, h, 8), 0xc79a68);
      pillar.position.set(p.x, base + h / 2, p.z);
      const cap = outlined(new THREE.CylinderGeometry(p.r * 0.8, p.r * 0.8, 0.12, 8), PALETTE.cream, false);
      cap.position.set(p.x, p.top + 0.04, p.z);
      this.group.add(pillar, cap);
      this.colliders.push({ x: p.x, z: p.z, r: p.r, top: p.top });
    }
  }

  private buildRocks(avoid: Collider[]): void {
    const rocks: { x: number; z: number; s: number }[] = [];
    for (let tries = 0; rocks.length < 28 && tries < 600; tries++) {
      const [x, z] = this.randomSpot(5, TERRAIN_RADIUS - 8);
      const s = 1 + this.rng() * 1.6;
      if (!this.free(x, z, s + 0.8, avoid)) continue;
      rocks.push({ x, z, s });
      this.colliders.push({ x, z, r: s * 0.9 });
    }
    this.group.add(
      makeInstanced(new THREE.DodecahedronGeometry(1, 0), PALETTE.cardboard, rocks.length, (i, d) => {
        const k = rocks[i];
        d.position.set(k.x, heightAt(k.x, k.z) + k.s * 0.45, k.z);
        d.scale.set(k.s, k.s * 0.8, k.s);
        d.rotation.y = i;
      }, true),
    );
  }

  private buildPlants(avoid: Collider[]): void {
    const plants: { x: number; z: number; s: number }[] = [];
    for (let tries = 0; plants.length < 130 && tries < 900; tries++) {
      const [x, z] = this.randomSpot(4, TERRAIN_RADIUS - 8);
      if (!this.free(x, z, 0.8, avoid)) continue;
      plants.push({ x, z, s: 0.6 + this.rng() * 0.8 });
    }
    this.group.add(
      makeInstanced(new THREE.ConeGeometry(0.4, 1.4, 5), PALETTE.teal, plants.length, (i, d) => {
        const p = plants[i];
        d.position.set(p.x, heightAt(p.x, p.z) + 0.6 * p.s, p.z);
        d.scale.setScalar(p.s);
        d.rotation.y = i;
      }, false),
    );
  }

  /** Adanın çevresinde havada asılı duran kayalar. */
  private buildFloatingRocks(): void {
    const N = 16;
    const data: { x: number; y: number; z: number; s: number }[] = [];
    for (let i = 0; i < N; i++) {
      const a = (i / N) * Math.PI * 2 + this.rng() * 0.3;
      const rad = TERRAIN_RADIUS + 12 + this.rng() * 55;
      data.push({ x: Math.cos(a) * rad, y: -14 + this.rng() * 50, z: Math.sin(a) * rad, s: 2.5 + this.rng() * 6 });
    }
    this.group.add(
      makeInstanced(new THREE.DodecahedronGeometry(1, 0), PALETTE.darkCardboard, N, (i, d) => {
        const k = data[i];
        d.position.set(k.x, k.y, k.z);
        d.scale.set(k.s, k.s * 0.7, k.s);
        d.rotation.set(i, i * 2, 0);
      }, false),
    );
  }
}
