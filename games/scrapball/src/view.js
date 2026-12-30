// The camera crew: renderer, lights, lens effects and every camera move.
import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const GRADE = {
  uniforms: { tDiffuse: { value: null }, uTime: { value: 0 }, uHit: { value: 0 }, uFade: { value: 1 } },
  vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
  // Film curve, a little warm and cool split, vignette, grain, and a pinch of lens fringe when something hits hard.
  fragmentShader: `uniform sampler2D tDiffuse; uniform float uTime, uHit, uFade; varying vec2 vUv;
    vec3 film(vec3 x){ return clamp((x * (2.51 * x + 0.03)) / (x * (2.43 * x + 0.59) + 0.14), 0.0, 1.0); }
    void main(){ vec2 c = vUv - 0.5; float r = dot(c, c); vec2 o = c * (0.0016 + uHit * 0.012) * (0.3 + r * 3.0);
      vec3 x = vec3(texture2D(tDiffuse, vUv + o).r, texture2D(tDiffuse, vUv).g, texture2D(tDiffuse, vUv - o).b);
      x = film(x * 1.12); float l = dot(x, vec3(0.299, 0.587, 0.114));
      x += mix(vec3(-0.006, 0.010, 0.016), vec3(0.018, 0.006, -0.014), smoothstep(0.05, 0.75, l));
      x = mix(vec3(l), x, 1.12) * (1.0 - r * 0.85);
      x = pow(max(x, 0.0), vec3(1.0 / 2.2));
      x += (fract(sin(dot(gl_FragCoord.xy + fract(uTime) * 91.0, vec2(12.9898, 78.233))) * 43758.5453) - 0.5) * 0.028;
      gl_FragColor = vec4(x * uFade, 1.0); }`,
};

