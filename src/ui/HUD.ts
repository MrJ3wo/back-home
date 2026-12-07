import './hud.css';

const NS = 'http://www.w3.org/2000/svg';

function div(cls: string, parent?: HTMLElement): HTMLDivElement {
  const d = document.createElement('div');
  d.className = cls;
  parent?.appendChild(d);
  return d;
}

function span(cls: string, text = '', parent?: HTMLElement): HTMLSpanElement {
  const s = document.createElement('span');
  s.className = cls;
  s.textContent = text;
  parent?.appendChild(s);
  return s;
}

function svg(viewBox: string, inner: string, cls = ''): SVGSVGElement {
  const s = document.createElementNS(NS, 'svg');
  s.setAttribute('viewBox', viewBox);
  if (cls) s.setAttribute('class', cls);
  s.setAttribute('aria-hidden', 'true');
  s.innerHTML = inner;
  return s;
}

const DIAMOND = 'M10 1.5 L18.5 10 L10 18.5 L1.5 10 Z';
const HEART = 'M13 22 C3 14 1 9.5 1 6.8 C1 3.6 3.6 1.5 6.6 1.5 C9.6 1.5 12 3.5 13 6 C14 3.5 16.4 1.5 19.4 1.5 C22.4 1.5 25 3.6 25 6.8 C25 9.5 23 14 13 22 Z';

function pop(el: Element, cls = 'pop'): void {
  el.classList.remove(cls);
  void (el as HTMLElement).offsetWidth;
  el.classList.add(cls);
}

/** Oyun içi arayüz: keşif sayaçları, uçuş göstergeleri, bildirim, ipucu ve not. Tüm DOM burada kurulur. */
export class HUD {
  private root = div('hud');
  // keşif
  private counts: HTMLDivElement;
  private pips: HTMLElement[] = [];
  private partChip: HTMLSpanElement;
  private resChip: HTMLSpanElement;
  private partNum: HTMLSpanElement;
  private resNum: HTMLSpanElement;
  private goalText: HTMLSpanElement;
  private goal: HTMLDivElement;
  // uçuş
  private fuel: HTMLDivElement;
  private cells: HTMLDivElement;
  private heatCard: HTMLDivElement;
  private heatFill: HTMLElement;
  private heatKey = '';
  private timerCard: HTMLDivElement;
  private timerText: HTMLSpanElement;
  private timerKey = '';
  private phaseCard: HTMLDivElement;
  private phaseName: HTMLDivElement;
  private phaseDots: HTMLDivElement;
  private livesCard: HTMLDivElement;
  private hearts: SVGSVGElement[] = [];
  private dashCard: HTMLDivElement;
  private dashPips: HTMLElement[] = [];
  private dashLbl: HTMLSpanElement;
  // ortak
  private hint: HTMLDivElement;
  private toast: HTMLDivElement;
  private toastT1: HTMLDivElement;
  private toastT2: HTMLDivElement;
  private note: HTMLDivElement;

  private toastTimer = 0;
  private objectiveText = '';
  private countsText = '';
  private lastFuel = -1;
  private lastLives = -1;
  private dashKey = '';
  private lastParts = -1;
  private lastRes = -1;

