import * as THREE from 'three';
import gsap from 'gsap';
import type { AudioManager } from '../core/AudioManager';
import { CameraShake } from '../core/CameraShake';
import type { InputManager } from '../core/InputManager';
import { ExhaustSmoke } from '../entities/ExhaustSmoke';
import { Ship } from '../entities/Ship';
import type { HUD } from '../ui/HUD';
import { outlineMaterial } from '../world/Toon';
import { Sky } from '../world/Sky';
import { BumpCooldown, overlaps, shouldBump } from './collision';
import { Trail } from './Trail';
import { Warning } from './Warning';
import { Dash } from './Dash';
import { CrystalChain } from './combo';
import { Fx } from './Fx';
import { Field } from './Field';
import { FuelSystem } from './FuelSystem';
import { GravityWell } from './GravityWell';
import { Lives } from './Lives';
import { Heat } from './Heat';
import { NoteQueue } from './NoteQueue';
import { NORMAL, newStats, type DifficultyDef, type FlightStats } from './difficulty';
import { PHASES, PhaseTracker, type PhaseDef } from './phases';
import { ShipControl } from './ShipControl';

export interface FlightDeps {
  hud: HUD;
  audio: AudioManager;
  input: InputManager;
  onFinished: (stats: FlightStats) => void;
  difficulty?: DifficultyDef;
  /** Hız yarışı: geri sayım, süre sayacı ve sonuç ekranı. */
  speedrun?: boolean;
}

const SHIP_R = 1.2;
const SHIP_SCALE = 0.5;
const RESPAWN_BACK = 400; // ölünce evre içinde geri sarılan mesafe (≈ 12 sn)
const RESPAWN_GRACE = 3; // ölümden sonra dokunulmazlık (sn)
const SPEED_DUST = 150;

/** Uçuş aşaması: gemi sabit, dünya ona doğru akar. Mantık saf modüllerde; burası onları birleştirir. */
export class FlightScene {
  readonly scene = new THREE.Scene();
  readonly camera = new THREE.PerspectiveCamera(60, window.innerWidth / window.innerHeight, 0.3, 1600);
  readonly fuel = new FuelSystem();
  readonly lives: Lives;
  readonly heat: Heat;
  readonly stats: FlightStats = newStats();
  private diff: DifficultyDef;
  private countdown = 0;
  private finishT = 0;
  private lastCount = 0;
  readonly tracker = new PhaseTracker(PHASES);
  readonly well = new GravityWell();
  readonly control = new ShipControl({ x: 12, y: 7 });
  readonly ship = new Ship(0, 0);
  readonly field: Field;
  private fx: Fx;
  private evVals = new Map<string, number>();
  private meteorKey = '';
  private meteorN = 0;
  private sky = new Sky();
  private smoke: ExhaustSmoke;
  private shake = new CameraShake();
  private bump = new BumpCooldown(1);
  private chain = new CrystalChain();
  private dash = new Dash();
  private prevShift = false;
  private lastDir = 1;
  private bankY = 0;
  private notes = new NoteQueue(4);
  private hole = new THREE.Group();
  private dust: THREE.Points;
  private trails = [new Trail(-0.55, 0xffc98a), new Trail(0.55, 0xffc98a)];
  private boostK = 0; // 0–1: hızlanma yumuşatılmış
  private prevX = 0;
  private prevY = 0;
  private dustPos: Float32Array;
  private axis = { x: 0, y: 0 };
  private bg = new THREE.Color(PHASES[0].bgColor);
  private fog = new THREE.Fog(PHASES[0].fog.color, PHASES[0].fog.near, PHASES[0].fog.far);
  private thrustOn = false;
  private finishing = false; // Evre 5 bitti: kısa düşüş sahnesi
  private done = false;
  private fallT = 0;
  private t = 0;
  private rushT = 0; // turbo süresi (halka/kristal zinciri ödülü)
  private ringStreak = 0;
  private fired = new Set<string>();
  private warnOn = false;
  private warnClock = 0;
  private warnBeat = 0;
  private giantSide = 1;
  private meteorsLeft = 0;
  private meteorIn = 0;
  private warn = new Warning();

