import * as THREE from 'three';
import type { InputManager } from '../core/InputManager';
import type { Collider } from '../world/LevelBuilder';
import { groundAt, heightAt, PLAT_TOL, TERRAIN_RADIUS } from '../world/Terrain';
import { outlined } from '../world/Toon';
import { PALETTE } from '../world/SceneSetup';

const WALK = 5.5;
const RUN = 9;
const GRAVITY = 28;
const JUMP_V = 10;
const COYOTE = 0.12;
const JUMP_BUFFER = 0.11;
const RADIUS = 0.5;
const MAX_R = TERRAIN_RADIUS - 5;
const CAM_DIST = 8.5;
const MOUSE_SENS = 0.0025;
const MAX_STEP = 0.9; // yerdeyken bir karede çıkılabilecek en fazla yükseklik

const _desired = new THREE.Vector3();
const _look = new THREE.Vector3();

/**
 * Astronot modeli: krem gövde ve kask, lacivert vizör, kahverengi sırt çantası, kırmızı bant.
 * Oyundaki karakter ve sinematikteki astronot aynı modeli kullanır; head kask + vizör grubudur.
 * Yerel ileri yönü +Z'dir.
 */
export function createAstronaut(): { body: THREE.Group; head: THREE.Group } {
  const body = new THREE.Group();
  const torso = outlined(new THREE.BoxGeometry(1, 1.2, 0.8), PALETTE.cream);
  torso.position.y = 0.9;
  const head = new THREE.Group();
  head.position.y = 1.85;
  const helmet = outlined(new THREE.SphereGeometry(0.55, 8, 6), PALETTE.cream);
  const visor = outlined(new THREE.BoxGeometry(0.6, 0.3, 0.3), 0x2a3a6a, false);
  visor.position.set(0, 0, 0.4);
  head.add(helmet, visor);
  const pack = outlined(new THREE.BoxGeometry(0.7, 0.9, 0.35), PALETTE.darkCardboard);
  pack.position.set(0, 1, -0.55);
  const band = outlined(new THREE.BoxGeometry(0.22, 0.25, 0.9), 0xd8403a, false);
  band.position.set(0.55, 1.1, 0);
  const legL = outlined(new THREE.BoxGeometry(0.4, 0.5, 0.45), PALETTE.cream);
  legL.position.set(-0.25, 0.25, 0);
  const legR = legL.clone();
  legR.position.x = 0.25;
  body.add(torso, head, pack, band, legL, legR);
  return { body, head };
}

export class Player {
  readonly pos = new THREE.Vector3();
  readonly model = new THREE.Group();
  private body: THREE.Group;
  private vx = 0;
  private vy = 0;
  private vz = 0;
  private grounded = true;
  private coyote = 0;
  private jumpBuf = 0;
  private camYaw = 0.8; // başlangıçta gemiye bakar
  private camPitch = 0.35;
  private faceYaw = -2.3;
  private walkT = 0;
  private stepPhase = 0;
  onStep: ((run: boolean) => void) | null = null;
  onJump: (() => void) | null = null;
  onLand: (() => void) | null = null;

  constructor(private spawn: THREE.Vector3) {
    this.body = createAstronaut().body;
    this.model.add(this.body);
    this.respawn();
  }

  /** Bakış yönü (radyan, dünya Y ekseni): sinematik kamera yüzü bulsun diye. */
  get facing(): number {
    return this.faceYaw;
  }

  respawn(): void {
    this.pos.copy(this.spawn);
    this.pos.y = heightAt(this.pos.x, this.pos.z);
    this.vx = this.vy = this.vz = 0;
    this.grounded = true;
    this.model.position.copy(this.pos);
    this.model.rotation.y = this.faceYaw;
  }