  constructor() {
    const r = this.root;
    const tl = div('hud-tl', r);

    // Keşif sayacı: onarım yuvaları · taşınan parça · kaynak
    this.counts = div('hud-card hud-counts ex', tl);
    span('hud-ttl', 'Onarım', this.counts);
    const pips = div('hud-pips', this.counts);
    for (let i = 0; i < 3; i++) {
      const p = div('hud-seg', pips);
      this.pips.push(p);
    }
    div('hud-sep', this.counts);
    this.partChip = span('hud-chip', '', this.counts);
    this.partChip.title = 'Elindeki gemi parçaları';
    this.partChip.appendChild(svg('0 0 20 20', `<path d="${DIAMOND}" fill="#f2762e" stroke="#6b4a2f" stroke-width="2.5" stroke-linejoin="round"/>`));
    this.partNum = span('', '0', this.partChip);
    this.resChip = span('hud-chip', '', this.counts);
    this.resChip.title = 'Topladığın kaynaklar';
    this.resChip.appendChild(svg('0 0 20 20', '<circle cx="10" cy="10" r="7.5" fill="#f2762e" stroke="#6b4a2f" stroke-width="2.5"/>'));
    this.resNum = span('', '0', this.resChip);

    // Yakıt
    this.fuel = div('hud-card hud-fuel fl', tl);
    this.fuel.appendChild(svg('0 0 20 24', '<path d="M10 1.5 L17.5 8 L10 22.5 L2.5 8 Z" fill="#f2762e" stroke="#6b4a2f" stroke-width="2.5" stroke-linejoin="round"/>', 'hud-pip'));
    span('hud-ttl', 'Yakıt', this.fuel);
    this.cells = div('hud-cells', this.fuel);

    // Motor ısısı
    this.heatCard = div('hud-card hud-heat fl', tl);
    span('hud-ttl', 'Isı', this.heatCard);
    const hb = div('hud-bar', this.heatCard);
    this.heatFill = document.createElement('i');
    hb.appendChild(this.heatFill);

    // Süre (yalnız hız yarışı)
    this.timerCard = div('hud-card hud-timer sr', tl);
    span('hud-ttl', 'Süre', this.timerCard);
    this.timerText = span('hud-time', '0:00.0', this.timerCard);

    // Hedef
    this.goal = div('hud-goal', tl);
    this.goal.appendChild(svg('0 0 16 20', '<path d="M3 2 V19" stroke="#6b4a2f" stroke-width="2.5" stroke-linecap="round"/><path d="M3.5 3 H14 L11 7 L14 11 H3.5 Z" fill="#2fb8a8" stroke="#6b4a2f" stroke-width="2" stroke-linejoin="round"/>'));
    const gt = span('', '', this.goal);
    const gb = document.createElement('b');
    gb.textContent = 'Hedef';
    gt.appendChild(gb);
    this.goalText = span('', '', gt);

    // Evre
    this.phaseCard = div('hud-card hud-tc fl', r);
    this.phaseName = div('name', this.phaseCard);
    this.phaseDots = div('hud-dots', this.phaseCard);
    for (let i = 0; i < 5; i++) this.phaseDots.appendChild(document.createElement('i'));

    // Canlar
    this.livesCard = div('hud-card hud-tr fl', r);

    // Atılma
    this.dashCard = div('hud-card hud-bc fl', r);
    const key = document.createElement('kbd');
    key.textContent = 'Shift';
    this.dashCard.appendChild(key);
    this.dashLbl = span('hud-dash-lbl', 'Atıl', this.dashCard);
    const dashPipsEl = div('hud-dpips', this.dashCard);
    for (let n = 0; n < 2; n++) {
      const pip = div('hud-dseg', dashPipsEl);
      const fill = document.createElement('i');
      pip.appendChild(fill);
      this.dashPips.push(fill);
    }

    this.hint = div('hud-hint', r);
    this.toast = div('hud-toast', r);
    this.toast.setAttribute('role', 'status');
    this.toastT1 = div('t1', this.toast);
    this.toastT2 = div('t2', this.toast);
    this.note = div('hud-note', r);

    document.body.appendChild(r);
  }

  /** Giriş ve bitiş ekranlarında tüm HUD gizlenir. */
  setHidden(on: boolean): void {
    this.root.classList.toggle('off', on);
  }

  /** Uçuş aşamasında keşif sayacı gizlenir; yakıt, evre, can ve atılma görünür. */
  setFlightMode(on: boolean): void {
    this.root.classList.toggle('flight', on);
  }

  /** Hız yarışı: süre sayacı görünür, hedef kartı gizlenir. */
  setSpeedRun(on: boolean): void {
    this.root.classList.toggle('speedrun', on);
  }

  setTimer(seconds: number): void {
    const m = Math.floor(seconds / 60);
    const t = `${m}:${(seconds - m * 60).toFixed(1).padStart(4, '0')}`;
    if (t === this.timerKey) return;
    this.timerKey = t;
    this.timerText.textContent = t;
  }

  /** Motor ısısı 0–1; kilitliyken kırmızı ve yanıp söner. */
  setHeat(value: number, locked: boolean): void {
    const pct = Math.round(value * 50) * 2;
    const k = `${pct}:${locked}`;
    if (k === this.heatKey) return;
    this.heatKey = k;
    this.heatFill.style.width = `${pct}%`;
    this.heatCard.classList.toggle('hot', value > 0.7 && !locked);
    this.heatCard.classList.toggle('locked', locked);
  }

  /** Atılma göstergesi: charges 0–2 (kesirli); DOM yalnız anlamlı değişimde güncellenir. */
  setDash(charges: number): void {
    const ready = charges >= 1;
    const pcts = this.dashPips.map((_, n) => Math.round(Math.min(1, Math.max(0, charges - n)) * 25) * 4);
    const k = `${ready}:${pcts.join(',')}`;
    if (k === this.dashKey) return;
    const wasReady = this.dashKey.startsWith('true');
    this.dashKey = k;
    this.dashPips.forEach((p, n) => {
      p.style.width = `${pcts[n]}%`;
      p.parentElement?.classList.toggle('full', pcts[n] >= 100);
    });
    this.dashLbl.textContent = ready ? 'Atıl' : 'Dolum';
    this.dashCard.classList.toggle('ready', ready);
    if (ready && !wasReady) pop(this.dashCard, 'ready');
  }

