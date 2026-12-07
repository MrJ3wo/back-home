/**
 * Tamamen Web Audio ile üretilen ses: harici dosya yok (telif sorunu yok).
 * Ambient (rüzgâr + pad + seyrek piyano) ve kısa efektler.
 */
const MASTER = 0.8;
const PENTA = [220, 261.63, 293.66, 329.63, 392, 440, 523.25, 587.33];

export class AudioManager {
  private ctx: AudioContext | null = null;
  private master!: GainNode;
  private amb!: GainNode;
  private music!: GainNode;
  private sfx!: GainNode;
  private noise!: AudioBuffer;
  private muted = false;
  private introDroneNode: { stop: () => void } | null = null;
  private volume = 1;
  private started = false;
  private hoverStep = 0;
  private menuWanted = false;
  private menuBus: GainNode | null = null;
  private menuTimer = 0;
  private menuBar = 0;
  private pianoTimer = 0;
  private engine: { gain: GainNode; stop: () => void } | null = null;
  private thrustNode: GainNode | null = null;
  private eng: { saw: OscillatorNode; sub: OscillatorNode; lp: BiquadFilterNode; gain: GainNode } | null = null;
  private sea!: GainNode; // dalga katmanlarının ortak çıkışı (uçuşta kısılır)
  private space: GainNode | null = null; // uzay atmosferi + gemi uğultusu (yalnız uçuşta açılır)