  constructor(private deps: FlightDeps) {
    const { scene } = this;
    this.diff = deps.difficulty ?? NORMAL;
    this.lives = new Lives(this.diff.lives);
    this.heat = new Heat(this.diff.heatRise, 3);
    this.fuel.add(this.diff.startFuel);
    scene.background = this.bg;
    scene.fog = this.fog;
    scene.add(new THREE.HemisphereLight(0xffd9a8, 0x4b2e83, 0.9));
    const sun = new THREE.DirectionalLight(0xffc58a, 1.4);
    sun.position.set(8, 10, 12);
    scene.add(sun);
    this.sky.dome.visible = false; // evre renkleri ve sis arka plandan gelir
    this.sky.hole.visible = false; // Evre 5'in kendi karadelik kapısı var
    scene.add(this.sky.group);

    this.ship.prepareForFlight();
    this.ship.group.scale.setScalar(SHIP_SCALE);
    scene.add(this.ship.group);
    for (const tr of this.trails) scene.add(tr.mesh);

    this.field = new Field(scene);
    this.fx = new Fx(scene);
    this.field.densityMul = this.diff.densityMul;
    this.smoke = new ExhaustSmoke(scene, 100);
    this.smoke.axis.set(0, 0, 1);
    this.smoke.sizeScale = 0.35;

    // Karadelik kapısı (Evre 5): siyah küre + turuncu halka; yaklaştıkça büyür.
    const hm = new THREE.Mesh(new THREE.SphereGeometry(30, 14, 10), new THREE.MeshBasicMaterial({ color: 0x03030c, fog: false }));
    const ring = new THREE.Mesh(
      new THREE.RingGeometry(40, 62, 32),
      new THREE.MeshBasicMaterial({ color: 0xffb35a, side: THREE.DoubleSide, fog: false }),
    );
    this.hole.add(hm, ring);
    this.hole.position.set(0, 0, -600);
    this.hole.visible = false;
    scene.add(this.hole);

    // Hız hissi: akan toz.
    this.dustPos = new Float32Array(SPEED_DUST * 3);
    for (let i = 0; i < SPEED_DUST; i++) this.respawnDust(i, true);
    const dg = new THREE.BufferGeometry();
    dg.setAttribute('position', new THREE.BufferAttribute(this.dustPos, 3));
    this.dust = new THREE.Points(
      dg,
      new THREE.PointsMaterial({ color: 0xf0e2c8, size: 2.2, sizeAttenuation: false, fog: false, transparent: true, opacity: 0.7 }),
    );
    this.dust.frustumCulled = false;
    scene.add(this.dust);

    this.camera.position.set(0, 4, 14);
    window.addEventListener('resize', this.onResize);
  }

  start(): void {
    const { hud, audio } = this.deps;
    hud.setFlightMode(true);
    hud.setFuel(this.fuel.value, FuelSystem.MAX);
    hud.setLives(this.lives.value, this.lives.max);
    hud.setPhase(PHASES[0].name, 1, PHASES.length);
    hud.setObjective('Hedef: Asteroitlerden kaçın, kristal topla, eve giden yolu bul');
    hud.setSpeedRun(!!this.deps.speedrun);
    hud.setTimer(0);
    hud.setHeat(0, false);
    if (this.deps.speedrun) {
      this.countdown = 3.2;
      this.lastCount = 4;
    } else {
      hud.show(`Evre 1: ${PHASES[0].name}
Shift: yana atıl (kısa süre dokunulmaz)`, 3500);
    }
    audio.flightAmbience(true);
    audio.flightMusic(1);
    this.smoke.emitting = true;
  }