export class View {
  constructor(host) {
    const r = this.renderer = new THREE.WebGLRenderer({ antialias: false, powerPreference: 'high-performance' });
    r.shadowMap.enabled = true;
    r.shadowMap.type = THREE.PCFShadowMap;
    host.append(r.domElement);
    this.scene = new THREE.Scene();
    this.scene.fog = new THREE.FogExp2('#1a1d1c', 0.00085);
    this.camera = new THREE.PerspectiveCamera(34, 16 / 9, 0.5, 4000);

    const key = this.key = new THREE.DirectionalLight('#fff0d4', 3.3);
    key.castShadow = true; key.shadow.mapSize.set(2048, 2048); key.shadow.bias = -0.0006; key.shadow.normalBias = 0.05; key.shadow.radius = 2;
    this.reach = 0;
    const rim = this.rim = new THREE.DirectionalLight('#bfe0ff', 1.7); rim.position.set(-120, 90, -300);
    const fill = new THREE.DirectionalLight('#ffd9a8', 0.75); fill.position.set(-140, 80, 60);
    this.scene.add(key, key.target, rim, fill, new THREE.HemisphereLight('#7ea3b5', '#4a3220', 0.85));
    this.shine();

    this.composer = new EffectComposer(r, new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, samples: 4 }));
    this.composer.addPass(new RenderPass(this.scene, this.camera));
    this.bloom = new UnrealBloomPass(new THREE.Vector2(4, 4), 0.42, 0.7, 0.92);
    this.composer.addPass(this.bloom);
    this.grade = new ShaderPass(GRADE);
    this.composer.addPass(this.grade);

    this.pos = V(0, 40, 120); this.look = V(0, 5, -60); this.fov = 34;
    this.want = { pos: this.pos.clone(), look: this.look.clone(), fov: 34, ease: 3 };
    this.shakeBy = 0; this.calm = false; this.scale = 1; this.slow = 0;
    addEventListener('resize', () => this.resize());
    this.resize();
  }
  // Something for helmets and puddles to reflect: a dark sky with banks of lamps.
  shine() {
    const s = new THREE.Scene(); s.background = new THREE.Color('#0a1216');
    for (const [x, y, z] of [[-9, 6, -8], [9, 6, -8], [-10, 6, 5], [10, 6, 5]]) { const m = new THREE.Mesh(new THREE.PlaneGeometry(4, 2.6), new THREE.MeshBasicMaterial({ color: new THREE.Color(9, 8.4, 7), side: THREE.DoubleSide })); m.position.set(x, y, z); m.lookAt(0, 0, 0); s.add(m); }
    const low = new THREE.Mesh(new THREE.CylinderGeometry(14, 14, 3, 24, 1, true), new THREE.MeshBasicMaterial({ color: '#2a1c12', side: THREE.BackSide })); s.add(low);
    const gen = new THREE.PMREMGenerator(this.renderer);
    this.scene.environment = gen.fromScene(s, 0.02).texture;
    this.scene.environmentIntensity = 0.5;
    gen.dispose();
  }
  resize() {
    const w = innerWidth, h = innerHeight, dpr = Math.min(devicePixelRatio, 2) * this.scale;
    this.renderer.setPixelRatio(dpr); this.renderer.setSize(w, h);
    this.composer.setPixelRatio(dpr); this.composer.setSize(w, h);
    this.bloom.resolution.set(w / 2, h / 2);
    this.camera.aspect = w / h; this.camera.updateProjectionMatrix();
  }
  // Keeps the shadow map tight around the action, so shadows stay sharp.
  light(x, z, reach) {
    const k = this.key, c = k.shadow.camera;
    if (Math.abs(reach - this.reach) > 4) { this.reach = reach; Object.assign(c, { left: -reach, right: reach, top: reach, bottom: -reach, near: 10, far: 420 }); c.updateProjectionMatrix(); }
    const step = reach / 128; x = Math.round(x / step) * step; z = Math.round(z / step) * step;
    k.target.position.set(x, 0, z); k.position.set(x + 95, 150, z + 78);
  }
  // ease: how fast to get there. 0 jumps straight in.
  go(pos, look, fov = 34, ease = 3) {
    const w = this.want;
    w.pos.set(...pos); w.look.set(...look); w.fov = fov; w.ease = ease;
    if (!ease) { this.pos.copy(w.pos); this.look.copy(w.look); this.fov = fov; }
  }
  shake(n) { if (!this.calm) this.shakeBy = Math.max(this.shakeBy, n); }
  hit(n) { this.grade.uniforms.uHit.value = this.calm ? 0 : n; }
  update(dt, t) {
    const w = this.want, k = this.calm ? 1 : 1 - Math.exp(-dt * w.ease);
    this.pos.lerp(w.pos, w.ease ? k : 1); this.look.lerp(w.look, w.ease ? 1 - Math.exp(-dt * w.ease * 1.5) : 1); this.fov += (w.fov - this.fov) * k;
    const c = this.camera, drift = this.calm ? 0 : 1;
    c.position.copy(this.pos);
    c.position.x += Math.sin(t * 0.43) * 0.07 * drift; c.position.y += Math.sin(t * 0.57) * 0.05 * drift; // somebody is holding this camera
    if (this.shakeBy > 0.001) { c.position.x += (Math.random() - 0.5) * this.shakeBy; c.position.y += (Math.random() - 0.5) * this.shakeBy; this.shakeBy *= Math.exp(-dt * 7); }
    // Narrow screens see the same width of field as wide ones.
    const fov = 2 * Math.atan(Math.tan((this.fov * Math.PI) / 360) * Math.max(1, 1.6 / c.aspect)) * 180 / Math.PI;
    if (Math.abs(c.fov - fov) > 0.01) { c.fov = fov; c.updateProjectionMatrix(); }
    c.lookAt(this.look);
    // aside slides the picture to the right, to make room for the dugout.
    this.slid = (this.slid ?? 0) + ((this.aside ?? 0) - (this.slid ?? 0)) * Math.min(1, dt * 7);
    if (this.slid > 0.002) c.setViewOffset(innerWidth, innerHeight, -innerWidth * this.slid, 0, innerWidth, innerHeight); else if (c.view?.enabled) c.clearViewOffset();
    this.grade.uniforms.uTime.value = t; this.grade.uniforms.uHit.value *= Math.exp(-dt * 6);
  }
  render() { this.composer.render(); }
  // Drops the resolution a step when a phone cannot keep up, and gives it back when it can.
  pace(ms) {
    this.slow += (ms > 22 ? 1 : ms < 15 ? -0.25 : 0);
    if (this.slow > 45 && this.scale > 0.5) { this.scale -= 0.125; this.slow = 0; if (this.scale < 0.8) { this.bloom.enabled = false; this.key.shadow.mapSize.set(1024, 1024); this.key.shadow.map?.dispose(); this.key.shadow.map = null; } this.resize(); }
    this.slow = Math.max(-200, this.slow);
  }
}
