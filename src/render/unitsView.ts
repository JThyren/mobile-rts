// Ritar enheter, byggnader, spökbyggnad, markeringsringar, hälsostaplar och order-markeringar.
// Läser simuleringens tillstånd varje bildruta och interpolerar mellan tickar.

import * as THREE from 'three';
import { UNIT_TYPES, BUILDING_TYPES, type BuildingKind, type UnitKind } from '../sim/defs';
import { heightAt } from '../sim/testMap';
import type { Building, World } from '../sim/world';
import type { Ghost, Ping } from '../game/controller';
import { PALETTE, TEAM_COLORS } from './palette';

const lambert = (color: number) => new THREE.MeshLambertMaterial({ color, flatShading: true });

// --- Delade geometrier och material ---
const GEO = {
  vBody: new THREE.CylinderGeometry(0.13, 0.17, 0.4, 6).translate(0, 0.2, 0),
  vHead: new THREE.IcosahedronGeometry(0.11, 0).translate(0, 0.5, 0),
  vHat: new THREE.ConeGeometry(0.15, 0.14, 6).translate(0, 0.62, 0),
  vTool: new THREE.BoxGeometry(0.04, 0.04, 0.32).translate(0.16, 0.28, 0.08),
  sBody: new THREE.CylinderGeometry(0.17, 0.21, 0.48, 6).translate(0, 0.24, 0),
  sHead: new THREE.IcosahedronGeometry(0.12, 0).translate(0, 0.6, 0),
  sHelm: new THREE.SphereGeometry(0.135, 6, 3, 0, Math.PI * 2, 0, Math.PI / 2).translate(0, 0.62, 0),
  sSpear: new THREE.CylinderGeometry(0.02, 0.02, 0.95, 4).translate(0.22, 0.45, 0.05),
  sTip: new THREE.ConeGeometry(0.05, 0.14, 4).translate(0.22, 0.98, 0.05),
  sShield: new THREE.BoxGeometry(0.05, 0.3, 0.24).translate(-0.2, 0.3, 0.05),
  dPost: new THREE.CylinderGeometry(0.05, 0.05, 0.75, 5).translate(0, 0.37, 0),
  dBody: new THREE.CylinderGeometry(0.17, 0.2, 0.36, 6).translate(0, 0.45, 0),
  dHead: new THREE.IcosahedronGeometry(0.12, 0).translate(0, 0.74, 0),
  dArm: new THREE.BoxGeometry(0.6, 0.06, 0.06).translate(0, 0.52, 0),
  dBand: new THREE.CylinderGeometry(0.205, 0.205, 0.07, 6).translate(0, 0.42, 0),
  ring: new THREE.RingGeometry(0.34, 0.44, 24).rotateX(-Math.PI / 2),
  ping: new THREE.RingGeometry(0.3, 0.42, 28).rotateX(-Math.PI / 2),
  bar: new THREE.PlaneGeometry(0.6, 0.07),
};

const MAT = {
  skin: lambert(0xf0c9a0),
  tunic: lambert(0xc9a06a),
  tool: lambert(PALETTE.woodDark),
  metal: lambert(0x9da3a8),
  straw: lambert(0xd9c27a),
  post: lambert(PALETTE.woodDark),
  team: TEAM_COLORS.map((c) => lambert(c)),
  ring: new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.9, depthWrite: false }),
  hoverRing: new THREE.MeshBasicMaterial({ color: 0xfff2a8, transparent: true, opacity: 0.7, depthWrite: false }),
  barBg: new THREE.MeshBasicMaterial({ color: 0x2b2620, depthTest: false }),
  barFill: new THREE.MeshBasicMaterial({ color: 0x7bd36b, depthTest: false }),
  barLow: new THREE.MeshBasicMaterial({ color: 0xe0604a, depthTest: false }),
  barBuild: new THREE.MeshBasicMaterial({ color: 0xffe08a, depthTest: false }),
  ghostOk: new THREE.MeshBasicMaterial({ color: 0x7dff9a, transparent: true, opacity: 0.45, depthWrite: false }),
  ghostBad: new THREE.MeshBasicMaterial({ color: 0xff6a5a, transparent: true, opacity: 0.45, depthWrite: false }),
  scaffold: lambert(0xe3c99a),
};

interface UnitObj {
  root: THREE.Group;
  body: THREE.Group;
  ring: THREE.Mesh;
  bar: HealthBar;
}

interface BuildingObj {
  root: THREE.Group;
  body: THREE.Group;
  roofs: THREE.Object3D[];
  bar: HealthBar;
}

