import * as THREE from 'three';
import { MONO, SANS } from './textures';

export type Mode = 'idle' | 'distance' | 'area' | 'volume' | 'angle';
export const MODES: Mode[] = ['distance', 'area', 'volume', 'angle'];

/** The OLED strip on the top flat. Drawn only when the content changes. */
export class Display {
  readonly canvas = document.createElement('canvas');
  readonly texture: THREE.CanvasTexture;
  private g: CanvasRenderingContext2D;
  private key = '';
  unit: 'mm' | 'in' = 'mm';

  constructor() {
    this.canvas.width = 1400; this.canvas.height = 250;
    this.g = this.canvas.getContext('2d')!;
    this.texture = new THREE.CanvasTexture(this.canvas);
    this.texture.colorSpace = THREE.SRGBColorSpace;
    this.texture.anisotropy = 8;
    this.draw('idle', 0, 0);
  }

  /** value in mm (distance), m² (area), m³ (volume), degrees (angle). */
  draw(mode: Mode, value: number, laser: number, sub = '') {
    const shown = mode === 'distance' ? (this.unit === 'mm' ? value.toFixed(1) : (value / 25.4).toFixed(2)) : mode === 'idle' ? '' : value.toFixed(mode === 'angle' ? 1 : 2);
    const key = `${mode}|${shown}|${laser > 0.5}|${sub}|${this.unit}`;
    if (key === this.key) return;
    this.key = key;
    const g = this.g, W = this.canvas.width, H = this.canvas.height;
    g.fillStyle = '#000'; g.fillRect(0, 0, W, H);
    const white = '#f1f2ee', dim = '#6d706c', green = '#39ff7d';
    if (mode === 'idle') {
      g.fillStyle = white; g.font = `600 64px ${SANS}`; (g as any).letterSpacing = '22px';
      g.textBaseline = 'middle'; g.textAlign = 'center'; g.fillText('VECTOR', W / 2, H / 2 - 6);
      g.fillStyle = dim; g.font = `400 26px ${MONO}`; (g as any).letterSpacing = '2px';
      g.fillText('READY  ·  PRESS TO MEASURE', W / 2, H / 2 + 62);
      this.texture.needsUpdate = true;
      return;
    }
    (g as any).letterSpacing = '0px';
    // left column: mode glyph and label
    g.textBaseline = 'alphabetic'; g.textAlign = 'left';
    g.fillStyle = laser > 0.5 ? green : dim;
    g.beginPath(); g.arc(70, 72, 12, 0, 7); g.fill();
    g.fillStyle = dim; g.font = `400 26px ${MONO}`;
    g.fillText(laser > 0.5 ? 'LASER' : 'HOLD', 96, 82);
    const label = { distance: 'DISTANCE', area: 'AREA', volume: 'VOLUME', angle: 'ANGLE' }[mode];
    g.fillStyle = white; g.font = `500 30px ${MONO}`; g.fillText(label, 58, 150);
    g.fillStyle = dim; g.font = `400 24px ${MONO}`; g.fillText(sub || (mode === 'distance' ? 'REF  REAR DATUM' : mode === 'angle' ? 'TILT  ±0.1°' : 'FROM 2 READINGS'), 58, 196);
    // big reading, tabular
    g.textAlign = 'right';
    const unit = mode === 'distance' ? this.unit : mode === 'area' ? 'm²' : mode === 'volume' ? 'm³' : '°';
    g.fillStyle = white; g.font = `400 150px ${MONO}`;
    g.fillText(shown, W - 150, 186);
    g.fillStyle = green; g.font = `400 46px ${MONO}`;
    g.textAlign = 'left'; g.fillText(unit, W - 136, 186);
    // battery
    g.strokeStyle = dim; g.lineWidth = 3; g.strokeRect(W - 120, 50, 62, 26); g.fillStyle = dim; g.fillRect(W - 56, 57, 5, 12);
    g.fillRect(W - 115, 55, 40, 16);
    this.texture.needsUpdate = true;
  }
}
