import * as THREE from "three";
import { BIOMES, BIOME_ORDER, ENEMIES, type EnemyKind } from "../data/world";
import type { Actor, GameSim, SimEvent } from "../sim/GameSim";
import { clamp, damp } from "../sim/rng";
import { biomeAt, biomeWeights, heightAt, INNER_RADIUS, WATER_LEVEL, WORLD_RADIUS } from "../sim/terrain";
import type { BiomeId, ItemId, StatusId } from "../sim/types";
import type { PropKind } from "../sim/world";
import { CameraRig } from "./CameraRig";
import { flatMat, shiftHSL, tint } from "./geo";
import {
  companionModel,
  enemyModel,
  heroModel,
  hutGeometry,
  loreGeometry,
  nodeGeometry,
  propGeometry,
  shrineGeometry,
  type CreatureModel,
} from "./models";

// Draws the simulation with three.js. It reads sim state every frame and never changes it.
// The chunky pixel look comes from rendering at a low resolution and scaling it up without
// smoothing (image-rendering: pixelated), plus flat-shaded, vertex-coloured low-poly models.

const STATUS_TINT: Record<StatusId, number> = { burn: 0xff7a2a, slow: 0x3f8fe0, root: 0x5ac24a, stun: 0xf0d470 };
const BIOME_SHRINE_COLOR: Record<BiomeId, number> = { verdant: 0x8fe07a, dunes: 0x9fe0e6, mycelium: 0xc79cff, skyshard: 0xd6ecff };
const ROOF: Record<string, number> = { grove: 0x5c8a3e, dig: 0x7a7f86, study: 0x3f6f9a, training: 0xa4503a, expedition: 0xc98f3a };

interface Spark {
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  life: number;
  color: number;
}

interface Fx {
  mesh: THREE.Mesh;
  life: number;
  max: number;
  grow: number;
  kind: "ring" | "bolt";
  vx: number;
  vy: number;
  vz: number;
}

/** Creatures further than this from the camera are not drawn (fog hides most of them anyway). */
const LOD_HIDE = 150;
/** Legs and wings are only drawn on creatures closer than this. */
const LOD_LIMBS = 40;
const SHADOW_MAX = 256;
const SPARK_MAX = 400;
const INTENT_MAX = 64;

export class WorldView {
  readonly renderer: THREE.WebGLRenderer;
  readonly scene = new THREE.Scene();
  readonly rig: CameraRig;
  pixelHeight = 360;
  private hemi: THREE.HemisphereLight;
  private sun: THREE.DirectionalLight;
  private hearthLight: THREE.PointLight;
  private models = new Map<number, CreatureModel & { phase: number; shadowScale: number; bubble?: THREE.Mesh; fade: number; base: number }>();
  // Every creature's ground shadow is one instance of this mesh, so all shadows cost one draw call.
  private shadows = (() => {
    const m = new THREE.InstancedMesh(
      new THREE.CircleGeometry(0.55, 12).rotateX(-Math.PI / 2),
      new THREE.MeshBasicMaterial({ color: 0x10161a, transparent: true, opacity: 0.35, depthWrite: false }),
      SHADOW_MAX,
    );
    m.frustumCulled = false;
    m.count = 0;
    this.scene.add(m);
    return m;
  })();
  private shadowCount = 0;
  // Hit sparks share one pooled mesh too: no objects are created or thrown away mid-fight.
  private sparkMesh = (() => {
    const m = new THREE.InstancedMesh(new THREE.BoxGeometry(0.12, 0.12, 0.12), new THREE.MeshBasicMaterial(), SPARK_MAX);
    m.setColorAt(0, new THREE.Color());
    m.frustumCulled = false;
    m.count = 0;
    this.scene.add(m);
    return m;
  })();
  private sparks: Spark[] = [];

