import './cinematic.css';

/**
 * Kapanış kartları: logo + giriş satırı → yapım ekibi → küçük logo + düğme.
 * Hem final sinematiği hem ana menüdeki "Emeği geçenler" aynı kartları kullanır.
 */
export interface CreditCardsOptions {
  /** İlk karttaki logonun altındaki satır. */
  intro: string;
  /** Son kartın altındaki kısa satır. */
  farewell: string;
  /** Son karttaki düğmenin yazısı. */
  buttonLabel: string;
  onButton: () => void;
}

export class CreditCards {
  readonly el = document.createElement('div');
  readonly button = document.createElement('button');
  private steps: HTMLDivElement[] = [];
  private current = 0;

  constructor(o: CreditCardsOptions) {
    this.el.className = 'outro';
    const logo = (cls: string): string =>
      `<div class="${cls}"><img src="${import.meta.env.BASE_URL}backhome-logo.webp" alt="Back Home" draggable="false"></div>`;
    const first = this.add(`${logo('o-logo')}<p class="o-thanks"></p>`);
    first.querySelector('.o-thanks')!.textContent = o.intro;
    this.add(
      '<div class="o-names">' +
        '<div class="o-credit"><p class="o-credit-role">Geliştirme</p><p class="o-name">Cemal Ertuğrul Atabey</p></div>' +
        '<div class="o-credit"><p class="o-credit-role">Fikir ve tasarım</p><p class="o-name">Gürkan Parlak</p></div>' +
        '</div>' +
        '<p class="o-ai">Gemini, ChatGPT ve Claude desteğiyle geliştirildi</p>',
    );
    const last = this.add(`${logo('o-logo small')}<p class="o-thanks small"></p>`);
    last.querySelector('.o-thanks')!.textContent = o.farewell;
    this.button.type = 'button';
    this.button.className = 'o-btn';
    this.button.textContent = o.buttonLabel;
    this.button.tabIndex = -1; // son karta gelene kadar odaklanamasın
    this.button.addEventListener('click', () => o.onButton());
    last.appendChild(this.button);
  }

  get count(): number {
    return this.steps.length;
  }

  get step(): number {
    return this.current;
  }

  /** 0: hepsi gizli; 1..count: o kart görünür. Son kartta düğme odaklanır. */
  show(step: number): void {
    if (step === this.current) return;
    this.current = step;
    this.el.classList.toggle('on', step > 0);
    this.steps.forEach((s, i) => s.classList.toggle('on', i === step - 1));
    const isLast = step === this.steps.length;
    this.button.tabIndex = isLast ? 0 : -1;
    if (isLast) window.setTimeout(() => this.current === step && this.button.focus({ preventScroll: true }), 600);
  }

  private add(html: string): HTMLDivElement {
    const s = document.createElement('div');
    s.className = 'o-step';
    s.innerHTML = html;
    this.el.appendChild(s);
    this.steps.push(s);
    return s;
  }
}
