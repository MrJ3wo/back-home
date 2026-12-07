import './guide.css';

const SVG = 'http://www.w3.org/2000/svg';

/** Turuncu elmas: gemi parçası. Oyundaki sekiz yüzlü şeklin düz kesiti. */
function partIcon(): SVGSVGElement {
  const s = document.createElementNS(SVG, 'svg');
  s.setAttribute('viewBox', '0 0 48 48');
  s.setAttribute('aria-hidden', 'true');
  s.innerHTML =
    '<polygon points="24,3 42,24 24,45 6,24" fill="#f2762e" stroke="#6b4a2f" stroke-width="3" stroke-linejoin="round"/>' +
    '<polygon points="24,3 42,24 24,24" fill="#ff9a58"/>' +
    '<polygon points="24,45 6,24 24,24" fill="#c85a1a"/>' +
    '<path d="M24 3 L24 45 M6 24 L42 24" stroke="#6b4a2f" stroke-width="1.6" fill="none" opacity=".55"/>' +
    '<path d="M24 3 L42 24 L24 45 L6 24Z" fill="none" stroke="#6b4a2f" stroke-width="3" stroke-linejoin="round"/>';
  return s;
}

/** Küçük turuncu küre: kaynak. */
function resourceIcon(): SVGSVGElement {
  const s = document.createElementNS(SVG, 'svg');
  s.setAttribute('viewBox', '0 0 48 48');
  s.setAttribute('aria-hidden', 'true');
  s.innerHTML =
    '<circle cx="24" cy="24" r="11" fill="#f2762e" stroke="#6b4a2f" stroke-width="3"/>' +
    '<path d="M17 21 Q20 15 27 16" stroke="#ffb27a" stroke-width="3" fill="none" stroke-linecap="round"/>';
  return s;
}

/** Turkuaz halka. */
function ringIcon(): SVGSVGElement {
  const s = document.createElementNS(SVG, 'svg');
  s.setAttribute('viewBox', '0 0 48 48');
  s.setAttribute('aria-hidden', 'true');
  s.innerHTML =
    '<circle cx="24" cy="24" r="15" fill="none" stroke="#6b4a2f" stroke-width="9"/>' +
    '<circle cx="24" cy="24" r="15" fill="none" stroke="#6ff0dc" stroke-width="4.5"/>';
  return s;
}

/** Küçük yakıt kristali. */
function crystalIcon(): SVGSVGElement {
  const s = document.createElementNS(SVG, 'svg');
  s.setAttribute('viewBox', '0 0 48 48');
  s.setAttribute('aria-hidden', 'true');
  s.innerHTML =
    '<polygon points="24,8 36,24 24,40 12,24" fill="#ffa24a" stroke="#6b4a2f" stroke-width="3" stroke-linejoin="round"/>' +
    '<polygon points="24,8 36,24 24,24" fill="#ffd08a"/>';
  return s;
}

function step(icon: Node | string, title: string, text: string): HTMLDivElement {
  const row = document.createElement('div');
  row.className = 'g-step';
  const ic = document.createElement('div');
  ic.className = 'g-icon';
  if (typeof icon === 'string') {
    const k = document.createElement('kbd');
    k.textContent = icon;
    ic.appendChild(k);
  } else ic.appendChild(icon);
  const body = document.createElement('div');
  const h = document.createElement('p');
  h.className = 'g-title';
  h.textContent = title;
  const p = document.createElement('p');
  p.className = 'g-text';
  p.textContent = text;
  body.append(h, p);
  row.append(ic, body);
  return row;
}

/** Rehber içeriği: oyun içi kartta ve duraklatma menüsündeki "Nasıl oynanır" levhasında ortak. */
export function buildGuideBody(): HTMLDivElement {
  const wrap = document.createElement('div');
  wrap.className = 'g-body';
  wrap.append(
    step(partIcon(), 'Gemi parçası', 'Parlayan turuncu elmas. Gemini onarmak için üç tane lazım: biri enkazda, diğer ikisi çevrede bir yerlerde.'),
    step(resourceIcon(), 'Kaynak', 'Yerde duran küçük turuncu küreler. Bir parçayı gemiye takmak için üç kaynak harcarsın.'),
    step('E', 'Yaklaş ve E’ye bas', 'Parçaları ve kaynakları topla, sonra gemine dön ve parçaları yerleştir.'),
  );
  return wrap;
}

