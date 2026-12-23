// Fog of war (som i AoE2): svart där spelaren aldrig har varit, mörkt och avfärgat där spelaren
// har varit men inte ser just nu, full färg där spelaren ser. Läser simuleringens rutnät för
// utforskat/synligt och lägger det i en textur som alla belysta material läser i sin shader.

import * as THREE from 'three';
import type { World } from '../sim/world';

/** Texturens värde för en utforskad ruta som inte syns just nu (0 = svart, 255 = synlig). */
const EXPLORED_VALUE = 128;
/** Hur fort rutorna tonar mellan lägena (per sekund, 0–255-skala). */
const FADE_PER_SECOND = 900;

export class FogOfWar {
  /** Delas av alla patchade material: ändras värdet syns det överallt direkt. */
  readonly uniforms = {
    fowMap: { value: null as THREE.Texture | null },
    fowSize: { value: 1 },
    fowOn: { value: 1 },
  };
  private tex: THREE.DataTexture | null = null;
  private data = new Uint8Array(1);
  /** Det som visas (tonar mot målet), 0–255. */
  private shown = new Float32Array(1);
  private readonly patched = new WeakSet<THREE.Material>();
  private scanAt = -Infinity;

  constructor(
    private world: World,
    private readonly player = 0,
  ) {
    this.setWorld(world);
  }

  setWorld(world: World): void {
    this.world = world;
    const n = world.map.size;
    this.tex?.dispose();
    this.data = new Uint8Array(n * n);
    this.shown = new Float32Array(n * n);
    this.tex = new THREE.DataTexture(this.data, n, n, THREE.RedFormat, THREE.UnsignedByteType);
    this.tex.magFilter = THREE.LinearFilter;
    this.tex.minFilter = THREE.LinearFilter;
    this.tex.generateMipmaps = false;
    this.tex.unpackAlignment = 1;
    this.uniforms.fowMap.value = this.tex;
    this.uniforms.fowSize.value = n;
    // Första bilden utan toning.
    this.fill(Infinity);
  }

  /** Ser spelaren punkten just nu? (Används för att gömma fiender och djur i dimman.) */
  sees(x: number, z: number): boolean {
    return this.world.visibleTo(this.player, x, z);
  }

  /**
   * Uppdaterar texturen och patchar nya material i scenen.
   * @param enabled false = ingen dimma alls (felsökning).
   */
  update(dt: number, scene: THREE.Object3D, now: number, enabled: boolean): void {
    this.uniforms.fowOn.value = enabled ? 1 : 0;
    // Nya material (nya enheter, byggnader, kartor) patchas ungefär två gånger i sekunden.
    if (now - this.scanAt > 500) {
      this.scanAt = now;
      scene.traverse((o) => {
        const m = (o as THREE.Mesh).material as THREE.Material | THREE.Material[] | undefined;
        if (!m) return;
        if (Array.isArray(m)) m.forEach((x) => this.patch(x));
        else this.patch(m);
      });
    }
    if (enabled) this.fill(dt * FADE_PER_SECOND);
  }

  private fill(step: number): void {
    const exp = this.world.explored[this.player];
    const vis = this.world.visible[this.player];
    const shown = this.shown;
    const data = this.data;
    let changed = false;
    for (let i = 0; i < data.length; i++) {
      const target = vis[i] ? 255 : exp[i] ? EXPLORED_VALUE : 0;
      const cur = shown[i];
      if (cur === target) continue;
      const next = cur < target ? Math.min(target, cur + step) : Math.max(target, cur - step);
      shown[i] = next;
      const byte = Math.round(next);
      if (byte !== data[i]) {
        data[i] = byte;
        changed = true;
      }
    }
    if (changed && this.tex) this.tex.needsUpdate = true;
  }

  /** Lägger in dimman i ett belyst material (mark, träd, byggnader, enheter). Markeringar och UI lämnas. */
  private patch(m: THREE.Material): void {
    if (this.patched.has(m)) return;
    this.patched.add(m);
    const lit = (m as THREE.MeshLambertMaterial).isMeshLambertMaterial || (m as THREE.MeshStandardMaterial).isMeshStandardMaterial || (m as THREE.MeshPhongMaterial).isMeshPhongMaterial;
    if (!lit || m.userData.noFog) return;
    const uniforms = this.uniforms;
    // Material med egna tillägg (byggnadernas vajande fanor) behåller dem.
    const own = m.onBeforeCompile;
    const key = (m.userData.shaderKey as string | undefined) ?? '';
    m.onBeforeCompile = (shader, renderer) => {
      own.call(m, shader, renderer);
      shader.uniforms.fowMap = uniforms.fowMap;
      shader.uniforms.fowSize = uniforms.fowSize;
      shader.uniforms.fowOn = uniforms.fowOn;
      shader.vertexShader = shader.vertexShader
        .replace('#include <common>', '#include <common>\nvarying vec2 vFowXZ;')
        .replace(
          '#include <project_vertex>',
          `#include <project_vertex>
          {
            vec4 fowP = vec4(transformed, 1.0);
            #ifdef USE_INSTANCING
              fowP = instanceMatrix * fowP;
            #endif
            fowP = modelMatrix * fowP;
            vFowXZ = fowP.xz;
          }`,
        );
      shader.fragmentShader = shader.fragmentShader
        .replace('#include <common>', '#include <common>\nvarying vec2 vFowXZ;\nuniform sampler2D fowMap;\nuniform float fowSize;\nuniform float fowOn;')
        .replace(
          '#include <dithering_fragment>',
          `#include <dithering_fragment>
          if (fowOn > 0.5) {
            float fv = texture2D(fowMap, vFowXZ / fowSize).r;
            vec3 col = gl_FragColor.rgb;
            float lum = dot(col, vec3(0.299, 0.587, 0.114));
            // Utforskat men inte synligt: halvmörkt och nästan gråskala (som i AoE2).
            vec3 dim = mix(vec3(lum), col, 0.35) * 0.48;
            gl_FragColor.rgb = fv < 0.5 ? dim * (fv * 2.0) : mix(dim, col, fv * 2.0 - 1.0);
          }`,
        );
    };
    m.customProgramCacheKey = () => `fow1${key}`;
    m.needsUpdate = true;
  }
}