  update(dt: number): void {
    if (this.done) return;
    if (this.finishing) {
      this.fall(dt);
      return;
    }
    const { input, hud, audio } = this.deps;
    if (this.countdown > 0) {
      this.tickCountdown(dt);
      this.updateShip(dt, 0);
      this.updateCamera(dt);
      this.sky.update(this.camera, dt);
      return;
    }
    this.t += dt;
    const phase = this.tracker.phase;

    // Giriş
    const k = (c: string): boolean => input.isDown(c);
    this.axis.x = (k('KeyD') || k('ArrowRight') ? 1 : 0) - (k('KeyA') || k('ArrowLeft') ? 1 : 0);
    this.axis.y = (k('KeyW') || k('ArrowUp') ? 1 : 0) - (k('KeyS') || k('ArrowDown') ? 1 : 0);
    const shiftDown = k('ShiftLeft') || k('ShiftRight');
    if (this.axis.x !== 0) this.lastDir = this.axis.x;
    if (shiftDown && !this.prevShift && this.dash.trigger(this.axis.x || this.lastDir)) {
      audio.dash();
      this.stats.dashes++;
      this.shake.add(0.15);
    }
    this.prevShift = shiftDown;
    const wantThrust = k('Space') && this.heat.canThrust;
    const thrusting = wantThrust && this.fuel.burn(dt);
    const heatEv = this.heat.update(dt, thrusting, phase.id === 5 ? 0.5 : 1); // Evre 5'te çekime karşı koymak için daha yavaş ısınır
    if (heatEv === 'lock') {
      this.stats.overheats++;
      hud.show('Motor aşırı ısındı!\nSoğumasını bekle', 1800, 'danger');
      audio.bump();
    } else if (heatEv === 'unlock') {
      hud.show('Motor soğudu', 900);
    }
    hud.setHeat(this.heat.value, this.heat.locked);
    if (this.deps.speedrun) hud.setTimer(this.t);
    if (thrusting !== this.thrustOn) {
      this.thrustOn = thrusting;
      audio.thrust(thrusting);
    }
    if (wantThrust) hud.setFuel(this.fuel.value, FuelSystem.MAX);

    // Hareket ve ilerleme
    const pullSlow = phase.id === 5 ? 1 - 0.4 * this.well.pull : 1;
    this.rushT = Math.max(0, this.rushT - dt);
    this.control.update(dt, this.axis, thrusting, phase.speed * this.diff.speedMul * pullSlow * (this.rushT > 0 ? 1.4 : 1));
    this.dash.update(dt);
    this.control.nudgeX(this.dash.velocityX * dt);
    hud.setDash(this.dash.chargeLevel);
    const speed = this.control.speed * this.notes.speedFactor;
    this.tracker.advance(speed * dt);
    for (const e of this.tracker.takeEvents()) {
      if (e.type === 'phase') this.enterPhase(e.phase);
      else if (!this.deps.speedrun) this.notes.push(e.text);
    }
    this.handleNotes(dt);
    this.runEvents(dt);
    for (const g of this.field.giants) if (g.alive && g.z > -160 && g.z < 10) this.shake.add(dt * 0.5 * (1 + g.z / 160));

    this.field.update(dt, speed, this.tracker.phase, this.tracker.progress * this.tracker.phase.length);
    this.updateDust(dt, speed);
    this.fx.update(dt, speed);
    this.collide(dt);

    // Evre 5: çekim. Mesafe bitince çekim yakıtsız gibi hafifler (takılı kalmak yok).
    if (this.tracker.phase.id === 5) {
      const hasFuel = this.fuel.value > 0 && !this.tracker.done;
      this.well.update(dt, thrusting, hasFuel);
      this.hole.visible = true;
      this.hole.position.z = -150 - 450 * this.well.escape;
      this.hole.rotation.z += dt * 0.3;
      if (this.well.escaped) this.beginFall();
    }

    // Motor sesi: hız (ve itme/hızlanma) arttıkça yükselir.
    audio.shipEngine(Math.min(1, Math.max(0, (this.control.speed / (phase.speed * this.diff.speedMul) - 0.5) / 0.9)));
    this.updateShip(dt, speed);
    this.updateCamera(dt);
    this.sky.update(this.camera, dt);
  }

