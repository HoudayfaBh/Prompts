import * as THREE from 'three';
import { CONFIG } from '../config';

/**
 * Collects pointer, wheel, touch and keyboard input. The cursor is exposed in
 * NDC (target) and smoothed by the Experience; wheel/drag produce impulses.
 */
export class Input {
  readonly mouse = new THREE.Vector2(0, -0.25);
  active = false;
  private touchY: number | null = null;
  private touchActiveUntil = 0;

  constructor(private readonly onImpulse: (amount: number) => void) {
    window.addEventListener('pointermove', this.onPointer, { passive: true });
    window.addEventListener('pointerdown', this.onPointer, { passive: true });
    document.documentElement.addEventListener('pointerleave', () => (this.active = false));
    window.addEventListener('blur', () => (this.active = false));
    window.addEventListener('wheel', this.onWheel, { passive: false });
    window.addEventListener('touchstart', this.onTouchStart, { passive: true });
    window.addEventListener('touchmove', this.onTouchMove, { passive: false });
    window.addEventListener('touchend', this.onTouchEnd, { passive: true });
    window.addEventListener('touchcancel', this.onTouchEnd, { passive: true });
    window.addEventListener('keydown', this.onKey);
  }

  private onPointer = (e: PointerEvent) => {
    this.mouse.set((e.clientX / innerWidth) * 2 - 1, -(e.clientY / innerHeight) * 2 + 1);
    this.active = true;
    if (e.pointerType === 'touch') this.touchActiveUntil = performance.now() + 1e9;
  };

  private onWheel = (e: WheelEvent) => {
    e.preventDefault();
    const unit = e.deltaMode === 1 ? 32 : e.deltaMode === 2 ? innerHeight : 1;
    const dy = Math.max(-240, Math.min(240, e.deltaY * unit));
    this.onImpulse(dy * CONFIG.camera.wheelStrength);
  };

  private onTouchStart = (e: TouchEvent) => {
    this.touchY = e.touches[0]?.clientY ?? null;
  };

  private onTouchMove = (e: TouchEvent) => {
    const y = e.touches[0]?.clientY;
    if (y === undefined || this.touchY === null) return;
    if (e.cancelable) e.preventDefault();
    // swipe up = travel forward, like scrolling down a page
    this.onImpulse((this.touchY - y) * CONFIG.camera.wheelStrength * 2.2);
    this.touchY = y;
  };

  private onTouchEnd = () => {
    this.touchY = null;
    // let the displaced crystals settle back once the finger lifts
    this.touchActiveUntil = performance.now() + 600;
  };

  private onKey = (e: KeyboardEvent) => {
    const t = e.target as HTMLElement | null;
    if (t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA')) return;
    if (e.key === 'ArrowDown' || e.key === 'PageDown') this.onImpulse(6);
    else if (e.key === 'ArrowUp' || e.key === 'PageUp') this.onImpulse(-6);
  };

  /** Whether the cursor field should currently be applied. */
  isActive(now: number) {
    if (this.touchActiveUntil && now > this.touchActiveUntil) {
      this.touchActiveUntil = 0;
      this.active = false;
    }
    return this.active;
  }
}
