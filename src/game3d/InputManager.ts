export interface InputActions {
  onInteract: () => void;
  onToggleJournal: () => void;
  onToggleMap: () => void;
  onEscape: () => void;
  onTogglePerf: () => void;
}

export class InputManager {
  private keysDown = new Set<string>();
  private actions: InputActions;
  private isModalOpenFn: () => boolean;

  public yaw = 0;
  public pitch = 0.42;
  public distance = 8.5;
  public touchMove = { x: 0, y: 0, sprint: false, crouch: false, jump: false };
  private crouchToggled = false;
  private jumpQueued = false;

  private cameraPointerId: number | null = null;
  private lastMouseX = 0;
  private lastMouseY = 0;

  constructor(canvas: HTMLElement, isModalOpenFn: () => boolean, actions: InputActions) {
    this.isModalOpenFn = isModalOpenFn;
    this.actions = actions;

    window.addEventListener('keydown', this.handleKeyDown);
    window.addEventListener('keyup', this.handleKeyUp);
    window.addEventListener('blur', this.handleBlur);

    canvas.addEventListener('pointerdown', this.handlePointerDown);
    window.addEventListener('pointermove', this.handlePointerMove);
    window.addEventListener('pointerup', this.handlePointerUp);
    window.addEventListener('pointercancel', this.handlePointerUp);
    canvas.addEventListener('wheel', this.handleWheel, { passive: true });
  }

  private handleKeyDown = (e: KeyboardEvent): void => {
    const target = e.target as HTMLElement | null;
    const isTyping = target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA');
    if (isTyping) return;

    if (e.code === 'Tab') {
      e.preventDefault();
      if (!e.repeat) this.actions.onToggleJournal();
      return;
    }
    if (e.code === 'KeyM' && !e.repeat) {
      e.preventDefault();
      this.actions.onToggleMap();
      return;
    }
    if (e.code === 'Escape') {
      e.preventDefault();
      if (!e.repeat) this.actions.onEscape();
      return;
    }
    if (e.code === 'F3') {
      e.preventDefault();
      if (!e.repeat) this.actions.onTogglePerf();
      return;
    }

    if (this.isModalOpenFn()) {
      this.keysDown.clear();
      return;
    }

    if (e.code === 'KeyE' && !e.repeat) {
      this.actions.onInteract();
      return;
    }
    if (e.code === 'KeyC' && !e.repeat) {
      this.crouchToggled = !this.crouchToggled;
      return;
    }
    if (e.code === 'Space' && !e.repeat) {
      e.preventDefault();
      this.jumpQueued = true;
      return;
    }

    this.keysDown.add(e.code);
  };

  private handleKeyUp = (e: KeyboardEvent): void => {
    this.keysDown.delete(e.code);
  };

  private handleBlur = (): void => {
    this.keysDown.clear();
    this.cameraPointerId = null;
  };

  private handlePointerDown = (e: PointerEvent): void => {
    if (this.isModalOpenFn() || this.cameraPointerId !== null) return;
    this.cameraPointerId = e.pointerId;
    this.lastMouseX = e.clientX;
    this.lastMouseY = e.clientY;
  };

  private handlePointerMove = (e: PointerEvent): void => {
    if (e.pointerId !== this.cameraPointerId || this.isModalOpenFn()) return;
    const dx = e.clientX - this.lastMouseX;
    const dy = e.clientY - this.lastMouseY;
    this.lastMouseX = e.clientX;
    this.lastMouseY = e.clientY;

    this.yaw -= dx * 0.0055;
    this.pitch = Math.max(0.18, Math.min(1.05, this.pitch + dy * 0.0045));
  };

  private handlePointerUp = (e: PointerEvent): void => {
    if (e.pointerId === this.cameraPointerId) {
      this.cameraPointerId = null;
    }
  };

  private handleWheel = (e: WheelEvent): void => {
    if (this.isModalOpenFn()) return;
    this.distance = Math.max(4.5, Math.min(15, this.distance + e.deltaY * 0.005));
  };

  public getMovementVector(): { x: number; z: number; sprinting: boolean; crouching: boolean; jump: boolean } {
    if (this.isModalOpenFn()) {
      this.jumpQueued = false;
      return { x: 0, z: 0, sprinting: false, crouching: false, jump: false };
    }

    let x = this.touchMove.x;
    let z = this.touchMove.y;

    if (this.keysDown.has('KeyW') || this.keysDown.has('ArrowUp')) z -= 1;
    if (this.keysDown.has('KeyS') || this.keysDown.has('ArrowDown')) z += 1;
    if (this.keysDown.has('KeyA') || this.keysDown.has('ArrowLeft')) x -= 1;
    if (this.keysDown.has('KeyD') || this.keysDown.has('ArrowRight')) x += 1;

    const sprinting =
      this.keysDown.has('ShiftLeft') || this.keysDown.has('ShiftRight') || this.touchMove.sprint;
    const crouching = this.crouchToggled || this.touchMove.crouch;
    const jump = this.jumpQueued || this.touchMove.jump;
    this.jumpQueued = false;
    this.touchMove.jump = false;

    return { x, z, sprinting: sprinting && !crouching, crouching, jump };
  }

  public dispose(): void {
    window.removeEventListener('keydown', this.handleKeyDown);
    window.removeEventListener('keyup', this.handleKeyUp);
    window.removeEventListener('blur', this.handleBlur);
    window.removeEventListener('pointermove', this.handlePointerMove);
    window.removeEventListener('pointerup', this.handlePointerUp);
  }
}