class HealthBar {
  readonly group = new THREE.Group();
  private fill: THREE.Mesh;
  constructor() {
    const bg = new THREE.Mesh(GEO.bar, MAT.barBg);
    bg.scale.set(1.08, 1.6, 1);
    this.fill = new THREE.Mesh(GEO.bar, MAT.barFill);
    bg.renderOrder = 10;
    this.fill.renderOrder = 11;
    this.group.add(bg, this.fill);
  }
  set(frac: number, mat: THREE.Material): void {
    const f = Math.max(0, Math.min(1, frac));
    this.fill.scale.x = Math.max(0.001, f);
    this.fill.position.x = -0.3 * (1 - f);
    this.fill.material = mat;
  }
}

export class UnitsView {
  readonly root = new THREE.Group();
  private units = new Map<number, UnitObj>();
  private buildings = new Map<number, BuildingObj>();
  private ghostObj: THREE.Group | null = null;
  private ghostKind: BuildingKind | null = null;
  private pingMeshes: THREE.Mesh[] = [];

  constructor(private world: World) {}

  setWorld(world: World): void {
    this.world = world;
    for (const o of this.units.values()) this.root.remove(o.root);
    for (const o of this.buildings.values()) this.root.remove(o.root);
    this.units.clear();
    this.buildings.clear();
    this.setGhost(null);
  }

  sync(alpha: number, selection: Set<number>, hover: Set<number>, camera: THREE.Camera, ghost: Ghost | null, pings: Ping[]): void {
    const map = this.world.map;
    const time = this.world.time;

    // --- Enheter ---
    const alive = new Set<number>();
    for (const u of this.world.units) {
      alive.add(u.id);
      let o = this.units.get(u.id);
      if (!o) {
        o = createUnit(u.kind, u.owner);
        this.units.set(u.id, o);
        this.root.add(o.root);
      }
      // I ett skydd: syns inte.
      o.root.visible = u.garrisonedIn === null;
      if (!o.root.visible) continue;
      const x = u.px + (u.x - u.px) * alpha;
      const z = u.pz + (u.z - u.pz) * alpha;
      const y = heightAt(map, x, z);
      o.root.position.set(x, y, z);
      o.body.rotation.y = u.facing;

      // Små animationer: utfall vid slag, studs vid träff, gung vid bygge.
      const sinceAttack = time - u.lastAttackAt;
      const lunge = sinceAttack < 0.25 ? Math.sin((sinceAttack / 0.25) * Math.PI) * 0.12 : 0;
      o.body.position.set(Math.sin(u.facing) * lunge, u.isBuilding ? Math.abs(Math.sin(time * 9)) * 0.05 : 0, Math.cos(u.facing) * lunge);
      const sinceHit = time - u.lastHitAt;
      const squash = sinceHit < 0.15 ? 1 - Math.sin((sinceHit / 0.15) * Math.PI) * 0.15 : 1;
      o.body.scale.set(1, squash, 1);

      const selected = selection.has(u.id);
      o.ring.visible = selected || hover.has(u.id);
      o.ring.material = selected ? MAT.ring : MAT.hoverRing;

      const def = UNIT_TYPES[u.kind];
      const frac = u.hp / def.hp;
      o.bar.group.visible = selected || frac < 1 || u.kind === 'dummy';
      if (o.bar.group.visible) {
        o.bar.set(frac, frac < 0.35 ? MAT.barLow : MAT.barFill);
        o.bar.group.quaternion.copy(camera.quaternion);
      }
    }
    for (const [id, o] of this.units) {
      if (!alive.has(id)) {
        this.root.remove(o.root);
        this.units.delete(id);
      }
    }

    // --- Byggnader ---
    const aliveB = new Set<number>();
    for (const b of this.world.buildings) {
      aliveB.add(b.id);
      let o = this.buildings.get(b.id);
      if (!o) {
        o = createBuildingObj(b);
        o.root.position.set(b.tx + b.size / 2, footprintHeight(this.world, b.tx, b.tz, b.size), b.tz + b.size / 2);
        this.buildings.set(b.id, o);
        this.root.add(o.root);
      }
      const p = b.progress;
      // Under bygge: väggarna växer, taket kommer först mot slutet.
      o.body.scale.y = 0.15 + 0.85 * easeOut(Math.min(1, p / 0.75));
      for (const r of o.roofs) r.visible = p >= 0.75;
      o.body.traverse((c) => {
        const m = c as THREE.Mesh;
        if (m.isMesh && m.userData.wall) m.material = p < 1 ? MAT.scaffold : (m.userData.finalMat as THREE.Material);
      });
      o.bar.group.visible = p < 1;
      if (p < 1) {
        o.bar.set(p, MAT.barBuild);
        o.bar.group.quaternion.copy(camera.quaternion);
      }
    }
    for (const [id, o] of this.buildings) {
      if (!aliveB.has(id)) {
        this.root.remove(o.root);
        this.buildings.delete(id);
      }
    }

    // --- Spökbyggnad ---
    this.setGhost(ghost?.kind ?? null);
    if (ghost && this.ghostObj) {
      const s = BUILDING_TYPES[ghost.kind].size;
      this.ghostObj.position.set(ghost.tx + s / 2, footprintHeight(this.world, ghost.tx, ghost.tz, s) + 0.02, ghost.tz + s / 2);
      const mat = ghost.valid ? MAT.ghostOk : MAT.ghostBad;
      this.ghostObj.traverse((c) => {
        if ((c as THREE.Mesh).isMesh) (c as THREE.Mesh).material = mat;
      });
    }

    // --- Order-markeringar ---
    const now = performance.now();
    while (this.pingMeshes.length < pings.length) {
      const m = new THREE.Mesh(GEO.ping, new THREE.MeshBasicMaterial({ transparent: true, depthWrite: false }));
      this.pingMeshes.push(m);
      this.root.add(m);
    }
    this.pingMeshes.forEach((m, i) => {
      const p = pings[i];
      m.visible = !!p;
      if (!p) return;
      const t = (now - p.at) / 700;
      m.position.set(p.x, heightAt(map, p.x, p.z) + 0.05, p.z);
      m.scale.setScalar(1.6 - t);
      const mat = m.material as THREE.MeshBasicMaterial;
      mat.color.setHex(p.color);
      mat.opacity = 1 - t;
    });
  }