  dispose(): void {
    window.removeEventListener('resize', this.onResize);
    this.warn.dispose();
    this.deps.audio.thrust(false);
    this.deps.audio.flightAmbience(false);
    this.deps.audio.duck(false);
    this.deps.hud.hideNote();
    this.deps.hud.showHint(null);
    this.field.dispose();
    this.fx.dispose();
    gsap.killTweensOf(this.bg);
    gsap.killTweensOf(this.fog);
    gsap.killTweensOf(this.fog.color);
    this.scene.traverse((o) => {
      const m = o as THREE.Mesh;
      m.geometry?.dispose();
      const mat = m.material as THREE.Material | THREE.Material[] | undefined;
      if (Array.isArray(mat)) for (const x of mat) x.dispose();
      else if (mat && mat !== outlineMaterial) mat.dispose();
    });
  }

  // ---------- parçalar ----------

  private enterPhase(p: PhaseDef): void {
    const { hud, audio } = this.deps;
    hud.setPhase(p.name, p.id, PHASES.length);
    hud.show(`Evre ${p.id}: ${p.name}`, 2500);
    audio.flightMusic(p.id);
    const c = new THREE.Color(p.bgColor);
    const f = new THREE.Color(p.fog.color);
    gsap.to(this.bg, { r: c.r, g: c.g, b: c.b, duration: 2 });
    gsap.to(this.fog.color, { r: f.r, g: f.g, b: f.b, duration: 2 });
    gsap.to(this.fog, { near: p.fog.near, far: p.fog.far, duration: 2 });
    if (p.id === 5) hud.showHint('Boşluk: İTME (yakıt harcar, motoru ısıtır)');
  }

  private handleNotes(dt: number): void {
    const { hud, audio } = this.deps;
    const ev = this.notes.update(dt);
    if (!ev) return;
    if (ev.type === 'show') {
      hud.showNote(ev.text);
      audio.page(true);
      audio.duck(true);
    } else {
      hud.hideNote();
      audio.page(false);
      audio.duck(false);
    }
  }

  private collide(dt: number): void {
    const { hud, audio } = this.deps;
    const c = this.control;
    this.bump.update(dt);
    this.chain.update(dt);
    for (const a of this.field.hazards.flat()) {
      if (!a.alive || a.z < -14 || a.z > 14) continue;
      const touching = !this.dash.active && overlaps(c.x, c.y, 0, SHIP_R, a.x, a.y, a.z, a.r * 0.9);
      if (shouldBump(a, touching, this.bump)) {
        audio.bump();
        this.stats.hits++;
        this.chain.reset();
        if (this.lives.hit()) {
          this.respawn();
        } else {
          c.slow();
          this.shake.add(0.5);
          hud.setLives(this.lives.value, this.lives.max);
        }
        break; // aynı karede tek çarpma
      }
    }
    for (const rg of this.field.rings) {
      if (!rg.alive || rg.hit || rg.z < -0.5) continue;
      rg.hit = true;
      this.stats.ringsSeen++;
      if (Math.hypot(c.x - rg.x, c.y - rg.y) < rg.r * 0.9) {
        rg.alive = false;
        this.ringStreak++;
        this.stats.rings++;
        this.stats.bestRingStreak = Math.max(this.stats.bestRingStreak, this.ringStreak);
        audio.ringPass(this.ringStreak - 1);
        this.fx.ringPass(rg.x, rg.y, rg.z, rg.r, this.ringStreak - 1);
        this.shake.add(0.12);
        this.fuel.add(this.ringStreak % 5 === 0 ? 3 : 1);
        hud.setFuel(this.fuel.value, FuelSystem.MAX);
        this.rush(this.ringStreak > 1 ? `Halka ×${this.ringStreak}` : 'Halka! Turbo', 900);
      } else {
        this.ringStreak = 0;
      }
    }
    const cr = this.field.crystals;
    for (let i = 0; i < cr.length; i++) {
      const q = cr[i];
      if (!q.alive || q.z < -6 || q.z > 6) continue;
      if (overlaps(c.x, c.y, 0, SHIP_R, q.x, q.y, q.z, q.r * 1.5)) {
        this.field.collectCrystal(i);
        this.fuel.add(this.dash.active ? 2 : 1); // atılırken toplanan kristal çift yakıt
        const step = this.chain.collect();
        this.stats.crystals++;
        this.stats.bestChain = Math.max(this.stats.bestChain, step + 1);
        audio.crystal(step);
        this.fx.crystal(q.x, q.y, q.z, step);
        if (step === 7) this.rush('Kristal zinciri! Turbo');
        hud.setFuel(this.fuel.value, FuelSystem.MAX);
      }
    }
  }