  update(dt: number, input: InputManager, colliders: Collider[]): void {
    // Kamera dönüşü (fare)
    this.camYaw = (this.camYaw - input.mouseDX * MOUSE_SENS) % (Math.PI * 2);
    this.camPitch = Math.min(1.2, Math.max(-0.1, this.camPitch + input.mouseDY * MOUSE_SENS));
    input.mouseDX = input.mouseDY = 0;

    // Hareket yönü (kameraya göre)
    const f = (input.isDown('KeyW') ? 1 : 0) - (input.isDown('KeyS') ? 1 : 0);
    const r = (input.isDown('KeyD') ? 1 : 0) - (input.isDown('KeyA') ? 1 : 0);
    const sy = Math.sin(this.camYaw);
    const cy = Math.cos(this.camYaw);
    let wx = f * -sy + r * cy;
    let wz = f * -cy + r * -sy;
    const len = Math.hypot(wx, wz);
    const moving = len > 0.001;
    if (moving) {
      wx /= len;
      wz /= len;
    }
    const speed = input.isDown('ShiftLeft') || input.isDown('ShiftRight') ? RUN : WALK;
    const lambda = this.grounded ? 14 : 5;
    const a = 1 - Math.exp(-lambda * dt);
    this.vx += (wx * speed - this.vx) * a;
    this.vz += (wz * speed - this.vz) * a;
    const prevX = this.pos.x;
    const prevZ = this.pos.z;
    this.pos.x += this.vx * dt;
    this.pos.z += this.vz * dt;

    // Zıplama: coyote time + jump buffering
    this.coyote = this.grounded ? COYOTE : this.coyote - dt;
    this.jumpBuf -= dt;
    if (input.consumeJump()) this.jumpBuf = JUMP_BUFFER;
    if (this.jumpBuf > 0 && this.coyote > 0) {
      this.vy = JUMP_V;
      this.jumpBuf = 0;
      this.coyote = 0;
      this.grounded = false;
      this.onJump?.();
    }
    this.vy -= GRAVITY * dt;
    const prevY = this.pos.y;
    this.pos.y += this.vy * dt;

    let gy = groundAt(this.pos.x, this.pos.z, prevY);
    // Yerdeyken çok dik bir duvara yürünmez (eskiden anında tepeye ışınlanıyordu)
    if (this.grounded && gy - prevY > MAX_STEP) {
      this.pos.x = prevX;
      this.pos.z = prevZ;
      this.vx = this.vz = 0;
      gy = groundAt(prevX, prevZ, prevY);
    }
    const wasGrounded = this.grounded;
    const fallV = this.vy;
    if (this.vy <= 0 && this.pos.y <= gy + (this.grounded ? 0.35 : 0)) {
      this.pos.y = gy; // yokuş aşağıda zemine yapış
      this.vy = 0;
      this.grounded = true;
      if (!wasGrounded && fallV < -6) this.onLand?.();
    } else {
      this.grounded = false;
    }
    if (this.pos.y < -15) this.respawn();

    // Daire-daire çarpışma (XZ)
    for (let i = 0; i < colliders.length; i++) {
      const c = colliders[i];
      if (c.top !== undefined && this.pos.y >= c.top - PLAT_TOL) continue; // sütunun üstündeyiz
      const dx = this.pos.x - c.x;
      const dz = this.pos.z - c.z;
      const min = c.r + RADIUS;
      const d2 = dx * dx + dz * dz;
      if (d2 < min * min && d2 > 1e-6) {
        const d = Math.sqrt(d2);
        const push = (min - d) / d;
        this.pos.x += dx * push;
        this.pos.z += dz * push;
      }
    }

    // Ada kenarından düşmesin
    const rr = Math.hypot(this.pos.x, this.pos.z);
    if (rr > MAX_R) {
      this.pos.x *= MAX_R / rr;
      this.pos.z *= MAX_R / rr;
    }

    // Görünüm: harekete doğru dön, yürürken hafif zıpla
    if (moving) {
      const target = Math.atan2(wx, wz);
      let diff = target - this.faceYaw;
      diff = Math.atan2(Math.sin(diff), Math.cos(diff));
      this.faceYaw += diff * (1 - Math.exp(-14 * dt));
      this.walkT += dt * (speed > WALK ? 16 : 11);
      const phase = Math.floor(this.walkT / Math.PI);
      if (this.grounded && phase !== this.stepPhase) {
        this.stepPhase = phase;
        this.onStep?.(speed > WALK);
      }
    }
    this.body.position.y = moving && this.grounded ? Math.abs(Math.sin(this.walkT)) * 0.08 : 0;
    this.model.position.copy(this.pos);
    this.model.rotation.y = this.faceYaw;
  }

  updateCamera(camera: THREE.PerspectiveCamera, dt: number, snap = false): void {
    const cp = Math.cos(this.camPitch);
    _desired.set(
      this.pos.x + Math.sin(this.camYaw) * cp * CAM_DIST,
      this.pos.y + 1.6 + Math.sin(this.camPitch) * CAM_DIST,
      this.pos.z + Math.cos(this.camYaw) * cp * CAM_DIST,
    );
    _desired.y = Math.max(_desired.y, groundAt(_desired.x, _desired.z) + 0.8);
    if (snap) camera.position.copy(_desired);
    else camera.position.lerp(_desired, 1 - Math.exp(-15 * dt));
    // Yumuşatma sırasında da zeminin altına girmesin
    camera.position.y = Math.max(camera.position.y, groundAt(camera.position.x, camera.position.z) + 0.8);
    _look.set(this.pos.x, this.pos.y + 1.4, this.pos.z);
    camera.lookAt(_look);
  }
}
