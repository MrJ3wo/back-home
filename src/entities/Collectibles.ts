import * as THREE from 'three';
import { outlined } from '../world/Toon';
import { PALETTE } from '../world/SceneSetup';
import { groundAt } from '../world/Terrain';

export type Kind = 'part' | 'resource';

interface Item {
  group: THREE.Group;
  mat: THREE.MeshToonMaterial;
  kind: Kind;
  baseY: number;
  taken: boolean;
  pop: number;
}

const PICK_RADIUS = 2.2;
const POP_TIME = 0.25;
const partGeo = new THREE.OctahedronGeometry(0.7);
const resGeo = new THREE.SphereGeometry(0.3, 6, 4);

export class Collectibles {
  parts = 0;
  resources = 0;
  nearby = false;
  onPickup: ((kind: Kind) => void) | null = null;
  private items: Item[] = [];
  private time = 0;

  constructor(
    scene: THREE.Scene,
    partPos: [number, number][],
    resPos: [number, number][],
  ) {
    const add = (kind: Kind, x: number, z: number, lift: number): void => {
      const y = groundAt(x, z) + lift; // sütun üstündeyse onun üstü
      const group = outlined(kind === 'part' ? partGeo : resGeo, PALETTE.orange, false);
      const mat = (group.children[0] as THREE.Mesh).material as THREE.MeshToonMaterial;
      if (kind === 'part') mat.emissive.setHex(0x6a3000); // uzaktan fark edilsin diye hafif parlar
      group.position.set(x, y, z);
      scene.add(group);
      this.items.push({ group, mat, kind, baseY: y, taken: false, pop: 0 });
    };
    for (const [x, z] of partPos) add('part', x, z, 1.1);
    for (const [x, z] of resPos) add('resource', x, z, 0.6);
  }

  get totalParts(): number {
    let n = 0;
    for (const it of this.items) if (it.kind === 'part') n++;
    return n;
  }

  /** Bu karede bir şey alındıysa true döner. */
  update(dt: number, player: THREE.Vector3, interact: boolean): boolean {
    this.time += dt;
    this.nearby = false;
    let best: Item | null = null;
    let bestD = PICK_RADIUS * PICK_RADIUS;
    for (let i = 0; i < this.items.length; i++) {
      const it = this.items[i];
      if (it.taken) {
        if (it.pop > 0) {
          it.pop -= dt;
          it.group.scale.setScalar(1 + (1 - it.pop / POP_TIME) * 0.8);
          if (it.pop < POP_TIME - 0.07) it.mat.emissive.setHex(0x000000);
          if (it.pop <= 0) it.group.visible = false;
        }
        continue;
      }
      it.group.position.y = it.baseY + Math.sin(this.time * 2 + i) * 0.12;
      it.group.rotation.y += dt * 1.5;
      const dx = player.x - it.group.position.x;
      const dz = player.z - it.group.position.z;
      const d = dx * dx + dz * dz;
      if (d < bestD) {
        bestD = d;
        best = it;
      }
    }
    if (!best) return false;
    this.nearby = true;
    if (interact) {
      best.taken = true;
      best.pop = POP_TIME;
      best.mat.emissive.setHex(0xffffff);
      if (best.kind === 'part') this.parts++;
      else this.resources++;
      this.onPickup?.(best.kind);
      return true;
    }
    return false;
  }
}