  /** Son can gitti: aynı evrede biraz geriden, 3 canla ve kısa dokunulmazlıkla devam. */
  private respawn(): void {
    const { hud } = this.deps;
    this.tracker.rewind(RESPAWN_BACK);
    this.stats.deaths++;
    this.heat.reset();
    this.ringStreak = 0;
    this.rushT = 0;
    this.meteorsLeft = 0;
    this.stopWarn();
    const dist = this.tracker.progress * this.tracker.phase.length;
    for (const e of this.tracker.phase.events ?? []) if (e.at >= dist) this.fired.delete(`${this.tracker.phase.id}:${e.at}`);
    this.lives.reset();
    this.chain.reset();
    this.dash.reset();
    for (const tr of this.trails) tr.clear();
    this.field.reset(this.tracker.phase.id, this.tracker.progress * this.tracker.phase.length);
    this.control.x = 0;
    this.control.y = 0;
    this.bump.grace(RESPAWN_GRACE);
    this.shake.add(0.8);
    hud.setLives(this.lives.value, this.lives.max);
    hud.show('Gemi hasar aldı!\nBiraz geriden devam ediyorsun…', 2500);
  }

  /** Hız yarışı geri sayımı: 3, 2, 1, Başla! Dünya donuk; süre sayılmaz. */
  private tickCountdown(dt: number): void {
    const { hud, audio } = this.deps;
    this.countdown -= dt;
    const n = Math.ceil(this.countdown);
    if (n !== this.lastCount && n >= 1 && n <= 3) {
      this.lastCount = n;
      hud.show(String(n), 1000, 'default', true);
      audio.warnBeep(false);
    }
    if (this.countdown <= 0) {
      this.countdown = 0;
      hud.show('Başla!', 900, 'default', true);
      audio.warnBeep(true);
      audio.flightMusic(1);
    }
  }

  private rush(msg: string, ms = 1400): void {
    this.rushT = 1.6;
    this.deps.hud.show(msg, ms);
  }

  /** Olay rastgeleleri (dev kaya yönü, meteor yerleri) ilk seferde üretilip saklanır; geri sarınca aynısı gelir. */
  private evRand(key: string, i: number): number {
    const k = `${key}#${i}`;
    let v = this.evVals.get(k);
    if (v === undefined) {
      v = Math.random();
      this.evVals.set(k, v);
    }
    return v;
  }