  private setGhost(kind: BuildingKind | null): void {
    if (kind === this.ghostKind) return;
    if (this.ghostObj) this.root.remove(this.ghostObj);
    this.ghostObj = null;
    this.ghostKind = kind;
    if (!kind) return;
    const g = buildBuildingModel(kind, 0);
    const s = BUILDING_TYPES[kind].size;
    // Rutorna byggnaden täcker, som en platta.
    const plate = new THREE.Mesh(new THREE.PlaneGeometry(s, s).rotateX(-Math.PI / 2), MAT.ghostOk);
    plate.position.y = 0.03;
    g.add(plate);
    this.ghostObj = g;
    this.root.add(g);
  }
}

function createUnit(kind: UnitKind, owner: number): UnitObj {
  const root = new THREE.Group();
  const body = new THREE.Group();
  const team = MAT.team[owner] ?? MAT.team[0];
  const add = (geo: THREE.BufferGeometry, mat: THREE.Material) => {
    const m = new THREE.Mesh(geo, mat);
    m.castShadow = true;
    body.add(m);
  };
  if (kind === 'villager') {
    add(GEO.vBody, MAT.tunic);
    add(GEO.vHead, MAT.skin);
    add(GEO.vHat, team);
    add(GEO.vTool, MAT.tool);
  } else if (kind === 'soldier') {
    add(GEO.sBody, team);
    add(GEO.sHead, MAT.skin);
    add(GEO.sHelm, MAT.metal);
    add(GEO.sSpear, MAT.tool);
    add(GEO.sTip, MAT.metal);
    add(GEO.sShield, team);
  } else {
    add(GEO.dPost, MAT.post);
    add(GEO.dBody, MAT.straw);
    add(GEO.dHead, MAT.straw);
    add(GEO.dArm, MAT.post);
    add(GEO.dBand, team);
  }
  root.add(body);
  const ring = new THREE.Mesh(GEO.ring, MAT.ring);
  ring.position.y = 0.03;
  ring.renderOrder = 2;
  root.add(ring);
  const bar = new HealthBar();
  bar.group.position.y = kind === 'dummy' ? 1.05 : kind === 'soldier' ? 1.15 : 0.9;
  root.add(bar.group);
  return { root, body, ring, bar };
}

function createBuildingObj(b: Building): BuildingObj {
  const root = new THREE.Group();
  const body = buildBuildingModel(b.kind, b.owner);
  root.add(body);
  const bar = new HealthBar();
  bar.group.scale.setScalar(Math.max(1.4, b.size * 0.9));
  bar.group.position.y = 1.2 + b.size * 0.5;
  root.add(bar.group);
  const roofs: THREE.Object3D[] = [];
  body.traverse((c) => {
    if (c.userData.roof) roofs.push(c);
  });
  return { root, body, roofs, bar };
}

interface Style {
  wallH: number;
  roof: 'pyramid' | 'gable';
  wall: number;
  roofH: number;
}

