/**
 * Uçuş uyarı katmanı: kenarlarda kırmızı nabız, ortada koli bandı şeridi ("UYARI") ve tehlikenin geldiği yönü
 * gösteren ok. Dev kaya ve meteor yağmuru olaylarında kısa süre görünür.
 */
const CSS = `
.fw{position:fixed;inset:0;z-index:26;pointer-events:none;opacity:0;transition:opacity .25s}
.fw.on{opacity:1}
.fw-vig{position:absolute;inset:0;box-shadow:inset 0 0 18vmin 4vmin rgba(216,64,58,.75);opacity:.3}
.fw-side{position:absolute;top:0;bottom:0;width:22vw;opacity:0}
.fw-side.l{left:0;background:linear-gradient(90deg,rgba(216,64,58,.65),transparent)}
.fw-side.r{right:0;background:linear-gradient(270deg,rgba(216,64,58,.65),transparent)}
.fw.side-l .fw-side.l,.fw.side-r .fw-side.r{opacity:.3}
.fw.flash .fw-vig,.fw.flash.side-l .fw-side.l,.fw.flash.side-r .fw-side.r{animation:fwflash .5s ease-out}
.fw-tape{position:absolute;left:50%;top:max(26vh,190px);transform:translateX(-50%) rotate(-1.4deg);min-width:min(520px,86vw);padding:10px 30px 8px;text-align:center;color:#8f1f1a;background:#f0e2c8;border:3px solid #6b4a2f;border-radius:6px;box-shadow:0 6px 0 rgba(8,8,26,.55);font-family:'Baloo 2','Patrick Hand',sans-serif}
.fw-tape::before,.fw-tape::after{content:'';position:absolute;left:-3px;right:-3px;height:12px;background:repeating-linear-gradient(-45deg,#d8403a 0 14px,#f0e2c8 14px 28px)}
.fw-tape::before{top:-15px;border-radius:4px 4px 0 0}
.fw-tape::after{bottom:-15px;border-radius:0 0 4px 4px}
.fw-t{font-weight:700;font-size:clamp(28px,5.2vh,46px);line-height:1;letter-spacing:.04em}
.fw-s{margin-top:6px;font-family:'Patrick Hand',sans-serif;font-size:clamp(18px,2.8vh,26px);color:#3a2615}
.fw.on .fw-tape{animation:fwin .35s cubic-bezier(.2,1.4,.4,1)}
@keyframes fwflash{from{opacity:1}to{opacity:.3}}
@keyframes fwin{from{transform:translateX(-50%) rotate(-1.4deg) scale(.6);opacity:0}to{transform:translateX(-50%) rotate(-1.4deg) scale(1);opacity:1}}
@media (prefers-reduced-motion:reduce){.fw.flash .fw-vig,.fw.flash.side-l .fw-side.l,.fw.flash.side-r .fw-side.r,.fw.on .fw-tape{animation:none}}
`;

export class Warning {
  private root = document.createElement('div');
  private title = document.createElement('div');
  private sub = document.createElement('div');
  private style = document.createElement('style');

  constructor() {
    this.style.textContent = CSS;
    this.root.className = 'fw';
    this.root.setAttribute('role', 'alert');
    const vig = document.createElement('div');
    vig.className = 'fw-vig';
    const l = document.createElement('div');
    l.className = 'fw-side l';
    const r = document.createElement('div');
    r.className = 'fw-side r';
    const tape = document.createElement('div');
    tape.className = 'fw-tape';
    this.title.className = 'fw-t';
    this.sub.className = 'fw-s';
    tape.append(this.title, this.sub);
    this.root.append(vig, l, r, tape);
    document.head.appendChild(this.style);
    document.body.appendChild(this.root);
  }

  /** side: -1 sol, 1 sağ, 0 yönsüz. */
  show(title: string, sub: string, side: number): void {
    this.title.textContent = title;
    this.sub.textContent = sub;
    this.root.classList.toggle('side-l', side < 0);
    this.root.classList.toggle('side-r', side > 0);
    this.root.classList.remove('on');
    void this.root.offsetWidth; // animasyonu yeniden başlat
    this.root.classList.add('on');
    this.pulse();
  }

  /** Tek bir kırmızı parlama; oyun saatiyle çağrılır (ses bipiyle aynı anda). */
  pulse(): void {
    this.root.classList.remove('flash');
    void this.root.offsetWidth;
    this.root.classList.add('flash');
  }

  hide(): void {
    this.root.classList.remove('on', 'flash');
  }

  dispose(): void {
    this.root.remove();
    this.style.remove();
  }
}
