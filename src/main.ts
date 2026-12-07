import * as THREE from 'three';
import { AudioManager } from './core/AudioManager';
import { CameraShake } from './core/CameraShake';
import { GameEngine } from './core/GameEngine';
import { InputManager } from './core/InputManager';
import { Collectibles } from './entities/Collectibles';
import gsap from 'gsap';
import { FlightScene } from './flight/FlightScene';
import { difficultyById, loadBest, rankFor, saveBest, type DifficultyDef, type DifficultyId, type FlightStats } from './flight/difficulty';
import { ExhaustSmoke } from './entities/ExhaustSmoke';
import { Player } from './entities/Player';
import { createLostShip, lostShipColliders, lostShipPoint, Ship } from './entities/Ship';
import { IntroCinematic } from './cinematic/IntroCinematic';
import { OutroCinematic } from './cinematic/OutroCinematic';
import { Guide } from './ui/Guide';
import { HUD } from './ui/HUD';
import { Menus } from './ui/Menus';
import { LevelBuilder } from './world/LevelBuilder';
import { createScene } from './world/SceneSetup';
import { Sky } from './world/Sky';
import { heightAt, HILL, PARK_END } from './world/Terrain';

const { renderer, scene, camera, sun } = createScene();
const sky = new Sky();
scene.add(sky.group, sky.particles);

const SHIP_POS: [number, number] = [-9, -5];
const LOST_POS: [number, number] = [-41, 21];
// Her parça ayrı bir yerde: biri enkazda (notta "gemimden al" deniyor), ikisi adanın zıt uçlarında.
const PARTS: [number, number][] = [
  lostShipPoint(LOST_POS[0], LOST_POS[1], 0, -9.5), // enkaz: motorların arkası
  [HILL.x, HILL.z], // kuzey: tepenin zirvesi
  [PARK_END[0], PARK_END[1]], // doğu: parkurun son sütunu
];
const RESOURCES: [number, number][] = [[6, 4], [-6, 10], [20, -4], [-14, -8], [28, 12], [-26, 4], [14, -22], [-4, -30], [0, 24], [-20, -38]];
const NOTE =
  'Kayıp astronotun notu\n\n' +
  'Burayı ev yapmaya çalıştım ama özlem hep daha güçlü çıktı.\n\n' +
  'Eğer bunu okuyorsan yalnız değilsin artık. Gemimden ne işine yarayacaksa al.\n\n' +
  'Bir gün gökyüzüne baktığında beni de hatırla.';
const PART_COST = 3; // bir parçayı gemiye takmak için gereken kaynak
const INTERACT_R = 9; // gemiler büyük: etkileşim mesafesi de geniş

const avoid = [...PARTS, ...RESOURCES].map(([x, z]) => ({ x, z, r: 1.2 }));
avoid.push({ x: SHIP_POS[0], z: SHIP_POS[1], r: 8 }, { x: LOST_POS[0], z: LOST_POS[1], r: 8 });
const level = new LevelBuilder(avoid);
level.colliders.push({ x: SHIP_POS[0], z: SHIP_POS[1], r: 3.4 }, ...lostShipColliders(...LOST_POS));
scene.add(level.group);

const ship = new Ship(...SHIP_POS);
const lostShip = createLostShip(...LOST_POS);
scene.add(ship.group, lostShip);

const collectibles = new Collectibles(scene, PARTS, RESOURCES);
const player = new Player(new THREE.Vector3(0, 0, 3));
scene.add(player.model);

const hud = new HUD();
const audio = new AudioManager();
player.onStep = (run) => audio.step(run);
player.onJump = () => audio.jump();
player.onLand = () => audio.land();
const total = Ship.SLOTS;
const refreshHud = (): void =>
  hud.setCounts(ship.installed, total, collectibles.parts - ship.installed, collectibles.resources);
refreshHud();
collectibles.onPickup = (kind) => {
  audio.pickup(kind === 'part');
  guide.hide(); // ilk topladığında rehber işini görmüştür
  refreshHud();
  if (kind === 'part' && collectibles.parts === total) {
    hud.show('Tüm gemi parçaları toplandı!\nŞimdi gemiye dön.');
    hud.setObjective(OBJ_PLACE);
  }
};

