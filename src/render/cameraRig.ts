// Kamera med låst skala: ingen zoom, ingen rotation. Den punkt kameran tittar på
// är alltid exakt under korshåret i skärmens mitt.

import * as THREE from 'three';
import { settings } from '../settings';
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

  /** Placerar kameran så att `camViewWidth` rutor syns på bredden vid målpunkten. */
  private apply(): void {
    const vfov = THREE.MathUtils.degToRad(VERTICAL_FOV);
    const halfH = Math.tan(vfov / 2);
    const halfW = halfH * this.camera.aspect;
    const dist = settings.camViewWidth / 2 / halfW;
    const pitch = THREE.MathUtils.degToRad(settings.camPitch);
    this.camera.position.set(this.target.x, this.target.y + Math.sin(pitch) * dist, this.target.z + Math.cos(pitch) * dist);
    this.camera.lookAt(this.target);
  }

  /**
   * Var korshårets stråle träffar terrängen. Stegar längs strålen mot höjdkartan
   * (billigare än en raycast mot alla trianglar, och använder simuleringens höjddata).
   */
  crosshairGroundPoint(out = new THREE.Vector3()): THREE.Vector3 {
    const origin = this.camera.position;
    const dir = this.target.clone().sub(origin).normalize();
    const p = new THREE.Vector3();
    let prev = 0;
    const maxT = origin.distanceTo(this.target) * 1.5;
    for (let t = 0; t < maxT; t += 0.2) {
      p.copy(origin).addScaledVector(dir, t);
      const above = p.y - heightAt(this.map, p.x, p.z);
      if (above <= 0) {
        // Linjär förfining mellan förra steget och detta.
        const f = prev / (prev - above);
        return out.copy(origin).addScaledVector(dir, t - 0.2 + 0.2 * f);
      }
      prev = above;
    }
    return out.copy(this.target);
  }
}

function clamp(v: number, lo: number, hi: number): number {
  return Math.min(hi, Math.max(lo, v));
}
