import '@fontsource/baloo-2/600.css';
import '@fontsource/baloo-2/700.css';
import '@fontsource/patrick-hand/index.css';
import './menus.css';
import type { AudioManager } from '../core/AudioManager';
import { CreditCards } from '../cinematic/CreditCards';
import { buildFlightGuideBody, buildGuideBody } from './Guide';
import type { HUD } from './HUD';
import { DIFFICULTIES, formatTime, loadBest, type DifficultyId, type RunResult } from '../flight/difficulty';

export interface MenuHandlers {
  /**
   * "Başla"ya basılınca, başlık çıkış animasyonu (kâğıt tepeler iner, harfler çekilir) bittikten sonra çağrılır.
   * Giriş sinematiği buraya bağlanacak: sinematiği oynat, bitince oyunu başlat.
   */
  onStart: () => void | Promise<void>;
  onResume: () => void;
  onQuitToTitle: () => void;
  /** Hız yarışı: seçilen zorlukla doğrudan uçuşa geçer. */
  onSpeedRun: (id: DifficultyId) => void;
}

export interface ResultsActions {
  onRetry: () => void;
  onQuit: () => void;
}

export interface EndScreen {
  title: string;
  text: string;
  action: string;
  onAction: () => void;
}

/** Menüdeki "Emeği geçenler" kartları: her kartın ekranda kalma süresi (sn). Son karttan sonra menüye kendiliğinden dönülür. */
const CREDIT_HOLD = [3, 9, 7];

type Screen = 'title' | 'pause' | 'end' | 'results' | '';
type Modal = 'settings' | 'confirm' | 'guide' | 'credits' | 'difficulty' | '';

const VOLUME_KEY = 'back-home.volume';

function h<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  cls = '',
  text?: string,
  attrs: Record<string, string> = {},
): HTMLElementTagNameMap[K] {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (text !== undefined) e.textContent = text;
  for (const [k, v] of Object.entries(attrs)) e.setAttribute(k, v);
  return e;
}

const HILLS: { d: string; fill: string; k: number }[] = [
  { fill: '#6a45a8', k: 6, d: 'M0,120 C200,60 330,150 520,100 S860,40 1060,110 S1420,70 1600,120 L1600,300 L0,300Z' },
  { fill: '#4b2e83', k: 14, d: 'M0,170 C180,120 380,200 600,150 S980,110 1200,170 S1500,150 1600,160 L1600,300 L0,300Z' },
  { fill: '#33205f', k: 26, d: 'M0,215 C260,170 420,240 700,205 S1100,170 1330,220 S1520,210 1600,205 L1600,300 L0,300Z' },
  { fill: '#1b1b3a', k: 42, d: 'M0,262 C300,235 520,280 820,255 S1250,240 1600,268 L1600,300 L0,300Z' },
];

function buildHills(): HTMLDivElement {
  const wrap = h('div', 'hills', undefined, { 'aria-hidden': 'true' });
  HILLS.forEach((layer, i) => {
    const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    svg.setAttribute('viewBox', '0 0 1600 300');
    svg.setAttribute('preserveAspectRatio', 'none');
    svg.style.setProperty('--k', `${layer.k}px`);
    svg.style.setProperty('--n', String(HILLS.length - i)); // öndeki katman önce yükselir
    const p = document.createElementNS('http://www.w3.org/2000/svg', 'path');
    p.setAttribute('d', layer.d);
    p.setAttribute('fill', layer.fill);
    svg.appendChild(p);
    wrap.appendChild(svg);
  });
  return wrap;
}

function keys(...labels: string[]): HTMLElement {
  const dt = h('dt');
  for (const l of labels) dt.appendChild(h('kbd', '', l));
  return dt;
}