const menus = new Menus(audio, hud, {
  onStart: async () => {
    endTitle();
    await playIntro();
    play();
  },
  onResume: play,
  onQuitToTitle: () => location.reload(),
  onSpeedRun: (id) => startSpeedRun(id),
});

const guide = new Guide();
const cine = new IntroCinematic({ renderer, scene, camera, player, ship, audio });
const outro = new OutroCinematic({ renderer, audio, onRestart: () => location.reload() });

/** "Başla"dan sonra: giriş sinematiği (Esc/Boşluk ile atlanır), ardından oyun ve görev kartı. */
async function playIntro(): Promise<void> {
  hud.setHidden(true);
  engine.setState('CINEMATIC');
  await cine.play();
  hud.setHidden(false);
  guide.show(); // play() hata verse bile kart gösterilsin
  play();
}

const input = new InputManager(renderer.domElement, (locked) => {
  if (!locked && (engine.state === 'PLAYING' || engine.state === 'FLIGHT')) pause();
});

let noteOpen = false;
let noteRead = false;
let lostSeen = false;
const OBJ_FIND = 'Hedef: Turuncu gemi parçalarını ve kaynakları topla, gemine götür';
const OBJ_PLACE = 'Hedef: Parçaları gemine yerleştir (her parça için kaynak gerekir)';
const OBJ_BOARD = 'Hedef: Gemiye bin';
const smoke = new ExhaustSmoke(scene);
hud.setObjective(OBJ_FIND);
const shake = new CameraShake();
const endCam = new THREE.Vector3();

// ---------- Ana menü arka planı: kompoze edilmiş, yavaşça salınan bir "oyun içi" kadraj ----------
// Menü solda durur; konu (astronot + gemi) sağ 2/3'e yerleşir. Kamera hafifçe süzülür.
let titleMode = true;
let titleT = 0;
const titleFace = player.model.rotation.y;
const TITLE = { cam: [12, 1.6, 19], look: [-13.5, 4.4, -2], face: 0.9, fov: 48 };
function updateTitle(dt: number): void {
  titleT += dt;
  const sw = Math.sin(titleT * 0.17);
  const bob = Math.sin(titleT * 0.23);
  camera.fov = TITLE.fov;
  camera.updateProjectionMatrix();
  camera.position.set(TITLE.cam[0] + sw * 1.6, TITLE.cam[1] + bob * 0.25, TITLE.cam[2] + Math.cos(titleT * 0.17) * 0.6);
  _look.set(TITLE.look[0] + sw * 0.5, TITLE.look[1], TITLE.look[2]);
  camera.lookAt(_look);
  player.model.rotation.y = TITLE.face;
}
function endTitle(): void {
  titleMode = false;
  audio.menuMusic(false);
  player.model.rotation.y = titleFace;
  camera.fov = 60;
  camera.updateProjectionMatrix();
}
const _look = new THREE.Vector3();

function dist2D(a: THREE.Vector3, x: number, z: number): number {
  return Math.hypot(a.x - x, a.z - z);
}

function startEnding(): void {
  engine.setState('ENDING');
  hud.showHint(null);
  hud.hideNote();
  endCam.copy(camera.position);
  shake.add(0.8);
  audio.duck(false);
  audio.takeoff();
  player.model.visible = false; // oyuncu gemiye bindi
  smoke.emitting = true;
  hud.show('Kalkış!', 2000);
  ship.takeOff(() => {
    smoke.emitting = false;
    audio.stopTakeoff();
    fadeTo(1, 0x000000, 1000, startFlight);
  });
}

// ---------- Aşama 2: uzay uçuşu ----------

let flight: FlightScene | null = null;
const fade = document.createElement('div');
fade.style.cssText = 'position:fixed;inset:0;opacity:0;pointer-events:none;z-index:40;';
document.body.appendChild(fade);

function fadeTo(opacity: number, color: number, ms: number, done?: () => void): void {
  fade.style.background = `#${color.toString(16).padStart(6, '0')}`;
  gsap.to(fade, { opacity, duration: ms / 1000, onComplete: done });
}

let runDiff: DifficultyDef | null = null; // hız yarışında seçili zorluk (hikâye uçuşunda null)