  private intentLayer(opacity: number): THREE.InstancedMesh {
    const m = new THREE.InstancedMesh(
      new THREE.CircleGeometry(1, 24).rotateX(-Math.PI / 2),
      new THREE.MeshBasicMaterial({ color: 0xff6b4a, transparent: true, opacity, depthWrite: false }),
      INTENT_MAX,
    );
    m.frustumCulled = false;
    m.renderOrder = 2;
    m.count = 0;
    this.scene.add(m);
    return m;
  }
  private nodeMeshes = new Map<ItemId, THREE.InstancedMesh>();
  private nodeIndex: { item: ItemId; slot: number }[] = [];
  private sparkles!: THREE.InstancedMesh;
  private shrineCrystals: { mesh: THREE.Mesh; id: string }[] = [];
  private loreMeshes = new Map<string, THREE.Group>();
  private barriers: THREE.Mesh[] = [];
  private barrierKey = "";
  private barrierMat: THREE.ShaderMaterial;
  private intentRing = this.intentLayer(0.3);
  private intentFill = this.intentLayer(0.45);
  private fx: Fx[] = [];
  private activeRing: THREE.Mesh;
  private time = 0;
  private fogColor = new THREE.Color();
  private tmpColor = new THREE.Color();
  private _m = new THREE.Matrix4();
  private _v = new THREE.Vector3();