export class Menus {
  private root = h('div', 'ui', undefined, { 'data-screen': '' });
  private titleEl = h('section', 'screen title');
  private pauseEl = h('section', 'screen pause');
  private endEl = h('section', 'screen end');
  private settingsEl = h('div', 'modal-wrap settings');
  private confirmEl = h('div', 'modal-wrap confirm');
  private guideEl = h('div', 'modal-wrap howto');
  private creditsEl = h('div', 'modal-wrap credits');
  private credits = new CreditCards({ intro: 'Emeği geçenler', farewell: 'İyi yolculuklar, kaptan.', buttonLabel: 'Ana menü', onButton: () => this.closeModal(true) });
  private creditTimer = 0;
  private difficultyEl = h('div', 'modal-wrap difficulty');
  private resultsEl = h('section', 'screen results');
  private counts = h('p', 'counts');
  private goal = h('p', 'goal');
  private slider = h('input', '', undefined, { type: 'range', min: '0', max: '100', step: '5', id: 'vol' });
  private sliderOut = h('output', '', undefined, { for: 'vol' });
  private muteBtn = h('button', 'tag quiet switch', undefined, { type: 'button', 'aria-pressed': 'false' });
  private endTitle = h('h1', 'display');
  private endText = h('p', 'tagline');
  private endAction = h('button', 'tag primary', undefined, { type: 'button' });
  private screen: Screen = '';
  private modal: Modal = '';
  private shownAt = 0;
  private busy = false;
  private quiet = false; // programatik odakta hover sesi çalmasın
  private returnFocus: HTMLElement | null = null;
  private endHandler: () => void = () => {};

  constructor(
    private audio: AudioManager,
    private hud: HUD,
    private handlers: MenuHandlers,
  ) {
    this.buildTitle();
    this.buildPause();
    this.buildEnd();
    this.buildSettings();
    this.buildConfirm();
    this.buildGuide();
    this.buildCredits();
    this.root.append(h('div', 'scrim'), this.titleEl, this.pauseEl, this.endEl, this.resultsEl, this.settingsEl, this.confirmEl, this.guideEl, this.creditsEl, this.difficultyEl);
    document.body.appendChild(this.root);

    const saved = Number(localStorage.getItem(VOLUME_KEY));
    if (localStorage.getItem(VOLUME_KEY) !== null && Number.isFinite(saved)) audio.setVolume(saved);
    this.syncSettings();

    this.root.addEventListener('focusin', this.onFocusIn);
    this.root.addEventListener('pointerover', this.onPointerOver);
    window.addEventListener('keydown', this.onKeyDown, true);
    window.addEventListener('pointermove', this.onParallax);
  }

  get current(): Screen {
    return this.screen;
  }

  // ---------- ekranlar ----------

  showTitle(): void {
    this.hud.setHidden(true);
    this.open('title', this.titleEl);
    this.focusFirst(this.titleEl);
  }

  showPause(): void {
    this.counts.textContent = this.hud.getCountsText();
    this.counts.hidden = !this.counts.textContent;
    this.goal.textContent = this.hud.getObjective();
    this.open('pause', this.pauseEl);
    this.audio.ui('open');
    this.focusFirst(this.pauseEl);
  }

  showEnd(end: EndScreen): void {
    this.hud.setHidden(true);
    this.endTitle.textContent = end.title;
    this.endText.textContent = end.text;
    this.endAction.textContent = end.action;
    this.endHandler = end.onAction;
    this.open('end', this.endEl);
    this.focusFirst(this.endEl);
  }

  /** Hız yarışı sonuç ekranı. */
  showResults(r: RunResult, actions: ResultsActions): void {
    this.hud.setHidden(true);
    const el = this.resultsEl;
    el.textContent = '';
    const { stats: st, difficulty: d } = r;
    const sheet = h('div', 'sheet');
    sheet.setAttribute('role', 'dialog');
    sheet.appendChild(h('h2', 'sheet-title', 'Hız yarışı'));
    sheet.appendChild(h('p', 'res-sub', `${d.name} zorluk`));
    const hero = h('div', 'res-hero');
    const time = h('div', 'res-time');
    time.append(h('span', 'res-time-n', formatTime(st.timeS)));
    time.append(h('span', 'res-time-l', r.newRecord ? 'Yeni rekor!' : r.best ? `Rekor ${formatTime(r.best)}` : ''));
    if (r.newRecord) time.classList.add('record');
    const rankText: Record<string, string> = { S: 'Usta', A: 'Çok iyi', B: 'İyi', C: 'Tamamlandı' };
    const rank = h('div', `res-rank r${r.rank}`);
    rank.append(h('span', 'res-rank-l', r.rank), h('span', 'res-rank-t', rankText[r.rank]));
    hero.append(time, rank);
    sheet.appendChild(hero);

    const rows: [string, string][] = [
      ['Çarpma', String(st.hits)],
      ['Gemi kaybı', String(st.deaths)],
      ['Kristal', String(st.crystals)],
      ['Halka', `${st.rings}/${st.ringsSeen}`],
      ['En uzun halka serisi', `×${st.bestRingStreak}`],
      ['En uzun kristal zinciri', String(st.bestChain)],
      ['Atılma', String(st.dashes)],
      ['Aşırı ısınma', String(st.overheats)],
      ['Hedef süre', formatTime(d.par)],
    ];
    const grid = h('dl', 'res-grid');
    for (const [k, v] of rows) {
      const row = h('div', 'res-row');
      row.append(h('dt', '', k), h('dd', '', v));
      grid.appendChild(row);
    }
    sheet.appendChild(grid);

    const act = h('div', 'actions');
    act.append(
      this.tag('Tekrar dene', actions.onRetry, 'primary', 0),
      this.tag('Zorluk seç', () => this.openModal('difficulty'), '', 1),
      this.tag('Ana menü', actions.onQuit, 'back', 2),
    );
    sheet.appendChild(act);
    const wrap = h('div', 'sheet-wrap');
    wrap.appendChild(sheet);
    el.appendChild(wrap);
    this.open('results', el);
    this.audio.ui('open');
    this.focusFirst(el);
  }