  setLives(value: number, max: number): void {
    if (this.hearts.length !== max) {
      this.livesCard.textContent = '';
      this.hearts = [];
      for (let i = 0; i < max; i++) {
        const h = svg('0 0 26 24', `<path d="${HEART}"/>`, 'hud-heart');
        this.livesCard.appendChild(h);
        this.hearts.push(h);
      }
    }
    this.hearts.forEach((h, i) => h.classList.toggle('lost', i >= value));
    if (this.lastLives > value) {
      this.livesCard.classList.remove('hurt');
      void this.livesCard.offsetWidth;
      this.livesCard.classList.add('hurt');
    }
    this.lastLives = value;
  }

  setFuel(value: number, max: number): void {
    const n = Math.round(value);
    if (this.cells.children.length !== max) {
      this.cells.textContent = '';
      for (let i = 0; i < max; i++) div('hud-cell', this.cells);
    }
    for (let i = 0; i < max; i++) this.cells.children[i].classList.toggle('on', i < n);
    this.fuel.classList.toggle('low', n <= 2);
    if (this.lastFuel >= 0 && n > this.lastFuel) pop(this.fuel);
    this.lastFuel = n;
  }

  /** index/total verilirse evre noktaları güncellenir. */
  setPhase(name: string, index = 0, total = 5): void {
    this.phaseName.textContent = name;
    [...this.phaseDots.children].forEach((d, i) => {
      d.className = i + 1 < index ? 'done' : i + 1 === index ? 'cur' : '';
      (d as HTMLElement).style.display = i < total ? '' : 'none';
    });
  }

  /** installed: gemiye takılan; carried: elde taşınan. */
  setCounts(installed: number, total: number, carried: number, resources: number): void {
    this.countsText = `Onarım ${installed}/${total}  ·  Parça ${carried}  ·  Kaynak ${resources}`;
    this.pips.forEach((p, i) => p.classList.toggle('on', i < installed));
    this.partNum.textContent = String(carried);
    this.resNum.textContent = String(resources);
    if (this.lastParts >= 0 && carried > this.lastParts) pop(this.partChip);
    if (this.lastRes >= 0 && resources !== this.lastRes) pop(this.resChip);
    this.lastParts = carried;
    this.lastRes = resources;
  }

  setObjective(text: string): void {
    this.objectiveText = text;
    this.goalText.textContent = text.replace(/^Hedef:\s*/, '');
  }

  /** Duraklatma menüsü için: "Hedef: …" öneki olmadan güncel hedef. */
  getObjective(): string {
    return this.objectiveText.replace(/^Hedef:\s*/, '');
  }

  getCountsText(): string {
    return this.countsText;
  }

  showHint(text: string | null): void {
    if (text) this.hint.textContent = text;
    this.hint.classList.toggle('on', !!text);
  }

  private cur: { tone: string; at: number; min: number } | null = null;
  private pending: { msg: string; ms: number; tone: 'default' | 'danger'; at: number } | null = null;
  private pendTimer = 0;
  private static readonly MIN_SHOW = 1300;

  /**
   * İlk satır başlık, kalanı açıklama. Görünen kart en az MIN_SHOW kadar kalır; bu sürede gelenler
   * sıraya girer (yalnızca en yenisi tutulur, uyarı kartı öncelikli). `now` ile sıra beklenmez.
   */
  show(msg: string, ms = 2500, tone: 'default' | 'danger' = 'default', now = false): void {
    const t = performance.now();
    if (!now && this.cur && t - this.cur.at < Math.min(HUD.MIN_SHOW, this.cur.min)) {
      const keep = this.pending && this.pending.tone === 'danger' && tone !== 'danger';
      if (!keep) this.pending = { msg, ms, tone, at: t };
      window.clearTimeout(this.pendTimer);
      this.pendTimer = window.setTimeout(() => this.flush(), Math.min(HUD.MIN_SHOW, this.cur.min) - (t - this.cur.at) + 30);
      return;
    }
    this.pending = null;
    window.clearTimeout(this.pendTimer);
    this.display(msg, ms, tone);
  }

  private flush(): void {
    const p = this.pending;
    this.pending = null;
    if (p && performance.now() - p.at < 2500) this.display(p.msg, p.ms, p.tone);
  }

  private display(msg: string, ms: number, tone: 'default' | 'danger'): void {
    this.toast.classList.toggle('danger', tone === 'danger');
    const nl = msg.indexOf('\n');
    this.toastT1.textContent = nl < 0 ? msg : msg.slice(0, nl);
    this.toastT2.textContent = nl < 0 ? '' : msg.slice(nl + 1);
    this.toastT2.style.display = nl < 0 ? 'none' : '';
    this.toast.classList.add('on');
    this.cur = { tone, at: performance.now(), min: ms };
    window.clearTimeout(this.toastTimer);
    this.toastTimer = window.setTimeout(() => {
      this.toast.classList.remove('on');
      this.cur = null;
    }, ms);
  }

  showNote(text: string): void {
    this.note.textContent = text;
    this.note.classList.add('on');
  }

  hideNote(): void {
    this.note.classList.remove('on');
  }
}