/** Uçuş bölümü rehberi (Nasıl oynanır, ikinci sayfa). */
export function buildFlightGuideBody(): HTMLDivElement {
  const wrap = document.createElement('div');
  wrap.className = 'g-body wide';
  wrap.append(
    step('WASD', 'Yönlendir', 'WASD ya da yön tuşlarıyla gemiyi yönlendir. Asteroitlerden, dev kayalardan ve meteorlardan kaç.'),
    step('Boşluk', 'İtme', 'Yakıt harcar ve motoru ısıtır. Aşırı ısınırsa motor soğuyana kadar kullanamazsın.'),
    step('Shift', 'Atılma', 'Yana atılırken kısa süre dokunulmaz olursun. İki şarjın var, her biri yaklaşık 3 saniyede dolar.'),
    step(crystalIcon(), 'Kristal', 'Yakıt verir. Art arda toplarsan zincir olur; sekizincide kısa bir turbo kazanırsın.'),
    step(ringIcon(), 'Halka', 'Ortasından geç: yakıt ve turbo verir. Seriyi bozmadan geçtikçe daha çok kazanırsın.'),
  );
  return wrap;
}

/** Oyun başında bir kez gösterilen, oyunu durdurmayan görev kartı. */
export class Guide {
  private el = document.createElement('aside');
  private timer = 0;
  private shown = false;
  private shownAt = 0;
  private suspended = false;
  private resumedAt = 0;
  private left = 40000; // kapanmasına kalan süre (ms); duraklatılınca işlemez
  private since = 0;

  constructor() {
    this.el.className = 'guide';
    this.el.setAttribute('role', 'note');
    const title = document.createElement('p');
    title.className = 'g-head';
    title.textContent = 'Eve dönmek için';
    const lead = document.createElement('p');
    lead.className = 'g-lead';
    lead.textContent = 'Gemin hasarlı. Onarmak için çevreden şunları toplaman gerek.';
    const foot = document.createElement('p');
    foot.className = 'g-foot';
    foot.innerHTML = '<kbd>Enter</kbd> kapat';
    this.el.append(title, lead, buildGuideBody(), foot);
    document.body.appendChild(this.el);
    window.addEventListener('keydown', (e) => {
      // İlk 1,5 sn Enter yok sayılır: sinematiği Enter ile atlayan oyuncu kartı yanlışlıkla kapatmasın.
      // Duraklatma menüsünde ya da menüden devam ederken basılan Enter kartı kapatmaz.
      const now = performance.now();
      if (this.shown && !this.suspended && e.code === 'Enter' && !e.repeat && now - this.shownAt > 1500 && now - this.resumedAt > 500) this.hide();
    });
  }

  show(): void {
    if (this.shown) return;
    this.shown = true;
    this.shownAt = performance.now();
    this.el.classList.add('on');
    window.clearTimeout(this.timer);
    this.left = 40000;
    this.arm();
  }

  private arm(): void {
    window.clearTimeout(this.timer);
    this.since = performance.now();
    this.timer = window.setTimeout(() => this.hide(), this.left);
  }

  hide(): void {
    if (!this.shown) return;
    this.shown = false;
    window.clearTimeout(this.timer);
    this.el.classList.remove('on');
  }

  /** Duraklatınca gizli, devam edince (hâlâ gösterilecekse) geri gelir. */
  setSuspended(on: boolean): void {
    if (on === this.suspended) return;
    this.suspended = on;
    this.el.classList.toggle('suspended', on);
    if (!this.shown) return;
    if (on) {
      // süre duraklatma boyunca işlemesin
      window.clearTimeout(this.timer);
      this.left = Math.max(5000, this.left - (performance.now() - this.since));
    } else {
      this.resumedAt = performance.now();
      this.arm();
    }
  }
}