function startSpeedRun(id: DifficultyId): void {
  runDiff = difficultyById(id);
  endTitle();
  menus.hide();
  play();
  startFlight({ speedrun: true, difficulty: runDiff });
}

function startFlight(opts: { speedrun?: boolean; difficulty?: DifficultyDef } = {}): void {
  if (!opts.speedrun) runDiff = null;
  flight = new FlightScene({ hud, audio, input, onFinished: finishFlight, ...opts });
  input.reset();
  hud.hideNote();
  flight.start();
  engine.setState('FLIGHT');
  fadeTo(0, 0x000000, 800);
}

/** Evre 5 sonu: ışık parlaması; hikâyede final sinematiği, hız yarışında sonuç ekranı. */
function finishFlight(stats: FlightStats): void {
  const run = runDiff;
  fadeTo(1, 0xfff0c8, 700, () => {
    flight?.dispose();
    flight = null;
    hud.setFlightMode(false);
    hud.setHidden(true);
    document.exitPointerLock();
    if (run) {
      showRunResults(stats, run);
    } else {
      engine.setState('CINEMATIC');
      outro.play();
    }
    fadeTo(0, 0xfff0c8, 600);
  });
}

function showRunResults(stats: FlightStats, d: DifficultyDef): void {
  const rank = rankFor(stats.timeS, d.par, stats.hits, stats.deaths);
  const newRecord = saveBest(d.id, stats.timeS);
  audio.menuMusic(true);
  titleMode = true; // sonuç ekranının arkasında ana menü kadrajı
  engine.setState('MENU');
  menus.showResults(
    { difficulty: d, stats, rank, best: loadBest(d.id), newRecord },
    { onRetry: () => startSpeedRun(d.id), onQuit: () => location.reload() },
  );
}

/** Not ilk kez kapandığında (not açıkken ekranı kapladığı için) parçalara yönlendirir. */
let salvageHinted = false;
function showSalvageHint(): void {
  if (salvageHinted) return;
  salvageHinted = true;
  const got = collectibles.parts;
  if (got >= total) return; // hepsi toplanmış: hedef zaten "gemine dön"
  if (got === 0) hud.show('Enkazın yanında turuncu bir parça parlıyor.\nDiğerleri çevrede bir yerlerde olmalı.', 5000);
  else hud.show(`Gemi parçası: ${got}/${total} toplandı.\nKalan ${total - got} parça çevrede bir yerlerde olmalı.`, 5000);
}

function updatePlaying(dt: number): void {
  player.update(dt, input, level.colliders);
  player.updateCamera(camera, dt);
  const interact = input.consumeInteract();
  const picked = collectibles.update(dt, player.pos, interact);

  const nearShip = dist2D(player.pos, SHIP_POS[0], SHIP_POS[1]) < INTERACT_R;
  const nearLost = dist2D(player.pos, LOST_POS[0], LOST_POS[1]) < INTERACT_R;
  const carried = collectibles.parts - ship.installed;

  let hint: string | null = null;
  if (collectibles.nearby) hint = 'E: Al';
  else if (nearShip && carried > 0) {
    hint =
      collectibles.resources >= PART_COST
        ? `E: Parçayı yerleştir (${PART_COST} kaynak)`
        : `Parçayı takmak için ${PART_COST} kaynak lazım (${collectibles.resources}/${PART_COST})`;
  }
  else if (nearShip && ship.complete) hint = 'E: Gemiye bin';
  else if (nearShip && !ship.complete) hint = `Gemi parçası lazım (${ship.installed}/${total})`;
  else if (nearLost) hint = noteOpen ? 'E: Kapat' : 'E: Enkazı incele';
  else if (!input.locked) hint = 'Kamerayı döndürmek için ekrana tıkla';
  hud.showHint(hint);

  if (!lostSeen && dist2D(player.pos, LOST_POS[0], LOST_POS[1]) < 16) {
    lostSeen = true;
    hud.show('Eski bir gemi enkazı…\nKayıp bir astronota ait olabilir.', 3500);
  }
  if (noteOpen && !nearLost) {
    noteOpen = false;
    hud.hideNote();
    audio.duck(false);
    showSalvageHint();
  }
  if (interact && !picked) {
    if (noteOpen) {
      noteOpen = false;
      hud.hideNote();
      audio.page(false);
      audio.duck(false);
      showSalvageHint();
    } else if (nearShip && ship.complete) {
      startEnding();
    } else if (nearShip && carried > 0 && collectibles.resources >= PART_COST) {
      collectibles.resources -= PART_COST;
      ship.install();
      audio.install(ship.installed);
      refreshHud();
      if (ship.complete) {
        hud.show('Gemi onarıldı!\nŞimdi gemiye bin.', 3500);
        hud.setObjective(OBJ_BOARD);
      }
    } else if (nearLost) {
      noteOpen = true;
      hud.showNote(NOTE);
      audio.page(true);
      audio.duck(true);
      if (!noteRead) {
        noteRead = true;
        // Parçaların hepsi önceden toplandıysa hedef "gemine dön" olarak kalır
        if (collectibles.parts < total) hud.setObjective('Hedef: Kayıp astronotun gemisinden kalan parçaları topla, kendi gemini onar');
      }
    }
  }
}