  constructor(canvas: HTMLCanvasElement, private sim: GameSim) {
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: "high-performance" });
    this.renderer.setClearColor(0x9cc3c9);
    this.rig = new CameraRig(innerWidth / innerHeight);
    this.scene.fog = new THREE.Fog(0x9cc3c9, 50, 210);
    this.scene.background = new THREE.Color(0x9cc3c9);

    this.hemi = new THREE.HemisphereLight(0xe6f2ff, 0x5a5040, 1.5);
    this.sun = new THREE.DirectionalLight(0xfff0d0, 2.0);
    this.sun.position.set(60, 120, 40);
    this.hearthLight = new THREE.PointLight(0xffa64a, 30, 18, 1.6);
    this.hearthLight.position.set(0, heightAt(0, 0) + 1.6, 0);
    this.scene.add(this.hemi, this.sun, this.hearthLight);

    this.barrierMat = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
      uniforms: { uTime: { value: 0 } },
      vertexShader: `varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }`,
      fragmentShader: `uniform float uTime; varying vec2 vUv;
        void main(){
          float band = step(0.5, fract(vUv.x * 0.25 - uTime * 0.15 + vUv.y * 0.6));
          float fade = smoothstep(0.0, 0.25, vUv.y) * (1.0 - smoothstep(0.7, 1.0, vUv.y));
          vec3 col = mix(vec3(0.55, 0.38, 0.85), vec3(0.88, 0.64, 0.23), band);
          gl_FragColor = vec4(col, (0.18 + band * 0.12) * fade);
        }`,
    });

    this.buildTerrain();
    this.buildProps();
    this.buildNodes();
    this.buildPlaces();

    this.activeRing = new THREE.Mesh(new THREE.RingGeometry(0.6, 0.78, 20), new THREE.MeshBasicMaterial({ color: 0xe0a43a, transparent: true, opacity: 0.85, depthWrite: false }));
    this.activeRing.rotation.x = -Math.PI / 2;
    this.scene.add(this.activeRing);
    this.resize();
  }

  resize() {
    const w = innerWidth;
    const h = innerHeight;
    const ratio = Math.min(devicePixelRatio, this.pixelHeight / h);
    this.renderer.setPixelRatio(ratio);
    this.renderer.setSize(w, h, false);
    this.rig.camera.aspect = w / h;
    this.rig.camera.updateProjectionMatrix();
  }

  // ------------------------------------------------------------------ static world

  private buildTerrain() {
    const step = 2.5;
    const n = Math.ceil((WORLD_RADIUS * 2) / step);
    const pos: number[] = [];
    const col: number[] = [];
    const c = new THREE.Color();
    const tmp = new THREE.Color();
    const h = (i: number, j: number) => heightAt(-WORLD_RADIUS + i * step, -WORLD_RADIUS + j * step);
    const heights: number[][] = [];
    for (let i = 0; i <= n; i++) {
      heights[i] = [];
      for (let j = 0; j <= n; j++) heights[i][j] = h(i, j);
    }
    const tri = (a: [number, number], b: [number, number], d: [number, number]) => {
      const pts = [a, b, d].map(([i, j]) => [-WORLD_RADIUS + i * step, heights[i][j], -WORLD_RADIUS + j * step]);
      const cx = (pts[0][0] + pts[1][0] + pts[2][0]) / 3;
      const cz = (pts[0][2] + pts[1][2] + pts[2][2]) / 3;
      if (Math.hypot(cx, cz) > WORLD_RADIUS + 4) return;
      const cy = (pts[0][1] + pts[1][1] + pts[2][1]) / 3;
      const spread = Math.max(pts[0][1], pts[1][1], pts[2][1]) - Math.min(pts[0][1], pts[1][1], pts[2][1]);
      const w = biomeWeights(cx, cz);
      c.setRGB(0, 0, 0);
      const grain = Math.sin(cx * 12.9898 + cz * 78.233) * 43758.5453;
      const g = (grain - Math.floor(grain) - 0.5) * 0.1;
      for (const id of BIOME_ORDER) {
        if (w[id] < 0.001) continue;
        const pal = BIOMES[id].ground;
        const t = clamp((cy - 0.5) / (id === "skyshard" ? 26 : 7) + g, 0, 1);
        const k = t * 2;
        tmp.setHex(pal[Math.min(1, Math.floor(k))]).lerp(new THREE.Color(pal[Math.min(2, Math.floor(k) + 1)]), k - Math.floor(k));
        c.r += tmp.r * w[id];
        c.g += tmp.g * w[id];
        c.b += tmp.b * w[id];
      }
      if (cy < WATER_LEVEL + 0.5) c.lerp(tmp.setHex(0xc9b98a), 0.7);
      if (spread > 2.2) c.lerp(tmp.setHex(0x7a746c), 0.55);
      const road = Math.hypot(cx, cz);
      if (road < 18) c.lerp(tmp.setHex(0xa8946c), 0.35 * (1 - road / 18));
      shiftHSL(c, 0, 0, g * 0.5);
      for (const p of pts) {
        pos.push(p[0], p[1], p[2]);
        col.push(c.r, c.g, c.b);
      }
    };
    for (let i = 0; i < n; i++)
      for (let j = 0; j < n; j++) {
        tri([i, j], [i, j + 1], [i + 1, j]);
        tri([i + 1, j], [i, j + 1], [i + 1, j + 1]);
      }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
    geo.setAttribute("color", new THREE.Float32BufferAttribute(col, 3));
    geo.computeVertexNormals();
    this.scene.add(new THREE.Mesh(geo, flatMat()));

    const water = new THREE.Mesh(
      new THREE.CircleGeometry(520, 48),
      new THREE.MeshLambertMaterial({ color: 0x3f86a8, transparent: true, opacity: 0.82 }),
    );
    water.rotation.x = -Math.PI / 2;
    water.position.y = WATER_LEVEL;
    this.scene.add(water);
  }

  private buildProps() {
    const byKind = new Map<PropKind, typeof this.sim.world.props>();
    for (const p of this.sim.world.props) {
      if (!byKind.has(p.kind)) byKind.set(p.kind, []);
      byKind.get(p.kind)!.push(p);
    }
    const mat = flatMat();
    const glow = flatMat({ emissive: 0x2a3550, emissiveIntensity: 0.6 });
    const q = new THREE.Quaternion();
    const s = new THREE.Vector3();
    for (const [kind, list] of byKind) {
      const im = new THREE.InstancedMesh(propGeometry(kind), kind === "glassSpire" || kind === "smallCap" ? glow : mat, list.length);
      list.forEach((p, i) => {
        q.setFromAxisAngle(new THREE.Vector3(0, 1, 0), p.rot);
        s.setScalar(p.scale);
        this._v.set(p.x, heightAt(p.x, p.z) - 0.1, p.z);
        this._m.compose(this._v, q, s);
        im.setMatrixAt(i, this._m);
        im.setColorAt(i, this.tmpColor.setHSL(0, 0, 0.88 + ((i * 37) % 13) / 100));
      });
      this.scene.add(im);
    }
  }

  private buildNodes() {
    const nodes = this.sim.world.nodes;
    const counts = new Map<ItemId, number>();
    for (const n of nodes) {
      this.nodeIndex.push({ item: n.item, slot: counts.get(n.item) ?? 0 });
      counts.set(n.item, (counts.get(n.item) ?? 0) + 1);
    }
    const mat = flatMat({ emissive: 0x222222, emissiveIntensity: 0.4 });
    for (const [item, count] of counts) {
      const im = new THREE.InstancedMesh(nodeGeometry(item), mat, count);
      im.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
      this.nodeMeshes.set(item, im);
      this.scene.add(im);
    }
    this.sparkles = new THREE.InstancedMesh(new THREE.OctahedronGeometry(0.16, 0), new THREE.MeshBasicMaterial({ color: 0xffe9a8 }), nodes.length);
    this.sparkles.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.scene.add(this.sparkles);
  }

  private buildPlaces() {
    const mat = flatMat();
    for (const b of this.sim.world.buildings) {
      const m = new THREE.Mesh(hutGeometry(ROOF[b.station] ?? 0x8a5a3a), mat);
      m.position.set(b.x, heightAt(b.x, b.z) - 0.05, b.z);
      m.rotation.y = b.rot;
      this.scene.add(m);
    }
    // The hearth in the middle of Hearthstead.
    const hearth = new THREE.Group();
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2;
      const st = new THREE.Mesh(tint(new THREE.DodecahedronGeometry(0.35, 0), 0x8a8378), mat);
      st.position.set(Math.cos(a) * 1.1, 0.2, Math.sin(a) * 1.1);
      hearth.add(st);
    }
    const fire = new THREE.Mesh(new THREE.ConeGeometry(0.55, 1.3, 5), new THREE.MeshBasicMaterial({ color: 0xffa64a }));
    fire.position.y = 0.65;
    fire.name = "fire";
    hearth.add(fire);
    hearth.position.set(0, heightAt(0, 0), 0);
    this.scene.add(hearth);

    const shrineGeo = shrineGeometry();
    for (const s of this.sim.world.shrines) {
      const g = new THREE.Mesh(shrineGeo, mat);
      g.position.set(s.x, heightAt(s.x, s.z) - 0.1, s.z);
      this.scene.add(g);
      const crystal = new THREE.Mesh(new THREE.OctahedronGeometry(0.7, 0), new THREE.MeshLambertMaterial({ color: BIOME_SHRINE_COLOR[s.biome], emissive: BIOME_SHRINE_COLOR[s.biome], emissiveIntensity: 0.25, flatShading: true }));
      crystal.scale.set(0.8, 1.4, 0.8);
      crystal.position.set(s.x, g.position.y + 2.6, s.z);
      this.scene.add(crystal);
      this.shrineCrystals.push({ mesh: crystal, id: s.id });
    }

    const loreGeo = loreGeometry();
    const loreMat = flatMat({ emissive: 0x6a5020, emissiveIntensity: 0.5 });
    for (const l of this.sim.world.lore) {
      const g = new THREE.Group();
      g.add(new THREE.Mesh(loreGeo, loreMat));
      const beam = new THREE.Mesh(new THREE.CylinderGeometry(0.15, 0.15, 14, 6, 1, true), new THREE.MeshBasicMaterial({ color: 0xf2d27a, transparent: true, opacity: 0.35, depthWrite: false }));
      beam.position.y = 7;
      beam.name = "beam";
      g.add(beam);
      g.position.set(l.x, heightAt(l.x, l.z) - 0.1, l.z);
      g.visible = false;
      this.scene.add(g);
      this.loreMeshes.set(l.id, g);
    }
  }

  private rebuildBarriers() {
    const open = BIOME_ORDER.filter((b) => this.sim.isOpen(b));
    const key = open.join(",");
    if (key === this.barrierKey) return;
    this.barrierKey = key;
    for (const m of this.barriers) {
      this.scene.remove(m);
      m.geometry.dispose();
    }
    this.barriers = [];
    const centers: Record<string, number> = { dunes: 0, skyshard: (-2 * Math.PI) / 3, mycelium: (2 * Math.PI) / 3 };
    const wall = (pts: [number, number][]) => {
      const pos: number[] = [];
      const uv: number[] = [];
      let along = 0;
      pts.forEach(([x, z], i) => {
        if (i) along += Math.hypot(x - pts[i - 1][0], z - pts[i - 1][1]);
        const y = heightAt(x, z);
        pos.push(x, y - 1, z, x, y + 9, z);
        uv.push(along, 0, along, 1);
      });
      const idx: number[] = [];
      for (let i = 0; i < pts.length - 1; i++) idx.push(i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 1, i * 2 + 3, i * 2 + 2);
      const g = new THREE.BufferGeometry();
      g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
      g.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2));
      g.setIndex(idx);
      const m = new THREE.Mesh(g, this.barrierMat);
      this.barriers.push(m);
      this.scene.add(m);
    };
    for (const id of ["dunes", "skyshard", "mycelium"] as BiomeId[]) {
      if (open.includes(id)) continue;
      const c = centers[id];
      const arc: [number, number][] = [];
      for (let a = c - Math.PI / 3; a <= c + Math.PI / 3 + 1e-6; a += 0.03) arc.push([Math.cos(a) * (INNER_RADIUS + 1), Math.sin(a) * (INNER_RADIUS + 1)]);
      wall(arc);
      for (const edge of [c - Math.PI / 3, c + Math.PI / 3]) {
        const mid = edge + (edge < c ? -0.2 : 0.2);
        if (!open.includes(biomeAt(Math.cos(mid) * 100, Math.sin(mid) * 100))) continue;
        const line: [number, number][] = [];
        for (let r = INNER_RADIUS + 1; r <= WORLD_RADIUS; r += 2) line.push([Math.cos(edge) * r, Math.sin(edge) * r]);
        wall(line);
      }
    }
  }

  // ------------------------------------------------------------------ per frame

  private modelFor(a: Actor) {
    let m = this.models.get(a.id);
    if (!m) {
      const base = a.kind === "hero" ? heroModel() : a.kind === "companion" ? companionModel(a.cid) : enemyModel(a.cid);
      this.scene.add(base.root);
      m = { ...base, phase: Math.random() * 6, shadowScale: a.size / 0.5, fade: 1, base: base.root.scale.x };
      this.models.set(a.id, m);
    }
    return m;
  }

  handle(events: SimEvent[]) {
    for (const e of events) {
      switch (e.type) {
        case "hit":
          this.burst(e.x, e.y, e.z, e.onEnemy ? 0xffe2a8 : 0xff6b5a, 5);
          if (!e.onEnemy) this.rig.kick(0.12);
          break;
        case "heal":
          this.burst(e.x, e.y, e.z, 0x8fe07a, 6);
          break;
        case "skill":
          this.skillFx(e.x, e.z, e.facing, e.effects);
          break;
        case "slam":
          this.ring(e.x, e.z, e.radius, 0xff7a4a, 0.45);
          this.rig.kick(0.3);
          break;
        case "bolt":
          this.bolt(e.from, e.x, e.z);
          break;
        case "defeat":
          this.burst(e.x, e.y + 0.8, e.z, 0xe0a43a, 14);
          break;
        case "summon": {
          const p = this.sim.active;
          this.ring(p.x, p.z, 6, 0xe0a43a, 1.1);
          this.burst(p.x, p.y + 1.5, p.z, 0xffe9a8, 24);
          break;
        }
      }
    }
  }

  private fxMesh(geo: THREE.BufferGeometry, color: number): THREE.Mesh {
    const m = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ color, transparent: true, depthWrite: false, side: THREE.DoubleSide }));
    this.scene.add(m);
    return m;
  }

  private ring(x: number, z: number, radius: number, color: number, life: number) {
    const m = this.fxMesh(new THREE.RingGeometry(0.82, 1, 28), color);
    m.rotation.x = -Math.PI / 2;
    m.position.set(x, heightAt(x, z) + 0.15, z);
    m.scale.setScalar(radius * 0.3);
    this.fx.push({ mesh: m, life, max: life, grow: radius, kind: "ring", vx: 0, vy: 0, vz: 0 });
  }

  private burst(x: number, y: number, z: number, color: number, count: number) {
    for (let i = 0; i < count; i++) {
      if (this.sparks.length >= SPARK_MAX) this.sparks.shift();
      const a = Math.random() * Math.PI * 2;
      const s = 1.5 + Math.random() * 3;
      this.sparks.push({ x, y, z, vx: Math.cos(a) * s, vy: 2 + Math.random() * 3, vz: Math.sin(a) * s, life: 0.5, color });
    }
  }

  private bolt(from: number, x: number, z: number) {
    const a = this.sim.actors.find((t) => t.id === from);
    if (!a) return;
    const y0 = a.y + 1;
    const y1 = heightAt(x, z) + 1;
    const len = Math.hypot(x - a.x, y1 - y0, z - a.z);
    const m = this.fxMesh(new THREE.BoxGeometry(0.12, 0.12, len), a.kind === "enemy" ? 0x7fd1c7 : 0xffe9a8);
    m.position.set((a.x + x) / 2, (y0 + y1) / 2, (a.z + z) / 2);
    m.lookAt(x, y1, z);
    this.fx.push({ mesh: m, life: 0.15, max: 0.15, grow: 0, kind: "bolt", vx: 0, vy: 0, vz: 0 });
  }

  private skillFx(x: number, z: number, facing: number, effects: import("../sim/types").Effect[]) {
    for (const e of effects) {
      if (e.kind === "damage") {
        if (e.shape === "circle") this.ring(x, z, e.radius, 0xffd08a, 0.4);
        else {
          const steps = 5;
          for (let i = 1; i <= steps; i++) {
            const d = (e.radius * i) / steps;
            this.burst(x + Math.sin(facing) * d, heightAt(x, z) + 0.8, z + Math.cos(facing) * d, e.status === "root" ? 0x5ac24a : 0xffd08a, 3);
          }
        }
      } else if (e.kind === "heal") this.ring(x, z, e.radius, 0x8fe07a, 0.6);
      else if (e.kind === "shield") this.ring(x, z, e.radius, 0x9fc4e6, 0.6);
      else if (e.kind === "buff") this.ring(x, z, e.radius, 0xf0e27a, 0.5);
      else if (e.kind === "reveal") this.ring(x, z, Math.min(e.radius, 30), 0xf2d27a, 1.2);
    }
  }

  update(dt: number, alphaHideActive: boolean) {
    this.time += dt;
    const sim = this.sim;
    this.rebuildBarriers();
    this.barrierMat.uniforms.uTime.value = this.time;

    // Lighting and fog follow the biome you are in.
    const a = sim.active;
    const w = biomeWeights(a.x, a.z);
    this.fogColor.setRGB(0, 0, 0);
    for (const id of BIOME_ORDER) {
      this.tmpColor.setHex(BIOMES[id].fog);
      this.fogColor.r += this.tmpColor.r * w[id];
      this.fogColor.g += this.tmpColor.g * w[id];
      this.fogColor.b += this.tmpColor.b * w[id];
    }
    const fog = this.scene.fog as THREE.Fog;
    fog.color.lerp(this.fogColor, 1 - Math.exp(-2 * dt));
    (this.scene.background as THREE.Color).copy(fog.color);
    const dark = w.mycelium;
    this.hemi.intensity = damp(this.hemi.intensity, 1.5 - dark * 0.75, 2, dt);
    this.sun.intensity = damp(this.sun.intensity, 2.0 - dark * 1.3, 2, dt);
    fog.far = damp(fog.far, 210 - dark * 90, 2, dt);
    this.hearthLight.intensity = 24 + Math.sin(this.time * 9) * 4;

    // Gathering spots and their sparkles.
    const q = new THREE.Quaternion();
    const one = new THREE.Vector3(1, 1, 1);
    sim.world.nodes.forEach((n, i) => {
      const { item, slot } = this.nodeIndex[i];
      const s = n.ready >= 1 ? 1 : 0.0001;
      this._v.set(n.x, heightAt(n.x, n.z) - 0.05, n.z);
      this._m.compose(this._v, q.setFromAxisAngle(this._v.clone().set(0, 1, 0), i), one.clone().setScalar(s));
      this.nodeMeshes.get(item)!.setMatrixAt(slot, this._m);
      this._v.y += 1.9 + Math.sin(this.time * 2 + i) * 0.15;
      this._m.compose(this._v, q.setFromAxisAngle(this._v.clone().set(0, 1, 0), this.time * 2 + i), one.clone().setScalar(s));
      this.sparkles.setMatrixAt(i, this._m);
    });
    for (const im of this.nodeMeshes.values()) im.instanceMatrix.needsUpdate = true;
    this.sparkles.instanceMatrix.needsUpdate = true;

    for (const c of this.shrineCrystals) {
      c.mesh.rotation.y += dt * 0.8;
      const found = sim.save.shrinesFound.includes(c.id);
      (c.mesh.material as THREE.MeshLambertMaterial).emissiveIntensity = found ? 0.9 + Math.sin(this.time * 2) * 0.2 : 0.2;
    }
    for (const [id, g] of this.loreMeshes) {
      g.visible = sim.loreVisible(id);
      const beam = g.getObjectByName("beam");
      if (beam) beam.visible = sim.revealT > 0;
    }

    // Creatures.
    const live = new Set<number>();
    this.shadowCount = 0;
    for (const act of sim.actors) {
      const far = Math.hypot(act.x - a.x, act.z - a.z) > 170;
      if (far && !this.models.has(act.id)) continue;
      live.add(act.id);
      this.syncActor(act, dt, act === a && alphaHideActive);
    }
    for (const [id, m] of this.models) {
      if (live.has(id)) continue;
      this.scene.remove(m.root);
      if (m.bubble) this.scene.remove(m.bubble);
      this.models.delete(id);
    }
    this.shadows.count = this.shadowCount;
    this.shadows.instanceMatrix.needsUpdate = true;

    this.activeRing.position.set(a.x, heightAt(a.x, a.z) + 0.08, a.z);
    this.activeRing.visible = !alphaHideActive;
    this.activeRing.scale.setScalar(1 + Math.sin(this.time * 4) * 0.05);

    this.updateIntents();
    this.updateFx(dt);
  }

  private syncActor(act: Actor, dt: number, hide: boolean) {
    const m = this.modelFor(act);
    const r = m.root;
    if (act.kind === "enemy" && act.down) m.fade = Math.max(0, m.fade - dt * 2.5);
    else m.fade = Math.min(1, m.fade + dt * 2);
    // Level of detail: far creatures are mostly fog, and their legs are a pixel or two wide.
    const d = this._v.set(act.x, act.y, act.z).distanceTo(this.rig.camera.position);
    r.visible = m.fade > 0.01 && !hide && d < LOD_HIDE;
    if (!r.visible) return;
    if (m.limbMode !== "sway") for (const l of m.limbs) l.visible = d < LOD_LIMBS;
    r.position.set(act.x, act.y, act.z);
    r.rotation.y = act.facing;
    if (act.kind === "enemy") r.scale.setScalar(m.base * (0.3 + 0.7 * m.fade));
    if (this.shadowCount < SHADOW_MAX) {
      const ss = m.shadowScale * (act.kind === "enemy" ? 0.3 + 0.7 * m.fade : 1);
      this._m.makeScale(ss, 1, ss).setPosition(act.x, heightAt(act.x, act.z) + 0.05, act.z);
      this.shadows.setMatrixAt(this.shadowCount++, this._m);
    }

    const speed = Math.hypot(act.vx, act.vz);
    m.phase += dt * (2 + speed * 2.4);
    const move = clamp(speed / 3, 0, 1);
    m.limbs.forEach((l, i) => {
      if (m.limbMode === "walk") l.rotation.x = Math.sin(m.phase + (i === 1 || i === 2 ? Math.PI : 0)) * 0.7 * move;
      else if (m.limbMode === "flap") l.rotation.z = Math.sin(this.time * 14 + act.id) * 0.6 * (i ? -1 : 1);
      else if (m.limbMode === "sway") l.rotation.y = Math.sin(this.time * 4 + act.id - i * 0.9) * (0.2 + move * 0.25);
    });
    let bob = Math.abs(Math.sin(m.phase)) * 0.07 * move;
    if (m.limbMode === "flap") bob = Math.sin(this.time * 3 + act.id) * 0.1;
    m.body.position.y = bob;
    m.body.scale.y = m.limbMode === "none" ? 1 - Math.sin(m.phase * 2) * 0.06 * (0.3 + move) : 1;
    const swing = Math.max(0, act.swingT);
    m.body.rotation.x = swing * 1.4 + (act.kind === "enemy" && act.state === "windup" ? -0.25 : 0);
    m.body.position.z = swing * 0.8;
    if (act.dodgeT > 0) m.body.rotation.x = (1 - act.dodgeT / 0.32) * Math.PI * 2;
    r.rotation.z = act.down && act.kind !== "enemy" ? Math.PI / 2 : 0;

    // Colour hints: hit flash, status effects, wind-up glow.
    const tint = m.mat.emissive;
    if (act.hitT > 0) tint.setHex(0xff3a2a);
    else {
      const st = (Object.keys(act.status) as StatusId[]).find((k) => act.status[k] > 0);
      if (st) tint.setHex(STATUS_TINT[st]).multiplyScalar(0.45 + Math.sin(this.time * 10) * 0.15);
      else if (act.kind === "enemy" && act.state === "windup") tint.setHex(0x7a2a1a);
      else tint.setHex(0);
    }

    if (act.shieldT > 0) {
      if (!m.bubble) {
        m.bubble = new THREE.Mesh(new THREE.IcosahedronGeometry(1, 1), new THREE.MeshBasicMaterial({ color: 0x9fc4e6, transparent: true, opacity: 0.22, depthWrite: false }));
        this.scene.add(m.bubble);
      }
      m.bubble.visible = !hide;
      m.bubble.position.set(act.x, act.y + m.height * 0.5, act.z);
      m.bubble.scale.setScalar(m.height * 0.75);
    } else if (m.bubble) m.bubble.visible = false;
  }

  // Attack warnings: an outer circle for the area and an inner one that fills as the attack winds up.
  // Each layer is one instanced mesh, so 30 warnings cost 2 draw calls instead of 60.
  private updateIntents() {
    let n = 0;
    for (const e of this.sim.actors) {
      const it = e.kind === "enemy" ? e.intent : null;
      if (!it || n >= INTENT_MAX) continue;
      const y = heightAt(it.x, it.z) + 0.12;
      this._m.makeScale(it.radius, 1, it.radius).setPosition(it.x, y, it.z);
      this.intentRing.setMatrixAt(n, this._m);
      const f = it.radius * Math.max(0.01, 1 - it.t / it.total);
      this._m.makeScale(f, 1, f).setPosition(it.x, y + 0.01, it.z);
      this.intentFill.setMatrixAt(n, this._m);
      n++;
    }
    for (const m of [this.intentRing, this.intentFill]) {
      m.count = n;
      m.instanceMatrix.needsUpdate = true;
    }
  }

  private updateFx(dt: number) {
    // Sparks fly, fall and shrink away (shrinking instead of fading keeps them in one draw call).
    this.sparks = this.sparks.filter((p) => (p.life -= dt) > 0);
    this.sparks.forEach((p, i) => {
      p.vy -= 12 * dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.z += p.vz * dt;
      const k = p.life / 0.5;
      this._m.makeScale(k, k, k).setPosition(p.x, p.y, p.z);
      this.sparkMesh.setMatrixAt(i, this._m);
      this.sparkMesh.setColorAt(i, this.tmpColor.setHex(p.color));
    });
    this.sparkMesh.count = this.sparks.length;
    this.sparkMesh.instanceMatrix.needsUpdate = true;
    if (this.sparkMesh.instanceColor) this.sparkMesh.instanceColor.needsUpdate = true;
    for (let i = this.fx.length - 1; i >= 0; i--) {
      const f = this.fx[i];
      f.life -= dt;
      const t = 1 - f.life / f.max;
      const mat = f.mesh.material as THREE.MeshBasicMaterial;
      if (f.kind === "ring") {
        f.mesh.scale.setScalar(Math.max(0.01, f.grow * (0.3 + 0.7 * t)));
        mat.opacity = 0.8 * (1 - t);
      } else mat.opacity = 1 - t;
      if (f.life <= 0) {
        this.scene.remove(f.mesh);
        f.mesh.geometry.dispose();
        mat.dispose();
        this.fx.splice(i, 1);
      }
    }
  }

  /** Screen position (CSS pixels) of a world point, for damage numbers and labels. */
  project(x: number, y: number, z: number): { x: number; y: number; on: boolean } {
    this._v.set(x, y, z).project(this.rig.camera);
    return { x: (this._v.x * 0.5 + 0.5) * innerWidth, y: (-this._v.y * 0.5 + 0.5) * innerHeight, on: this._v.z < 1 && Math.abs(this._v.x) < 1.1 && Math.abs(this._v.y) < 1.1 };
  }

  render() {
    this.renderer.render(this.scene, this.rig.camera);
  }

  modelInfo(a: Actor): { height: number; eye: number } {
    const m = this.modelFor(a);
    return { height: m.height, eye: m.eye };
  }
}

export const enemyName = (kind: string) => ENEMIES[kind as EnemyKind]?.name ?? kind;