  /** Set-piece olayları: uyarı + gecikmeli doğuş. */
  private runEvents(dt: number): void {
    const ph = this.tracker.phase;
    const dist = this.tracker.progress * ph.length;
    for (const e of ph.events ?? []) {
      const key = `${ph.id}:${e.at}`;
      if (this.fired.has(key) || dist < e.at) continue;
      this.fired.add(key);
      this.warnOn = true;
      this.warnClock = 0;
      this.warnBeat = 0;
      if (e.kind === 'giant') {
        this.giantSide = this.evRand(key, 0) < 0.5 ? -1 : 1;
        this.warn.show('UYARI · DEV KAYA', this.giantSide > 0 ? 'Sağdan geliyor — sola çekil' : 'Soldan geliyor — sağa çekil', this.giantSide);
        this.field.spawnGiant(this.giantSide, (this.evRand(key, 1) - 0.5) * 6, 230);
      } else {
        this.warn.show('UYARI · METEOR YAĞMURU', 'Hareket halinde kal, çizgileri izle', 0);
        this.meteorsLeft = Math.round(12 * this.diff.hazardMul);
        this.meteorKey = key;
        this.meteorN = 0;
        this.meteorIn = 1.6;
      }
    }
    if (this.warnOn) this.tickWarn(dt);
    if (this.meteorsLeft > 0) {
      this.meteorIn -= dt;
      if (this.meteorIn <= 0) {
        this.meteorIn = 0.45 / Math.sqrt(this.diff.hazardMul);
        this.meteorsLeft--;
        const n = 2 + this.meteorN++ * 3;
        const tx = Math.max(-11, Math.min(11, this.control.x + (this.evRand(this.meteorKey, n) - 0.5) * 10));
        const ty = Math.max(-5, Math.min(5, this.control.y + (this.evRand(this.meteorKey, n + 1) - 0.5) * 5));
        this.field.spawnMeteor(tx, ty, this.evRand(this.meteorKey, n + 2) < 0.5 ? -1 : 1);
      }
    }
  }

  /** Uyarı oyun saatiyle işler: her 0.55 sn'de bip + parlama; tehlike yakına gelince biter. */
  private tickWarn(dt: number): void {
    this.warnClock += dt;
    if (this.warnClock >= this.warnBeat * 0.55) {
      this.deps.audio.warnBeep(this.warnBeat % 2 === 0);
      if (this.warnBeat > 0) this.warn.pulse();
      this.warnBeat++;
    }
    if (this.warnClock < 1.5 || this.meteorsLeft > 0) return;
    const near = (a: { alive: boolean; z: number }): boolean => a.alive && a.z < -60;
    if (!this.field.giants.some(near) && !this.field.meteors.some(near)) this.stopWarn();
  }

  private stopWarn(): void {
    this.warnOn = false;
    this.warn.hide();
  }

  private updateShip(dt: number, speed: number): void {
    const g = this.ship.group;
    // Çarpma sonrası dokunulmazlıkta gemi yanıp söner.
    g.visible = !this.bump.active || Math.floor(this.t * 10) % 2 === 0;
    g.position.set(this.control.x, this.control.y, 0);
    // Yatış ve burun eğimi gemi hızına (yanal/dikey) bağlı: ani dönüşte daha çok yatar.
    const vx = dt > 0 ? (this.control.x - this.prevX) / dt : 0;
    const vy = dt > 0 ? (this.control.y - this.prevY) / dt : 0;
    this.prevX = this.control.x;
    this.prevY = this.control.y;
    const bank = Math.max(-0.75, Math.min(0.75, -vx * 0.055));
    const pitch = Math.max(-0.35, Math.min(0.35, vy * 0.04));
    // Burun yerel +Y; X'te -90° onu -Z'ye (ileri) çevirir. Y = burun ekseninde yatış.
    g.rotation.x += (-Math.PI / 2 + pitch - g.rotation.x) * Math.min(1, dt * 7);
    this.bankY += (bank - this.bankY) * Math.min(1, dt * 7);
    // Atılırken gemi burun ekseninde tam bir takla atar.
    g.rotation.y = this.bankY - this.dash.direction * this.dash.progress * Math.PI * 2;
    const boostTarget = Math.max(0, Math.min(1, (this.control.speed / (this.tracker.phase.speed * this.diff.speedMul) - 1) / 0.4));
    this.boostK += (boostTarget - this.boostK) * Math.min(1, dt * 4);
    for (const tr of this.trails) tr.update(dt, speed, this.control.x, this.control.y, this.boostK, g.visible);
    this.smoke.wind.z = speed;
    this.smoke.update(dt, this.tmp.set(g.position.x, g.position.y, g.position.z + 1), -1e6);
  }

