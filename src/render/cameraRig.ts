// Kamera utan rotation. Zoomen ställs in i kontrollpanelen och är fast under spelet. Den punkt kameran tittar på
// är alltid exakt under korshåret i skärmens mitt.

import * as THREE from 'three';
import { settings, camViewWidth } from '../settings';
import type { GameMap } from '../sim/testMap';
import { heightAt } from '../sim/testMap';

export interface MoveInput {
  /** Riktning på skärmen, normaliserad. x åt höger, y nedåt (som skärmkoordinater). */
  dirX: number;
  dirY: number;
  /** 0..1, efter dödzon. */
  magnitude: number;
}

const VERTICAL_FOV = 35;

export class CameraRig {
  readonly camera = new THREE.PerspectiveCamera(VERTICAL_FOV, 1, 0.5, 400);
  /** Punkten under korshåret (på y = 0-planet). */
  readonly target = new THREE.Vector3();
  private velocity = new THREE.Vector2();
  private map: GameMap;
  private readonly raycaster = new THREE.Raycaster();
  private readonly tmp = new THREE.Vector3();

  constructor(map: GameMap) {
    this.map = map;
  }

  setMap(map: GameMap): void {
    this.map = map;
  }

  lookAt(x: number, z: number): void {
    this.target.set(x, 0, z);
    this.velocity.set(0, 0);
    this.apply();
  }

  resize(width: number, height: number): void {
    this.camera.aspect = width / height;
    this.camera.updateProjectionMatrix();
    this.apply();
  }

  update(dt: number, input: MoveInput): void {
    let speed = 0;
    if (input.magnitude > 0) {
      speed =
        settings.camMode === 'constant'
          ? settings.camMaxSpeed
          : settings.camMaxSpeed * Math.pow(input.magnitude, settings.camCurve);
    }
    // Skärm upp = världens -z, skärm höger = världens +x (kameran roterar aldrig).
    const wantX = input.dirX * speed;
    const wantZ = input.dirY * speed;
    const tau = settings.camSmoothing;
    const k = tau <= 0 ? 1 : 1 - Math.exp(-dt / tau);
    this.velocity.x += (wantX - this.velocity.x) * k;
    this.velocity.y += (wantZ - this.velocity.y) * k;

    const s = this.map.size;
    this.target.x = clamp(this.target.x + this.velocity.x * dt, 0, s);
    this.target.z = clamp(this.target.z + this.velocity.y * dt, 0, s);
    this.apply();
  }

  /** Flyttar kameran direkt (två-fingers-panorering). */
  panBy(dx: number, dz: number): void {
    const s = this.map.size;
    this.target.x = clamp(this.target.x + dx, 0, s);
    this.target.z = clamp(this.target.z + dz, 0, s);
    this.apply();
  }

  /** Följ-läget: glider mjukt mot en punkt (k = andel av avståndet den här bildrutan). */
  followTo(x: number, z: number, k: number): void {
    this.velocity.set(0, 0);
    this.panBy((x - this.target.x) * k, (z - this.target.z) * k);
  }

  /** Startar glidning med en viss hastighet (rutor/s). */
  setGlide(vx: number, vz: number): void {
    this.velocity.set(vx, vz);
  }

  stopGlide(): void {
    this.velocity.set(0, 0);
  }

  speed(): number {
    return this.velocity.length();
  }

  /** Glidning med friktion (direkt-läget, när inga fingrar rör kartan). */
  glide(dt: number, friction: number): void {
    if (this.velocity.lengthSq() < 0.01) {
      this.velocity.set(0, 0);
      return;
    }
    this.panBy(this.velocity.x * dt, this.velocity.y * dt);
    this.velocity.multiplyScalar(Math.exp(-friction * dt));
  }

  /** Placerar kameran så att `camViewWidth()` rutor syns på bredden vid målpunkten. */
  private apply(): void {
    const vfov = THREE.MathUtils.degToRad(VERTICAL_FOV);
    const halfH = Math.tan(vfov / 2);
    const halfW = halfH * this.camera.aspect;
    const dist = camViewWidth() / 2 / halfW;
    const pitch = THREE.MathUtils.degToRad(settings.camPitch);
    this.camera.position.set(this.target.x, this.target.y + Math.sin(pitch) * dist, this.target.z + Math.cos(pitch) * dist);
    this.camera.lookAt(this.target);
  }

  /** Var korshårets stråle träffar terrängen. */
  crosshairGroundPoint(out = new THREE.Vector3()): THREE.Vector3 {
    const dir = this.target.clone().sub(this.camera.position).normalize();
    return this.marchToGround(this.camera.position, dir, out) ?? out.copy(this.target);
  }

  /** Var en skärmpunkt (pixlar) träffar terrängen, eller null. */
  screenToGround(sx: number, sy: number, out = new THREE.Vector3()): THREE.Vector3 | null {
    const ndc = new THREE.Vector2((sx / window.innerWidth) * 2 - 1, -(sy / window.innerHeight) * 2 + 1);
    this.raycaster.setFromCamera(ndc, this.camera);
    return this.marchToGround(this.raycaster.ray.origin, this.raycaster.ray.direction, out);
  }

  /** Skärmposition (pixlar) för en punkt i världen. Bakom kameran = långt utanför skärmen (projektionen speglas annars in i bilden). */
  worldToScreen(x: number, y: number, z: number): { x: number; y: number } {
    if (!this.inFront(x, y, z)) return { x: -1e6, y: -1e6 };
    const p = this.tmp.set(x, y, z).project(this.camera);
    return { x: ((p.x + 1) / 2) * window.innerWidth, y: ((1 - p.y) / 2) * window.innerHeight };
  }

  /** Ligger punkten framför kameran? */
  inFront(x: number, y: number, z: number): boolean {
    return this.tmp.set(x, y, z).applyMatrix4(this.camera.matrixWorldInverse).z < -this.camera.near;
  }

  /**
   * Stegar längs en stråle mot höjdkartan (billigare än raycast mot alla trianglar,
   * och använder simuleringens höjddata).
   */
  private marchToGround(origin: THREE.Vector3, dir: THREE.Vector3, out: THREE.Vector3): THREE.Vector3 | null {
    const p = new THREE.Vector3();
    const step = 0.2;
    let prev = Infinity;
    const maxT = 300;
    for (let t = 0; t < maxT; t += step) {
      p.copy(origin).addScaledVector(dir, t);
      const above = p.y - heightAt(this.map, p.x, p.z);
      if (above <= 0) {
        const f = prev === Infinity ? 1 : prev / (prev - above);
        return out.copy(origin).addScaledVector(dir, t - step + step * f);
      }
      prev = above;
    }
    return null;
  }
}

function clamp(v: number, lo: number, hi: number): number {
  return Math.min(hi, Math.max(lo, v));
}
