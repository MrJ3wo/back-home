const MAX_MOUSE_STEP = 300;

/** Klavye + fare (pointer lock). Tek seferlik tuşlar (zıpla, al) kuyruğa alınır. */
export class InputManager {
  private ignoreUntil = 0;
  mouseDX = 0;
  mouseDY = 0;
  locked = false;
  private keys = new Set<string>();
  private jumpQueued = false;
  private interactQueued = false;

  constructor(
    private el: HTMLElement,
    private onLockChange: (locked: boolean) => void,
  ) {
    window.addEventListener('keydown', this.onKeyDown);
    window.addEventListener('keyup', this.onKeyUp);
    window.addEventListener('mousemove', this.onMouseMove);
    document.addEventListener('pointerlockchange', this.onLock);
  }

  isDown(code: string): boolean {
    return this.keys.has(code);
  }

  consumeJump(): boolean {
    const v = this.jumpQueued;
    this.jumpQueued = false;
    return v;
  }

  consumeInteract(): boolean {
    const v = this.interactQueued;
    this.interactQueued = false;
    return v;
  }

  requestLock(): void {
    const p = this.el.requestPointerLock() as unknown;
    if (p instanceof Promise) p.catch(() => {});
  }

  /** Duraklatma/devam sonrası takılı tuş ve birikmiş fare hareketini temizler. */
  reset(): void {
    this.keys.clear();
    this.mouseDX = this.mouseDY = 0;
    this.jumpQueued = this.interactQueued = false;
  }

  dispose(): void {
    window.removeEventListener('keydown', this.onKeyDown);
    window.removeEventListener('keyup', this.onKeyUp);
    window.removeEventListener('mousemove', this.onMouseMove);
    document.removeEventListener('pointerlockchange', this.onLock);
  }

  private onKeyDown = (e: KeyboardEvent): void => {
    if (e.code === 'Space') e.preventDefault();
    if (e.repeat) return;
    this.keys.add(e.code);
    if (e.code === 'Space') this.jumpQueued = true;
    if (e.code === 'KeyE') this.interactQueued = true;
  };

  private onKeyUp = (e: KeyboardEvent): void => {
    this.keys.delete(e.code);
  };

  private onMouseMove = (e: MouseEvent): void => {
    if (!this.locked) return;
    // Kilit alınırken/bırakılırken tarayıcı bazen tek olayda devasa bir delta yollar; kamerayı fırlatmasın.
    if (performance.now() < this.ignoreUntil) return;
    if (Math.abs(e.movementX) > MAX_MOUSE_STEP || Math.abs(e.movementY) > MAX_MOUSE_STEP) return;
    this.mouseDX += e.movementX;
    this.mouseDY += e.movementY;
  };

  private onLock = (): void => {
    this.locked = document.pointerLockElement === this.el;
    this.mouseDX = this.mouseDY = 0;
    this.ignoreUntil = performance.now() + 80;
    this.onLockChange(this.locked);
  };
}