  private tmp = new THREE.Vector3();

  private updateCamera(dt: number): void {
    const c = this.control;
    const o = this.shake.update(dt);
    const pull = this.tracker.phase.id === 5 ? this.well.pull : 0;
    const rumble = Math.sin(this.t * 40) * pull * 0.25;
    const tx = c.x * 0.6 + o.x + rumble;
    const ty = c.y * 0.6 + 4 + o.y + rumble;
    const a = 1 - Math.exp(-10 * dt);
    this.camera.position.x += (tx - this.camera.position.x) * a;
    this.camera.position.y += (ty - this.camera.position.y) * a;
    this.camera.position.z = 14 + 1.6 * this.boostK + o.z;
    this.camera.lookAt(c.x * 0.8, c.y * 0.8, -30);
    const fovTarget = 60 + (this.control.speed > this.tracker.phase.speed * this.diff.speedMul * 1.2 ? 10 : 0);
    this.camera.fov += (fovTarget - this.camera.fov) * a;
    this.camera.updateProjectionMatrix();
  }

  private updateDust(dt: number, speed: number): void {
    const p = this.dustPos;
    for (let i = 0; i < SPEED_DUST; i++) {
      p[i * 3 + 2] += speed * dt * (1.2 + 0.5 * this.boostK);
      if (p[i * 3 + 2] > 25) this.respawnDust(i, false);
    }
    const dm = this.dust.material as THREE.PointsMaterial;
    dm.size = 2.2 + 1.6 * this.boostK;
    dm.opacity = 0.7 + 0.3 * this.boostK;
    (this.dust.geometry.attributes.position as THREE.BufferAttribute).needsUpdate = true;
  }

  private respawnDust(i: number, anywhere: boolean): void {
    const p = this.dustPos;
    p[i * 3] = (Math.random() - 0.5) * 70;
    p[i * 3 + 1] = (Math.random() - 0.5) * 40;
    p[i * 3 + 2] = anywhere ? -200 + Math.random() * 225 : -200;
  }

  /** Kapıdan geçiş: kısa, şiddetli sarsıntı ve karadeliğe düşüş; ~2 sn sonra onFinished. */
  private beginFall(): void {
    if (this.finishing) return;
    this.finishing = true;
    this.finishT = this.t;
    this.stats.timeS = this.finishT;
    this.fallT = 0;
    this.ship.group.visible = true;
    this.shake.add(0.9);
    this.deps.hud.showHint(null);
    this.deps.hud.show('Kapıdan geçiyorsun…', 2000);
    this.deps.audio.thrust(false);
  }

  private fall(dt: number): void {
    this.fallT += dt;
    this.hole.position.z += (-20 - this.hole.position.z) * Math.min(1, dt * 2);
    this.ship.group.position.z -= 25 * this.fallT * dt;
    this.ship.group.scale.setScalar(SHIP_SCALE * Math.max(0.2, 1 - this.fallT * 0.3));
    this.shake.add(dt * 0.3);
    this.updateCamera(dt);
    this.smoke.update(dt, this.tmp.copy(this.ship.group.position), -1e6);
    if (this.fallT >= 2) {
      this.done = true;
      this.smoke.emitting = false;
      this.deps.onFinished(this.stats);
    }
  }

  private onResize = (): void => {
    this.camera.aspect = window.innerWidth / window.innerHeight;
    this.camera.updateProjectionMatrix();
  };
}