  hide(): void {
    this.closeModal(false);
    this.screen = '';
    this.root.dataset.screen = '';
    this.root.classList.remove('leaving');
    this.hud.setHidden(false);
  }

  private open(screen: Screen, el: HTMLElement): void {
    this.closeModal(false);
    this.busy = false;
    this.root.classList.remove('leaving');
    this.screen = screen;
    this.shownAt = performance.now();
    this.root.dataset.screen = screen;
    // animasyonu baştan oynat
    el.classList.remove('play');
    void el.offsetWidth;
    el.classList.add('play');
  }

  // ---------- inşa ----------

  private tag(text: string, onClick: () => void, cls = '', n = 0): HTMLButtonElement {
    const b = h('button', `tag ${cls}`.trim(), text, { type: 'button' });
    b.style.setProperty('--n', String(n));
    b.addEventListener('click', () => {
      this.audio.unlock(); // ilk tıklama ses bağlamını açar
      this.audio.ui(cls.includes('back') ? 'back' : 'click');
      onClick();
    });
    return b;
  }

  private buildTitle(): void {
    const logo = h('h1', 'logo');
    const float = h('span', 'logo-float');
    float.appendChild(h('img', 'logo-img', undefined, { src: `${import.meta.env.BASE_URL}backhome-logo.webp`, alt: 'Back Home', draggable: 'false' }));
    logo.appendChild(float);

    const tagline = h('p', 'tagline', 'Kayıp bir gemi, yarım kalmış bir yolculuk.');

    const menu = h('nav', 'menu', undefined, { 'aria-label': 'Ana menü' });
    menu.append(
      this.tag('Başla', () => void this.start(), 'primary', 0),
      this.tag('Ayarlar', () => this.openModal('settings'), '', 1),
      this.tag('Hız yarışı', () => this.openModal('difficulty'), '', 2),
      this.tag('Emeği geçenler', () => this.openModal('credits'), '', 3),
    );

    const col = h('div', 'title-col');
    col.append(logo, tagline, menu);

    const hints = h('div', 'hints', undefined, { 'aria-hidden': 'true' });
    hints.append(this.hint(['↑', '↓'], 'seç'), this.hint(['Enter'], 'onayla'));

    this.titleEl.append(buildHills(), col, hints);
  }

  private hint(ks: string[], text: string): HTMLSpanElement {
    const s = h('span');
    for (const k of ks) s.appendChild(h('kbd', '', k));
    s.append(text);
    return s;
  }

  private buildPause(): void {
    const sheet = h('div', 'sheet', undefined, { role: 'dialog', 'aria-labelledby': 'pause-title' });
    const title = h('h2', 'sheet-title', 'Duraklatıldı', { id: 'pause-title' });
    const note = h('div', 'note');
    note.append(this.counts, this.goal);

    const menu = h('nav', 'menu', undefined, { 'aria-label': 'Duraklatma menüsü' });
    menu.append(
      this.tag('Devam', () => this.handlers.onResume(), 'primary', 0),
      this.tag('Nasıl oynanır', () => this.openModal('guide'), '', 1),
      this.tag('Ayarlar', () => this.openModal('settings'), '', 2),
      this.tag('Ana menüye dön', () => this.openModal('confirm'), '', 3),
    );

    const foot = h('p', 'sheet-foot');
    foot.append(h('kbd', '', 'Esc'), 'ile devam et');
    sheet.append(title, note, menu, foot);

    const wrap = h('div', 'sheet-wrap');
    wrap.appendChild(sheet);
    this.pauseEl.appendChild(wrap);
  }

