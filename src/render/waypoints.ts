// Köade ordrar: en tunn linje från varje markerad enhet genom målen i dess kö, med en prick per mål.
// Syns när enheterna har något i kö eller när kö-knappen hålls in.

import * as THREE from 'three';
import { settings } from '../settings';
import { heightAt } from '../sim/testMap';
import type { Order, Unit, World } from '../sim/world';

const LIFT = 0.12;
const MAX_SEGMENTS = 2000;

export class Waypoints {
  readonly root = new THREE.Group();
  private readonly lines: THREE.LineSegments;
  private readonly dots: THREE.Points;
  private readonly linePos = new Float32Array(MAX_SEGMENTS * 6);
  private readonly dotPos = new Float32Array(MAX_SEGMENTS * 3);

  constructor(private world: World) {
    const lg = new THREE.BufferGeometry();
    lg.setAttribute('position', new THREE.BufferAttribute(this.linePos, 3));
    this.lines = new THREE.LineSegments(lg, new THREE.LineBasicMaterial({ color: 0xfff6d8, transparent: true, opacity: 0.85, depthTest: false }));
    this.lines.renderOrder = 5;
    this.lines.frustumCulled = false;
    const dg = new THREE.BufferGeometry();
    dg.setAttribute('position', new THREE.BufferAttribute(this.dotPos, 3));
    this.dots = new THREE.Points(dg, new THREE.PointsMaterial({ color: 0xffd25a, size: 7, sizeAttenuation: false, depthTest: false }));
    this.dots.renderOrder = 6;
    this.dots.frustumCulled = false;
    this.root.add(this.lines, this.dots);
  }

  setWorld(world: World): void {
    this.world = world;
  }

  /** Målpunkten för en order (null = ingen plats att rita). */
  private target(o: Order): { x: number; z: number } | null {
    switch (o.type) {
      case 'move':
        return o;
      case 'build':
      case 'farm': {
        const b = this.world.buildingById(o.buildingId);
        return b ? { x: b.tx + b.size / 2, z: b.tz + b.size / 2 } : null;
      }
      case 'gather': {
        const n = this.world.nodes[o.nodeId];
        return n ? { x: n.tx + 0.5, z: n.tz + 0.5 } : null;
      }
      case 'attack':
      case 'hunt': {
        const t = this.world.memory[0].unit(o.targetId);
        return t ? { x: t.x, z: t.z } : null;
      }
      default:
        return null;
    }
  }

  sync(selection: ReadonlySet<number>, queueHeld: boolean): void {
    let seg = 0;
    let dot = 0;
    if (settings.waypointLines) {
      for (const id of selection) {
        const u: Unit | undefined = this.world.unitById(id);
        if (!u || (u.queue.length === 0 && !queueHeld)) continue;
        let from = { x: u.x, z: u.z };
        for (const o of [u.order, ...u.queue]) {
          const t = this.target(o);
          if (!t || seg >= MAX_SEGMENTS) continue;
          const y0 = heightAt(this.world.map, from.x, from.z) + LIFT;
          const y1 = heightAt(this.world.map, t.x, t.z) + LIFT;
          this.linePos.set([from.x, y0, from.z, t.x, y1, t.z], seg * 6);
          this.dotPos.set([t.x, y1, t.z], dot * 3);
          seg++;
          dot++;
          from = t;
        }
      }
    }
    const lg = this.lines.geometry;
    lg.setDrawRange(0, seg * 2);
    (lg.getAttribute('position') as THREE.BufferAttribute).needsUpdate = true;
    const dg = this.dots.geometry;
    dg.setDrawRange(0, dot);
    (dg.getAttribute('position') as THREE.BufferAttribute).needsUpdate = true;
    this.root.visible = seg > 0;
  }
}