function updateEnding(dt: number): void {
  // Kamera sabit durur, gemiyi izler; trauma tabanlı sarsıntı (trauma² ile orantılı).
  const o = shake.update(dt);
  camera.position.set(endCam.x + o.x, endCam.y + o.y, endCam.z + o.z);
  _look.set(ship.group.position.x, ship.group.position.y + 3, ship.group.position.z);
  camera.lookAt(_look);
}

const engine = new GameEngine(
  (dt) => {
    if (engine.state === 'FLIGHT') {
      flight?.update(dt);
      return;
    }
    if (engine.state === 'PLAYING') updatePlaying(dt);
    else if (engine.state === 'CINEMATIC') (outro.active ? outro : cine).update(dt);
    else if (engine.state === 'MENU' && titleMode) updateTitle(dt);
    else if (engine.state === 'ENDING') updateEnding(dt);
    const sp = ship.group.position;
    smoke.update(dt, sp, heightAt(SHIP_POS[0], SHIP_POS[1]));
    sky.update(camera, dt);
    sun.position.set(player.pos.x + 12, player.pos.y + 18, player.pos.z + 8);
    sun.target.position.copy(player.pos);
  },
  () => {
    if (outro.active) outro.render();
    else if (cine.active) cine.render();
    else if (flight) renderer.render(flight.scene, flight.camera);
    else renderer.render(scene, camera);
  },
);

function pause(): void {
  engine.setState('PAUSED');
  hud.showHint(null);
  audio.thrust(false);
  audio.suspend();
  guide.setSuspended(true);
  menus.showPause();
}

function play(): void {
  audio.unlock();
  input.reset();
  // Sinematik sonu gibi kullanıcı etkileşimi olmayan anlarda kilit istenmez (tarayıcı reddeder); ilk tıklamada alınır.
  if (navigator.userActivation?.isActive) input.requestLock();
  menus.hide();
  guide.setSuspended(false);
  engine.setState(flight ? 'FLIGHT' : 'PLAYING');
}

renderer.domElement.addEventListener('click', () => {
  if ((engine.state === 'PLAYING' || engine.state === 'FLIGHT') && !input.locked) input.requestLock();
});

window.addEventListener('keydown', (e) => {
  if (e.code === 'KeyM' && !e.repeat) hud.show(audio.toggleMute() ? 'Ses kapalı (M)' : 'Ses açık (M)', 1200);
  // Uçuşta fare kilidi olmasa da Esc duraklatır (kalkışta Esc'e basıp kilidi bırakan oyuncu için).
  if (e.code === 'Escape' && !e.repeat && engine.state === 'FLIGHT') pause();
});

// Sekme/pencere değişince takılı tuş kalmasın ve oyun duraklasın (keyup kaybolabilir).
const onAway = (): void => {
  input.reset();
  if (engine.state === 'PLAYING' || engine.state === 'FLIGHT') pause();
};
window.addEventListener('blur', onAway);
document.addEventListener('visibilitychange', () => {
  if (document.hidden) onAway();
});

player.updateCamera(camera, 0, true);
audio.menuMusic(true);
for (const ev of ['pointerdown', 'keydown'] as const) window.addEventListener(ev, () => audio.unlock(), { once: true, capture: true });
menus.showTitle();
engine.start();