  private buildEnd(): void {
    this.endAction.addEventListener('click', () => {
      this.audio.unlock();
      this.audio.ui('click');
      this.endHandler();
    });
    const menu = h('nav', 'menu');
    menu.appendChild(this.endAction);
    const col = h('div', 'title-col');
    col.append(this.endTitle, this.endText, menu);
    this.endEl.appendChild(col);
  }

  private buildSettings(): void {
    const sheet = h('div', 'sheet', undefined, { role: 'dialog', 'aria-modal': 'true', 'aria-labelledby': 'settings-title' });
    sheet.appendChild(h('h2', 'sheet-title', 'Ayarlar', { id: 'settings-title' }));

    const row = h('div', 'row');
    row.append(h('label', '', 'Ses', { for: 'vol' }), this.slider, this.sliderOut);
    const muteRow = h('div', 'row');
    muteRow.appendChild(this.muteBtn);
    muteRow.style.marginTop = '12px';

    this.slider.addEventListener('input', () => {
      const v = Number(this.slider.value) / 100;
      this.audio.setVolume(v);
      localStorage.setItem(VOLUME_KEY, String(v));
      this.syncSettings();
    });
    this.slider.addEventListener('change', () => this.audio.ui('click'));
    this.muteBtn.addEventListener('click', () => {
      this.audio.unlock();
      this.audio.toggleMute();
      this.audio.ui('click');
      this.syncSettings();
    });

    const controls = h('div', 'controls');
    const walk = h('dl');
    walk.append(
      keys('W', 'A', 'S', 'D'), h('dd', '', 'Yürü'),
      keys('Shift'), h('dd', '', 'Koş'),
      keys('Boşluk'), h('dd', '', 'Zıpla'),
      keys('E'), h('dd', '', 'Al, yerleştir, incele'),
      keys('Fare'), h('dd', '', 'Etrafa bak'),
    );
    const fly = h('dl');
    fly.append(
      keys('W', 'A', 'S', 'D'), h('dd', '', 'Gemiyi yönlendir'),
      keys('Shift'), h('dd', '', 'Yana atıl, kısa süre dokunulmaz'),
      keys('Boşluk'), h('dd', '', 'İtme, yakıt harcar'),
    );
    const general = h('dl');
    general.append(keys('Esc'), h('dd', '', 'Duraklat'), keys('M'), h('dd', '', 'Sesi aç veya kapat'));
    for (const [name, list] of [['Yürüyüş', walk], ['Uçuş', fly], ['Genel', general]] as const) {
      const g = h('div', 'group');
      g.append(h('h3', '', name), list);
      controls.appendChild(g);
    }

    const actions = h('div', 'actions');
    actions.appendChild(this.tag('Geri', () => this.closeModal(true), 'back', 0));

    sheet.append(row, muteRow, controls, actions);
    const wrap = h('div', 'sheet-wrap');
    wrap.appendChild(sheet);
    this.settingsEl.append(wrap);
  }

  private buildGuide(): void {
    const sheet = h('div', 'sheet', undefined, { role: 'dialog', 'aria-modal': 'true', 'aria-labelledby': 'guide-title' });
    sheet.appendChild(h('h2', 'sheet-title', 'Nasıl oynanır', { id: 'guide-title' }));
    const lead = h('p', 'lead', 'Gemin hasarlı. Onarmak için çevreden şunları toplaman gerek.');
    const pages = [
      { name: 'Yerde', lead: 'Gemin hasarlı. Onarmak için çevreden şunları toplaman gerek.', body: buildGuideBody() },
      { name: 'Uçuşta', lead: 'Karadeliğe doğru uçarken kontroller ve toplanabilirler.', body: buildFlightGuideBody() },
    ];
    const tabs = h('div', 'g-tabs', undefined, { role: 'tablist' });
    const btns = pages.map((p, i) => {
      const b = h('button', 'g-tab', p.name, { type: 'button', role: 'tab' });
      b.addEventListener('click', () => {
        this.audio.unlock();
        this.audio.ui('click');
        select(i);
      });
      tabs.appendChild(b);
      return b;
    });
    const holder = h('div', 'g-page');
    holder.style.marginTop = '14px';
    const select = (i: number): void => {
      lead.textContent = pages[i].lead;
      holder.replaceChildren(pages[i].body);
      btns.forEach((b, n) => b.setAttribute('aria-selected', String(n === i)));
    };
    select(0);
    sheet.append(tabs, lead, holder);
    const actions = h('div', 'actions');
    actions.appendChild(this.tag('Geri', () => this.closeModal(true), 'back', 0));
    sheet.append(actions);
    const wrap = h('div', 'sheet-wrap');
    wrap.appendChild(sheet);
    this.guideEl.append(wrap);
  }