  /** İlk kullanıcı tıklamasında çağrılır (tarayıcı kuralı). */
  unlock(): void {
    if (!this.ctx) {
      // 'playback': daha büyük ses tamponu; oyun karesi ağırlaşınca oluşan cızırtıyı (buffer underrun) azaltır
      const ctx = new AudioContext({ latencyHint: 'playback' });
      this.ctx = ctx;
      this.master = ctx.createGain();
      this.master.gain.value = this.muted ? 0 : MASTER * this.volume;
      // Üst üste binen sesler patlamasın diye hafif sıkıştırıcı
      const comp = ctx.createDynamicsCompressor();
      comp.threshold.value = -14;
      comp.ratio.value = 4;
      comp.attack.value = 0.005;
      comp.release.value = 0.2;
      // Son güvenlik: sert tepeleri yakalayan limiter (üst üste binen seslerde kırpılma cızırtısını önler)
      const lim = ctx.createDynamicsCompressor();
      lim.threshold.value = -4;
      lim.knee.value = 0;
      lim.ratio.value = 20;
      lim.attack.value = 0.001;
      lim.release.value = 0.12;
      this.master.connect(comp).connect(lim).connect(ctx.destination);
      this.amb = ctx.createGain();
      this.amb.connect(this.master);
      this.music = ctx.createGain();
      this.music.gain.value = 0.5;
      this.music.connect(this.master);
      this.sfx = ctx.createGain();
      this.sfx.gain.value = 0.9;
      this.sfx.connect(this.master);
      this.noise = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate);
      const d = this.noise.getChannelData(0);
      for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    }
    void this.ctx.resume();
    if (!this.started) {
      this.started = true;
      this.startAmbient();
    }
    if (this.menuWanted) this.menuMusic(true);
  }

  /**
   * Ana menü müziği: çok kısık, yavaş, lo-fi tarzı akor döngüsü (Am9 – Fmaj7 – Cmaj7 – G6) ve seyrek pluck notalar.
   * Tarayıcı ilk etkileşime kadar ses vermez; istek hatırlanır ve unlock'ta başlar.
   */
  menuMusic(on: boolean): void {
    this.menuWanted = on;
    const c = this.ctx;
    if (!c) return;
    window.clearTimeout(this.menuTimer);
    if (!on) {
      if (this.menuBus) {
        this.menuBus.gain.cancelScheduledValues(c.currentTime);
        this.menuBus.gain.setTargetAtTime(0, c.currentTime, 0.5);
      }
      return;
    }
    if (!this.menuBus) {
      this.menuBus = c.createGain();
      this.menuBus.gain.value = 0;
      this.menuBus.connect(this.music);
    }
    this.menuBus.gain.cancelScheduledValues(c.currentTime);
    this.menuBus.gain.setTargetAtTime(0.5, c.currentTime, 1.2);
    this.menuBar = 0;
    this.menuStep();
  }

  private menuStep(): void {
    const c = this.ctx;
    const bus = this.menuBus;
    if (!this.menuWanted || !c || !bus) return;
    const BAR = 5.2;
    const chords = [
      [110, 164.81, 261.63, 329.63, 392], // Am9 (alçak)
      [87.31, 130.81, 220, 261.63, 329.63], // Fmaj7
      [130.81, 196, 246.94, 329.63, 392], // Cmaj7
      [98, 146.83, 246.94, 293.66, 392], // G6
    ];
    const ch = chords[this.menuBar % 4];
    const t = c.currentTime + 0.05;
    // Pad: yumuşak üçgen dalga, yavaş açılıp kapanan akor
    ch.forEach((f, i) => {
      const o = c.createOscillator();
      o.type = 'triangle';
      o.frequency.value = f;
      o.detune.value = (i - 2) * 4;
      const lp = c.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.value = 700;
      const g = c.createGain();
      g.gain.setValueAtTime(0.0001, t);
      g.gain.linearRampToValueAtTime(0.05, t + 1.6);
      g.gain.linearRampToValueAtTime(0.0001, t + BAR + 1.2);
      o.connect(lp).connect(g).connect(bus);
      o.start(t);
      o.stop(t + BAR + 1.3);
    });
    // Seyrek, yumuşak pluck melodi (pentatonik, akor tonlarına yakın)
    const mel = [659.25, 783.99, 880, 987.77, 523.25, 587.33];
    const hits = this.menuBar % 2 === 0 ? [0.9, 2.6, 4.0] : [1.4, 3.3];
    hits.forEach((dt) => {
      const f = mel[Math.floor(Math.random() * mel.length)];
      this.tone(f, 'sine', t + dt, 0.01, 1.6, 0.07, bus);
      this.tone(f * 2, 'sine', t + dt, 0.01, 0.5, 0.012, bus);
    });
    this.menuBar++;
    this.menuTimer = window.setTimeout(() => this.menuStep(), BAR * 1000 - 60);
  }

  suspend(): void {
    void this.ctx?.suspend();
  }

  toggleMute(): boolean {
    this.muted = !this.muted;
    if (this.ctx) this.master.gain.setTargetAtTime(this.muted ? 0 : MASTER * this.volume, this.ctx.currentTime, 0.05);
    return this.muted;
  }

  isMuted(): boolean {
    return this.muted;
  }

  getVolume(): number {
    return this.volume;
  }

  /** Genel ses seviyesi, 0–1. Sessizdeyken yalnız değeri saklar. */
  setVolume(v: number): void {
    this.volume = Math.min(1, Math.max(0, v));
    if (this.ctx && !this.muted) this.master.gain.setTargetAtTime(MASTER * this.volume, this.ctx.currentTime, 0.03);
  }

  /** Menü sesleri: kısa kâğıt "tık"ları. Ses bağlamı yokken sessiz kalır. */
  ui(kind: 'hover' | 'click' | 'back' | 'open'): void {
    const c = this.ctx;
    if (!c) return;
    const t = c.currentTime;
    if (kind === 'hover') {
      // Butonlar arası geçiş: yumuşak, kısa bir "tik-pluck"; her geçişte pentatonikte bir sonraki nota
      this.hoverStep = (this.hoverStep + 1) % 5;
      const f = [523.25, 587.33, 659.25, 783.99, 880][this.hoverStep];
      this.tone(f, 'sine', t, 0.004, 0.16, 0.16, this.sfx);
      this.tone(f * 2, 'sine', t, 0.004, 0.07, 0.04, this.sfx);
      this.noiseBurst(t, 0.04, 0.06, 'bandpass', 3200, 1.2);
    } else if (kind === 'click') {
      this.noiseBurst(t, 0.07, 0.3, 'bandpass', 1400, 0.9);
      this.tone(330, 'triangle', t, 0.004, 0.14, 0.2, this.sfx, 250);
    } else if (kind === 'back') {
      this.noiseBurst(t, 0.09, 0.2, 'bandpass', 1800, 0.8, 800);
      this.tone(247, 'triangle', t, 0.004, 0.12, 0.16, this.sfx, 190);
    } else {
      this.noiseBurst(t, 0.22, 0.2, 'bandpass', 900, 0.8, 3000);
    }
  }

  /** Not okunurken ambiyans kısılır (plan: hüzünlü an, müzik neredeyse kesilir). */
  duck(on: boolean): void {
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    this.amb.gain.setTargetAtTime(on ? 0.15 : 1, t, 0.4);
    this.music.gain.setTargetAtTime(on ? 0.1 : 0.5, t, 0.4);
  }

  // ---------- efektler ----------

  step(run: boolean): void {
    const c = this.ctx;
    if (!c) return;
    // Yumuşak toprak adımı: alçak, tok bir "tup" + altında hafif, boğuk kum gürültüsü.
    const t = c.currentTime;
    const v = 0.9 + Math.random() * 0.2; // her adım biraz farklı
    this.tone((run ? 105 : 90) * v, 'sine', t, 0.004, run ? 0.07 : 0.09, run ? 0.32 : 0.26, this.sfx, 55);
    this.noiseBurst(t, run ? 0.07 : 0.09, run ? 0.2 : 0.16, 'lowpass', 650 + Math.random() * 250, 0.6, 300);
  }

  jump(): void {
    const c = this.ctx;
    if (!c) return;
    this.tone(280, 'sine', c.currentTime, 0.01, 0.14, 0.2, this.sfx, 520);
  }

  land(): void {
    const c = this.ctx;
    if (!c) return;
    this.noiseBurst(c.currentTime, 0.1, 0.4, 'lowpass', 450, 0.7);
    this.tone(90, 'sine', c.currentTime, 0.005, 0.12, 0.35, this.sfx, 55);
  }

  pickup(part: boolean): void {
    const c = this.ctx;
    if (!c) return;
    const t = c.currentTime;
    if (part) {
      this.tone(659, 'triangle', t, 0.005, 0.3, 0.3, this.sfx);
      this.tone(988, 'triangle', t + 0.09, 0.005, 0.4, 0.3, this.sfx);
    } else {
      this.tone(880, 'triangle', t, 0.005, 0.22, 0.26, this.sfx);
    }
  }

  /** n: kaçıncı parça (1..3); her seferinde biraz daha tiz ve dolgun. */
  install(n: number): void {
    const c = this.ctx;
    if (!c) return;
    const t = c.currentTime;
    const k = 1 + n * 0.12;
    this.noiseBurst(t, 0.05, 0.25, 'bandpass', 900, 1);
    this.tone(120, 'triangle', t, 0.005, 0.22, 0.6, this.sfx, 70);
    this.tone(261.63 * k, 'sine', t + 0.05, 0.01, 0.7, 0.16, this.sfx);
    this.tone(329.63 * k, 'sine', t + 0.1, 0.01, 0.7, 0.16, this.sfx);
    this.tone(392 * k, 'sine', t + 0.15, 0.01, 0.9, 0.16, this.sfx);
  }

  page(open: boolean): void {
    const c = this.ctx;
    if (!c) return;
    const t = c.currentTime;
    this.noiseBurst(t, 0.28, 0.22, 'bandpass', open ? 3000 : 1200, 0.8, open ? 900 : 2800);
    if (open) this.piano(392, 0.2, t + 0.25, this.sfx);
  }

  /** Kalkış: yumuşak, alçak bir motor uğultusu yavaşça kabarır + sakin yükselen akor (sert/tiz ses yok). */
  takeoff(): void {
    const c = this.ctx;
    if (!c || this.engine) return;
    const t = c.currentTime;
    const src = c.createBufferSource();
    src.buffer = this.noise;
    src.loop = true;
    const lp = c.createBiquadFilter();
    lp.type = 'lowpass';
    lp.Q.value = 0.4;
    lp.frequency.setValueAtTime(120, t);
    lp.frequency.exponentialRampToValueAtTime(520, t + 6);
    const gain = c.createGain();
    gain.gain.setValueAtTime(0.0001, t);
    gain.gain.exponentialRampToValueAtTime(0.38, t + 3.5);
    src.connect(lp).connect(gain).connect(this.sfx);
    const osc = c.createOscillator();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(42, t);
    osc.frequency.exponentialRampToValueAtTime(95, t + 6);
    const og = c.createGain();
    og.gain.value = 0.5;
    osc.connect(og).connect(gain);
    src.start(t);
    osc.start(t);
    [220, 329.63, 440, 659.25, 880].forEach((f, i) => this.piano(f, 0.2, t + 0.6 + i * 0.5, this.music));
    this.music.gain.setTargetAtTime(1, t, 0.8);
    this.engine = {
      gain,
      stop: () => {
        gain.gain.setTargetAtTime(0.0001, c.currentTime, 0.6);
        window.setTimeout(() => {
          src.stop();
          osc.stop();
        }, 3000);
      },
    };
  }

  stopTakeoff(): void {
    this.engine?.stop();
    this.engine = null;
  }

  // ---------- uçuş ----------

  /** Zincirdeki basamağa göre pentatonik gamda yükselen nota; zincir bozulunca başa döner. */
  crystal(step = 0): void {
    const c = this.ctx;
    if (!c) return;
    const t = c.currentTime;
    const scale = [1, 9 / 8, 5 / 4, 3 / 2, 5 / 3]; // majör pentatonik
    const f = 523.25 * scale[step % 5] * 2 ** Math.floor(step / 5);
    this.tone(f, 'triangle', t, 0.004, 0.22, 0.2, this.sfx);
    this.tone(f * 2, 'sine', t + 0.04, 0.004, 0.3, 0.09, this.sfx);
  }

  /** Halka geçişi: kristalden ayırt edilsin diye süpürmeli, iki notalı parlak bir "vınnn-ting"; seriyle yükselir. */
  ringPass(step = 0): void {
    const c = this.ctx;
    if (!c) return;
    const t = c.currentTime;
    const f = 392 * 2 ** (Math.min(step, 7) / 12 * 2);
    this.tone(f * 0.6, 'sine', t, 0.01, 0.22, 0.12, this.sfx, f * 1.2);
    this.tone(f * 1.5, 'square', t + 0.1, 0.004, 0.25, 0.07, this.sfx);
    this.tone(f * 2, 'sine', t + 0.1, 0.004, 0.4, 0.12, this.sfx);
  }

  /** Shift atılması: kısa, hızlı bir süpürme. */
  dash(): void {
    const c = this.ctx;
    if (!c) return;
    const t = c.currentTime;
    this.noiseBurst(t, 0.3, 0.4, 'bandpass', 500, 0.9, 3000);
    this.tone(300, 'sine', t, 0.01, 0.25, 0.1, this.sfx, 900);
  }

  /** Taşa çarpma: yumuşak, şiddetsiz bir "tok" ses. */
  bump(): void {
    const c = this.ctx;
    if (!c) return;
    const t = c.currentTime;
    this.noiseBurst(t, 0.18, 0.5, 'lowpass', 600, 0.7, 200);
    this.tone(110, 'sine', t, 0.005, 0.25, 0.4, this.sfx, 60);
  }

  /** İtme: basılı tutulduğu sürece süren motor uğultusu. */
  thrust(on: boolean): void {
    const c = this.ctx;
    if (!c) return;
    if (!this.thrustNode) {
      const src = c.createBufferSource();
      src.buffer = this.noise;
      src.loop = true;
      const lp = c.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.value = 900;
      const g = c.createGain();
      g.gain.value = 0.0001;
      src.connect(lp).connect(g).connect(this.sfx);
      src.start();
      this.thrustNode = g;
    }
    this.thrustNode.gain.setTargetAtTime(on ? 0.35 : 0.0001, c.currentTime, on ? 0.08 : 0.2);
  }

  /**
   * Uçuşa girerken deniz dalgaları kısılıp uzay atmosferi (derin drone, ince parıltı) ve
   * hafif bir gemi uğultusu açılır; çıkarken geri döner.
   */
  flightAmbience(on: boolean): void {
    const c = this.ctx;
    if (!c || !this.sea) return;
    if (on && !this.space) this.buildSpace();
    const t = c.currentTime;
    this.sea.gain.setTargetAtTime(on ? 0.0001 : 1, t, 1.5);
    this.space?.gain.setTargetAtTime(on ? 1 : 0.0001, t, 1.5);
    if (on) this.shipEngine(0.3);
    else this.shipEngineOff();
  }

  private buildSpace(): void {
    const c = this.ctx!;
    const t = c.currentTime;
    const bus = c.createGain();
    bus.gain.value = 0.0001;
    bus.connect(this.amb);
    this.space = bus;

    const osc = (type: OscillatorType, f: number, dest: AudioNode, gain: number): OscillatorNode => {
      const o = c.createOscillator();
      o.type = type;
      o.frequency.value = f;
      const g = c.createGain();
      g.gain.value = gain;
      o.connect(g).connect(dest);
      o.start(t);
      return o;
    };
    const slow = (target: AudioParam, depth: number, hz: number): void => {
      const l = c.createOscillator();
      l.frequency.value = hz;
      const lg = c.createGain();
      lg.gain.value = depth;
      l.connect(lg).connect(target);
      l.start(t);
    };

    // Derin drone: iki hafif ayrık sinüs birbirine karışıp yavaşça "nefes alır".
    osc('sine', 55, bus, 0.05);
    osc('sine', 55.5, bus, 0.05);
    osc('sine', 82.4, bus, 0.018);

    // İnce parıltı: yüksek, çok kısık, yavaşça beliren iki sinüs.
    const shimmer = c.createGain();
    shimmer.gain.value = 0.004;
    shimmer.connect(bus);
    slow(shimmer.gain, 0.0035, 0.06);
    osc('sine', 659.25, shimmer, 1);
    osc('sine', 987.77, shimmer, 0.7);
  }

  /**
   * Gemi motoru: testere + alt ton + hafif hava gürültüsü, ayrı bir katman (ambiyanstan bağımsız).
   * throttle 0–1: hıza ve itmeye göre ses, perde ve parlaklık yükselir. Uçuşta her karede çağrılır.
   */
  shipEngine(throttle: number): void {
    const c = this.ctx;
    if (!c) return;
    if (!this.eng) this.buildEngine();
    const e = this.eng!;
    const k = Math.min(1, Math.max(0, throttle));
    const t = c.currentTime;
    e.saw.frequency.setTargetAtTime(48 + 32 * k, t, 0.2);
    e.sub.frequency.setTargetAtTime(24 + 16 * k, t, 0.2);
    e.lp.frequency.setTargetAtTime(150 + 250 * k, t, 0.2);
    e.gain.gain.setTargetAtTime(0.03 + 0.05 * k, t, 0.3);
  }

  shipEngineOff(): void {
    if (this.ctx && this.eng) this.eng.gain.gain.setTargetAtTime(0.0001, this.ctx.currentTime, 0.4);
  }

  private buildEngine(): void {
    const c = this.ctx!;
    const t = c.currentTime;
    const gain = c.createGain();
    gain.gain.value = 0.0001;
    gain.connect(this.sfx);
    const lp = c.createBiquadFilter();
    lp.type = 'lowpass';
    lp.Q.value = 0.8;
    lp.frequency.value = 500;
    // Titreme ayrı bir kademede (çarpan 1 ± 0.08); ana kazanca eklenseydi motor kapalıyken de duyulurdu.
    const trem = c.createGain();
    trem.gain.value = 1;
    lp.connect(trem).connect(gain);
    const saw = c.createOscillator();
    saw.type = 'sine'; // yumuşak uğultu; testere dalgası sert ve yorucuydu
    saw.frequency.value = 50;
    const sg = c.createGain();
    sg.gain.value = 0.6;
    saw.connect(sg).connect(lp);
    const sub = c.createOscillator();
    sub.type = 'triangle';
    sub.frequency.value = 30;
    const bg = c.createGain();
    bg.gain.value = 0.4;
    sub.connect(bg).connect(lp);
    // Hava/yakıt uğultusu: filtrelenmiş gürültü, hafif.
    const nz = c.createBufferSource();
    nz.buffer = this.noise;
    nz.loop = true;
    const nf = c.createBiquadFilter();
    nf.type = 'lowpass';
    nf.frequency.value = 900;
    const ng = c.createGain();
    ng.gain.value = 0.12;
    nz.connect(nf).connect(ng).connect(lp);
    // Hafif titreme: motor hep aynı perdede donuk durmasın.
    const tremolo = c.createOscillator();
    tremolo.frequency.value = 2.5;
    const tg = c.createGain();
    tg.gain.value = 0.05;
    tremolo.connect(tg).connect(trem.gain);
    saw.start(t);
    sub.start(t);
    nz.start(t, Math.random());
    tremolo.start(t);
    this.eng = { saw, sub, lp, gain };
  }

  /** Evre başında kısa bir müzik cümlesi; her evrenin kökü farklıdır. */
  flightMusic(phase: 1 | 2 | 3 | 4 | 5): void {
    const c = this.ctx;
    if (!c) return;
    const t = c.currentTime;
    const root = [220, 261.63, 196, 174.61, 146.83][phase - 1];
    const ratios = phase === 5 ? [1, 1.189, 1.498, 1.782] : [1, 1.25, 1.5, 2];
    ratios.forEach((r, i) => this.piano(root * r, phase === 4 ? 0.12 : 0.18, t + 0.2 + i * 0.35, this.music));
  }

  // ---------- ambiyans ----------

  private startAmbient(): void {
    const c = this.ctx!;
    const t = c.currentTime;
    // Deniz: üç katman. Alçak geçiren gürültünün sesi ve parlaklığı yavaşça kabarıp çekilir (dalga);
    // farklı periyotlar dalgaların üst üste binip düzensiz gelmesini sağlar, tiz hışırtı köpüğü verir.
    // gain = base ± swell (base >= swell olmalı ki negatif olmasın).
    const wave = (type: BiquadFilterType, f: number, fSwell: number, base: number, swell: number, period: number): void => {
      const src = c.createBufferSource();
      src.buffer = this.noise;
      src.loop = true;
      const flt = c.createBiquadFilter();
      flt.type = type;
      flt.frequency.value = f;
      flt.Q.value = 0.5;
      const g = c.createGain();
      g.gain.value = base;
      const lfo = c.createOscillator();
      lfo.frequency.value = 1 / period;
      const lg = c.createGain();
      lg.gain.value = swell;
      const lf = c.createGain();
      lf.gain.value = fSwell;
      lfo.connect(lg).connect(g.gain);
      lfo.connect(lf).connect(flt.frequency);
      src.connect(flt).connect(g).connect(this.sea);
      src.start(t, Math.random());
      lfo.start(t);
    };
    // Sürekli gürültü kısa sürede bıktırır: dalgalar arka planda "hissedilen" seviyede tutuldu.
    // Alçak geçiren filtre enerjinin çoğunu attığı için gain değerleri sayısal olarak büyük görünür.
    this.sea = c.createGain();
    this.sea.connect(this.amb);
    wave('lowpass', 420, 180, 0.08, 0.05, 11); // ana dalga: yumuşak, derin
    wave('lowpass', 620, 220, 0.05, 0.033, 15.5); // daha yavaş ikinci dalga
    wave('highpass', 2500, 600, 0.0022, 0.0016, 11); // dalga kabarırken ince köpük
    // Pad: üç yumuşak ses, alçak geçiren filtre yavaş açılıp kapanır
    const lp = c.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.value = 500;
    const padG = c.createGain();
    padG.gain.value = 0.03;
    [110, 164.81, 220.7].forEach((f) => {
      const o = c.createOscillator();
      o.type = 'triangle';
      o.frequency.value = f;
      o.connect(lp);
      o.start(t);
    });
    const fl = c.createOscillator();
    fl.frequency.value = 0.06;
    const flG = c.createGain();
    flG.gain.value = 180;
    fl.connect(flG).connect(lp.frequency);
    fl.start(t);
    lp.connect(padG).connect(this.amb);
    this.schedulePiano();
  }

  /** Çok seyrek, tek tek piyano notaları. */
  private schedulePiano(): void {
    this.pianoTimer = window.setTimeout(() => {
      const c = this.ctx;
      if (c && c.state === 'running') {
        const f = PENTA[Math.floor(Math.random() * PENTA.length)];
        this.piano(f, 0.09, c.currentTime, this.music);
      }
      this.schedulePiano();
    }, 6000 + Math.random() * 6000);
  }

  dispose(): void {
    window.clearTimeout(this.pianoTimer);
    window.clearTimeout(this.menuTimer);
    void this.ctx?.close();
  }


  // ---------- giriş sinematiği ----------

  /** Karadeliğe yaklaşırken yükselen, giderek tizleşen uğultu. */
  introDrone(on: boolean): void {
    const c = this.ctx;
    if (!c) return;
    if (!on) {
      this.introDroneNode?.stop();
      this.introDroneNode = null;
      return;
    }
    if (this.introDroneNode) return;
    const t = c.currentTime;
    const g = c.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(0.5, t + 7);
    g.connect(this.sfx);
    const lp = c.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.setValueAtTime(160, t);
    lp.frequency.exponentialRampToValueAtTime(1600, t + 11);
    lp.connect(g);
    const oscs = [55, 82.4, 110.6].map((f, i) => {
      const o = c.createOscillator();
      o.type = i ? 'sawtooth' : 'sine';
      o.frequency.setValueAtTime(f, t);
      o.frequency.exponentialRampToValueAtTime(f * (1.4 + i * 0.25), t + 12);
      const og = c.createGain();
      og.gain.value = i ? 0.1 : 0.55;
      o.connect(og).connect(lp);
      o.start(t);
      return o;
    });
    this.introDroneNode = {
      stop: () => {
        const n = c.currentTime;
        g.gain.cancelScheduledValues(n);
        g.gain.setTargetAtTime(0.0001, n, 0.2);
        for (const o of oscs) o.stop(n + 1.2);
      },
    };
  }

  /** Gemi karadeliğe girdiği an: gürültü patlaması + derin vuruş. */
  introImpact(): void {
    const c = this.ctx;
    if (!c) return;
    const t = c.currentTime;
    this.noiseBurst(t, 1.6, 0.7, 'lowpass', 4000, 0.7, 180);
    this.tone(62, 'sine', t, 0.01, 1.8, 0.95, this.sfx, 26);
  }

  /** Uçuş uyarısı: tek bip; ekrandaki kırmızı parlamayla aynı anda çağrılır. */
  warnBeep(high: boolean): void {
    const c = this.ctx;
    if (!c) return;
    this.tone(high ? 784 : 622, 'square', c.currentTime, 0.005, 0.16, 0.1, this.sfx);
  }

  /** Final müziği: ~36 sn, sıcak pedal akorlar ve seyrek parlak notalar. sfx yolundan çalar (kısılmaz). */
  outroTheme(): void {
    const c = this.ctx;
    if (!c) return;
    const t0 = c.currentTime + 0.2;
    const chords: [number, number[]][] = [
      [0, [174.6, 220, 261.6, 329.6]],
      [5.5, [130.8, 196, 261.6, 329.6]],
      [11, [110, 164.8, 196, 261.6]],
      [16.5, [87.3, 130.8, 220, 349.2]],
      [22, [130.8, 196, 261.6, 329.6, 392]],
      [28, [98, 146.8, 246.9, 392]],
      [33, [130.8, 196, 293.7, 329.6, 392, 523.3]],
    ];
    for (const [at, notes] of chords) {
      for (const f of notes) this.tone(f, 'triangle', t0 + at, 1.2, 5.5, 0.045, this.sfx);
    }
    for (const [at, f] of [[8, 659.3], [13, 784], [18.5, 1046.5], [24, 784], [26.5, 987.8], [34, 1046.5], [35.2, 1318.5]] as const) {
      this.tone(f, 'sine', t0 + at, 0.006, 1.8, 0.09, this.sfx);
    }
  }

  /** Kokpit alarmı: dört saniye boyunca iki tonlu, sert bip bip. */
  introAlarm(): void {
    const c = this.ctx;
    if (!c) return;
    const t = c.currentTime;
    for (let i = 0; i < 9; i++) this.tone(i % 2 ? 622 : 784, 'square', t + i * 0.5, 0.005, 0.2, 0.1, this.sfx);
  }

  /** Sakin açılış: seyrek, boşlukta yankılanan üç piyano notası. */
  introCalm(): void {
    const c = this.ctx;
    if (!c) return;
    const t = c.currentTime;
    this.piano(392, 0.16, t + 1.2, this.sfx);
    this.piano(523.25, 0.14, t + 2.6, this.sfx);
    this.piano(659.25, 0.12, t + 4.0, this.sfx);
  }

  /** Gezegende uyanış: iki yumuşak piyano notası. */
  introAwake(): void {
    const c = this.ctx;
    if (!c) return;
    const t = c.currentTime;
    this.piano(293.66, 0.2, t + 0.2, this.sfx);
    this.piano(440, 0.18, t + 1.4, this.sfx);
    this.piano(659.25, 0.14, t + 3.2, this.sfx);
  }

  // ---------- yardımcılar ----------

  private tone(
    freq: number,
    type: OscillatorType,
    t: number,
    attack: number,
    decay: number,
    peak: number,
    dest: AudioNode,
    freqEnd?: number,
  ): void {
    const c = this.ctx!;
    const o = c.createOscillator();
    o.type = type;
    o.frequency.setValueAtTime(freq, t);
    if (freqEnd) o.frequency.exponentialRampToValueAtTime(freqEnd, t + attack + decay);
    const g = c.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(peak, t + attack);
    g.gain.exponentialRampToValueAtTime(0.0001, t + attack + decay);
    o.connect(g).connect(dest);
    o.start(t);
    o.stop(t + attack + decay + 0.05);
  }

  private noiseBurst(
    t: number,
    dur: number,
    peak: number,
    type: BiquadFilterType,
    freq: number,
    q: number,
    freqEnd?: number,
  ): void {
    const c = this.ctx!;
    const s = c.createBufferSource();
    s.buffer = this.noise;
    const f = c.createBiquadFilter();
    f.type = type;
    f.Q.value = q;
    f.frequency.setValueAtTime(freq, t);
    if (freqEnd) f.frequency.exponentialRampToValueAtTime(freqEnd, t + dur);
    const g = c.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(peak, t + dur * 0.15);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    s.connect(f).connect(g).connect(this.sfx);
    s.start(t, Math.random());
    s.stop(t + dur + 0.02);
  }

  /** Basit piyano benzeri nota: temel + iki armonik, uzun sönüm. */
  private piano(freq: number, peak: number, t: number, dest: AudioNode): void {
    this.tone(freq, 'sine', t, 0.01, 3.2, peak, dest);
    this.tone(freq * 2, 'sine', t, 0.01, 1.8, peak * 0.3, dest);
    this.tone(freq * 3, 'sine', t, 0.01, 1, peak * 0.1, dest);
  }
}