const STYLES: Record<BuildingKind, Style> = {
  house: { wallH: 0.6, roof: 'gable', wall: PALETTE.wood, roofH: 0.55 },
  mill: { wallH: 0.9, roof: 'pyramid', wall: PALETTE.wood, roofH: 0.7 },
  lumber: { wallH: 0.55, roof: 'gable', wall: PALETTE.woodDark, roofH: 0.5 },
  mine: { wallH: 0.55, roof: 'gable', wall: PALETTE.stone, roofH: 0.5 },
  market: { wallH: 0.7, roof: 'gable', wall: PALETTE.wood, roofH: 0.7 },
  barracks: { wallH: 0.95, roof: 'gable', wall: PALETTE.stoneLight, roofH: 0.8 },
  archery: { wallH: 0.8, roof: 'gable', wall: PALETTE.wood, roofH: 0.75 },
  stable: { wallH: 0.7, roof: 'gable', wall: PALETTE.woodDark, roofH: 0.7 },
  tower: { wallH: 2.1, roof: 'pyramid', wall: PALETTE.stoneLight, roofH: 0.7 },
};

/** Enkel procedurell byggnad: stenfot, väggar, tak i lagfärg (+ lite detaljer per sort). */
function buildBuildingModel(kind: BuildingKind, owner: number): THREE.Group {
  const g = new THREE.Group();
  const s = BUILDING_TYPES[kind].size;
  const st = STYLES[kind];
  const team = TEAM_COLORS[owner] ?? TEAM_COLORS[0];
  const add = (geo: THREE.BufferGeometry, color: number, y: number) => {
    const m = new THREE.Mesh(geo, lambert(color));
    m.position.y = y;
    m.castShadow = true;
    m.receiveShadow = true;
    g.add(m);
    return m;
  };
  const inset = s === 1 ? 0.2 : 0.35;
  const w = s - inset * 2;
  // Stenfoten går en bit ner i marken så att byggnaden inte svävar i sluttningar.
  add(new THREE.BoxGeometry(s - 0.1, 1.2, s - 0.1), PALETTE.stoneLight, 0.18 - 0.6);
  const walls = add(new THREE.BoxGeometry(w, st.wallH, w), st.wall, 0.18 + st.wallH / 2);
  walls.userData.wall = true;
  walls.userData.finalMat = walls.material;
  const roofY = 0.18 + st.wallH;
  if (st.roof === 'pyramid') {
    const r = ((w + 0.25) / Math.SQRT2);
    const roof = add(new THREE.ConeGeometry(r, st.roofH, 4), team, roofY + st.roofH / 2);
    roof.rotation.y = Math.PI / 4;
    roof.userData.roof = true;
  } else {
    const shape = new THREE.Shape();
    const half = (w + 0.25) / 2;
    shape.moveTo(-half, 0);
    shape.lineTo(half, 0);
    shape.lineTo(0, st.roofH);
    shape.closePath();
    const depth = w + 0.2;
    const geo = new THREE.ExtrudeGeometry(shape, { depth, bevelEnabled: false }).translate(0, 0, -depth / 2);
    add(geo, team, roofY).userData.roof = true;
  }
  if (kind === 'mill') {
    const sails = new THREE.Group();
    for (let i = 0; i < 2; i++) {
      const blade = new THREE.Mesh(new THREE.BoxGeometry(1.5, 0.16, 0.03), lambert(0xf3ead8));
      blade.rotation.z = Math.PI / 4 + (i * Math.PI) / 2;
      sails.add(blade);
    }
    sails.position.set(0, roofY + 0.1, w / 2 + 0.08);
    sails.userData.roof = true;
    g.add(sails);
  }
  if (kind === 'barracks' || kind === 'tower') {
    add(new THREE.CylinderGeometry(0.03, 0.03, 0.8, 4), PALETTE.woodDark, roofY + st.roofH + 0.2).userData.roof = true;
    const flag = add(new THREE.BoxGeometry(0.4, 0.25, 0.03), team, roofY + st.roofH + 0.45);
    flag.position.x = 0.2;
    flag.userData.roof = true;
  }
  return g;
}

function footprintHeight(world: World, tx: number, tz: number, s: number): number {
  let h = 0;
  for (const [x, z] of [[tx, tz], [tx + s, tz], [tx, tz + s], [tx + s, tz + s], [tx + s / 2, tz + s / 2]]) {
    h = Math.max(h, heightAt(world.map, x, z));
  }
  return h;
}

function easeOut(t: number): number {
  return 1 - (1 - t) * (1 - t);
}