  private buildCredits(): void {
    this.creditsEl.setAttribute('role', 'dialog');
    this.creditsEl.setAttribute('aria-modal', 'true');
    this.creditsEl.setAttribute('aria-label', 'Emeği geçenler');
    this.creditsEl.tabIndex = -1;
    this.creditsEl.appendChild(this.credits.el);
    // tıklama bir sonraki karta geçer (son karttaki düğme hariç)
    this.creditsEl.addEventListener('pointerdown', (e) => {
      if (e.target !== this.credits.button) this.advanceCredits();
    });
  }

  /** Bir sonraki karta geç; son karttan sonra ana menüye döner. */
  private advanceCredits(): void {
    window.clearTimeout(this.creditTimer);
    if (this.modal !== 'credits') return;
    const next = this.credits.step + 1;
    if (next > this.credits.count) {
      this.audio.ui('back');
      this.closeModal(true);
      return;
    }
    this.credits.show(next);
    const hold = CREDIT_HOLD[next - 1];
    if (hold) this.creditTimer = window.setTimeout(() => this.advanceCredits(), hold * 1000);
  }

  private renderDifficulty(): void {
    const el = this.difficultyEl;
    el.textContent = '';
    const sheet = h('div', 'sheet');
    sheet.setAttribute('role', 'dialog');
    sheet.setAttribute('aria-modal', 'true');
    sheet.appendChild(h('h2', 'sheet-title', 'Hız yarışı'));
    sheet.appendChild(h('p', 'lead', 'Zorluğu seç. Süre tutulur; hasar, kristal ve halkalar sonda gösterilir.'));
    const list = h('div', 'diff-list');
    DIFFICULTIES.forEach((d, i) => {
      const b = this.tag('', () => this.handlers.onSpeedRun(d.id), 'diff', i);
      const info = h('span', 'diff-info');
      info.append(h('span', 'diff-name', d.name), h('span', 'diff-blurb', d.blurb));
      const best = loadBest(d.id);
      b.append(info, h('span', 'diff-best', best ? formatTime(best) : '—'));
      list.appendChild(b);
    });
    const actions = h('div', 'actions');
    actions.appendChild(this.tag('Geri', () => this.closeModal(true), 'back', 0));
    sheet.append(list, actions);
    const wrap = h('div', 'sheet-wrap');
    wrap.appendChild(sheet);
    el.appendChild(wrap);
  }

  private buildConfirm(): void {
    const sheet = h('div', 'sheet', undefined, { role: 'alertdialog', 'aria-modal': 'true', 'aria-labelledby': 'confirm-title' });
    const title = h('h2', 'sheet-title', 'Ana menüye dönülsün mü?', { id: 'confirm-title' });
    title.style.fontSize = '36px';
    const lead = h('p', 'lead', 'İlerleme kaydedilmiyor. Oyun baştan başlayacak.');
    const actions = h('div', 'actions');
    actions.append(
      this.tag('Vazgeç', () => this.closeModal(true), 'back', 0),
      this.tag('Evet, dön', () => this.handlers.onQuitToTitle(), '', 1),
    );
    sheet.append(title, lead, actions);
    const wrap = h('div', 'sheet-wrap');
    wrap.appendChild(sheet);
    this.confirmEl.append(wrap);
  }

  // ---------- akış ----------

  private async start(): Promise<void> {
    if (this.busy) return;
    this.busy = true;
    this.audio.ui('open');
    this.root.classList.add('leaving');
    await new Promise((r) => setTimeout(r, window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 0 : 950));
    this.hud.setHidden(false);
    this.root.dataset.screen = '';
    this.screen = '';
    this.root.classList.remove('leaving');
    await this.handlers.onStart();
  }

  private openModal(m: Exclude<Modal, ''>): void {
    this.returnFocus = document.activeElement as HTMLElement | null;
    this.modal = m;
    this.root.dataset.modal = m;
    this.syncSettings();
    if (m === 'difficulty') this.renderDifficulty();
    this.audio.ui('open');
    const el =
      m === 'settings' ? this.settingsEl : m === 'guide' ? this.guideEl : m === 'credits' ? this.creditsEl : m === 'difficulty' ? this.difficultyEl : this.confirmEl;
    // onay penceresinde varsayılan odak "Vazgeç" (ilk düğme); ayarlarda ses kaydırıcısı
    if (m === 'settings') this.quietFocus(this.slider);
    else if (m === 'credits') {
      this.credits.show(0);
      this.quietFocus(this.creditsEl); // düğme son karta kadar odak almasın
      requestAnimationFrame(() => this.advanceCredits());
    } else this.focusFirst(el);
  }

  private closeModal(restore: boolean): void {
    if (!this.modal) return;
    if (this.modal === 'credits') {
      window.clearTimeout(this.creditTimer);
      this.credits.show(0);
    }
    this.modal = '';
    delete this.root.dataset.modal;
    if (restore && this.returnFocus?.isConnected) this.quietFocus(this.returnFocus);
    this.returnFocus = null;
  }

  private syncSettings(): void {
    const v = Math.round(this.audio.getVolume() * 100);
    this.slider.value = String(v);
    this.slider.style.setProperty('--v', `${v}%`);
    this.sliderOut.textContent = `${v}%`;
    const muted = this.audio.isMuted();
    this.muteBtn.textContent = muted ? 'Ses kapalı' : 'Sesi kapat';
    this.muteBtn.setAttribute('aria-pressed', String(muted));
  }

  private focusFirst(scope: HTMLElement): void {
    const first = scope.querySelector<HTMLElement>('button, input');
    if (first) this.quietFocus(first);
  }

  private quietFocus(el: HTMLElement): void {
    this.quiet = true;
    el.focus({ preventScroll: true });
    this.quiet = false;
  }

  private activeScope(): HTMLElement | null {
    if (this.modal === 'settings') return this.settingsEl;
    if (this.modal === 'confirm') return this.confirmEl;
    if (this.modal === 'guide') return this.guideEl;
    if (this.modal === 'credits') return this.creditsEl;
    if (this.modal === 'difficulty') return this.difficultyEl;
    if (this.screen === 'title') return this.titleEl;
    if (this.screen === 'pause') return this.pauseEl;
    if (this.screen === 'end') return this.endEl;
    if (this.screen === 'results') return this.resultsEl;
    return null;
  }

  // ---------- girdi ----------

  private onFocusIn = (e: FocusEvent): void => {
    if (!this.quiet && (e.target as HTMLElement).classList?.contains('tag')) this.audio.ui('hover');
  };

  private onPointerOver = (e: PointerEvent): void => {
    if (e.pointerType === 'touch') return;
    const t = (e.target as HTMLElement).closest?.('.tag');
    if (t instanceof HTMLElement && document.activeElement !== t) t.focus({ preventScroll: true });
  };

  private onParallax = (e: PointerEvent): void => {
    if (this.screen !== 'title') return;
    this.titleEl.style.setProperty('--mx', String((e.clientX / window.innerWidth) * 2 - 1));
  };

  private onKeyDown = (e: KeyboardEvent): void => {
    if (!this.screen || this.busy) return;
    if (e.code === 'Escape') {
      if (e.repeat) return;
      if (this.modal) {
        e.preventDefault();
        this.audio.ui('back');
        this.closeModal(true);
      } else if (this.screen === 'pause' && performance.now() - this.shownAt > 300) {
        // 300 ms: menüyü açan Esc aynı olayda hemen kapatmasın
        e.preventDefault();
        this.audio.ui('back');
        this.handlers.onResume();
      }
      return;
    }
    // emeği geçenler: Boşluk/Enter sonraki karta geçer, son kartta Boşluk menüye döner (Enter düğmeye aittir)
    if (this.modal === 'credits' && (e.code === 'Space' || (e.code === 'Enter' && this.credits.step < this.credits.count))) {
      e.preventDefault();
      if (!e.repeat) this.advanceCredits();
      return;
    }
    if (e.code === 'ArrowDown' || e.code === 'ArrowUp') {
      const scope = this.activeScope();
      if (!scope) return;
      const items = [...scope.querySelectorAll<HTMLElement>('button, input')].filter((i) => i.offsetParent !== null);
      if (!items.length) return;
      e.preventDefault();
      const i = items.indexOf(document.activeElement as HTMLElement);
      const next = e.code === 'ArrowDown' ? i + 1 : i - 1;
      items[(next + items.length) % items.length].focus({ preventScroll: true });
    }
  };
}
