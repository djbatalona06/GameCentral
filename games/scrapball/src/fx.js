// The ball, and everything that puffs, sparks or explodes.
import * as THREE from 'three';

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), MAX = 900, TRAIL = 26;
const soft = () => { const c = document.createElement('canvas'); c.width = c.height = 64; const g = c.getContext('2d'), s = g.createRadialGradient(32, 32, 0, 32, 32, 32); s.addColorStop(0, '#fff'); s.addColorStop(0.45, 'rgba(255,255,255,.6)'); s.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = s; g.fillRect(0, 0, 64, 64); return new THREE.CanvasTexture(c); };

const KINDS = {
  dust: { n: 16, speed: 7, up: 5, life: 0.9, size: 2.6, grow: 3, color: ['#a87a56', '#c79a70'], drag: 3, fall: 2, glow: 0, alpha: 0.5 },
  grass: { n: 10, speed: 10, up: 9, life: 0.6, size: 0.35, grow: 0, color: ['#5d8a2f', '#86ad45'], drag: 1, fall: 26, glow: 0, alpha: 1 },
  spark: { n: 20, speed: 26, up: 10, life: 0.4, size: 0.3, grow: 0, color: ['#ffd98a', '#fff3d6', '#ff9a3a'], drag: 2, fall: 30, glow: 1, alpha: 1 },
  sweat: { n: 14, speed: 12, up: 9, life: 0.6, size: 0.3, grow: 0, color: ['#d8eef2', '#ffffff'], drag: 1, fall: 26, glow: 0, alpha: 0.9 },
  oil: { n: 3, speed: 1.5, up: 1, life: 0.7, size: 0.8, grow: 1, color: ['#1b1512', '#3a2a14'], drag: 1, fall: 8, glow: 0, alpha: 0.7 },
  firework: { n: 120, speed: 92, up: 6, life: 1.7, size: 2.6, grow: -0.8, color: null, drag: 1.7, fall: 13, glow: 1, alpha: 1 },
  confetti: { n: 60, speed: 14, up: 24, life: 3.2, size: 0.5, grow: 0, color: ['#f0b429', '#b43c22', '#f5e6c4', '#35606b', '#7a3550'], drag: 1.8, fall: 9, glow: 0, alpha: 1 },
};

export class Fx {
  constructor(scene) {
    const map = soft();
    this.scene = scene;
    this.next = 0;
    this.bits = Array.from({ length: MAX }, () => ({ life: 0, at: V(), v: V() }));
    const g = this.geo = new THREE.BufferGeometry(), arr = (n) => new THREE.BufferAttribute(new Float32Array(MAX * n), n).setUsage(THREE.DynamicDrawUsage);
    g.setAttribute('position', arr(3)); g.setAttribute('tint', arr(4)); g.setAttribute('size', arr(1)); g.setAttribute('glow', arr(1));
    // One draw call does smoke and sparks: with premultiplied colour, alpha 0 adds light and alpha 1 covers.
    this.mat = new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, uniforms: { map: { value: map }, uScale: { value: 800 } },
      vertexShader: 'attribute vec4 tint; attribute float size, glow; uniform float uScale; varying vec4 vC; varying float vG; void main(){ vC = tint; vG = glow; vec4 p = modelViewMatrix * vec4(position, 1.0); gl_PointSize = size * uScale / max(1.0, -p.z); gl_Position = projectionMatrix * p; }',
      fragmentShader: 'uniform sampler2D map; varying vec4 vC; varying float vG; void main(){ float a = texture2D(map, gl_PointCoord).a * vC.a; gl_FragColor = vec4(vC.rgb * a * (1.0 + vG * 0.7), a * (1.0 - vG)); }',
    });
    this.points = new THREE.Points(g, this.mat); this.points.frustumCulled = false; this.points.renderOrder = 5;
    scene.add(this.points);

    const skin = document.createElement('canvas'); skin.width = 128; skin.height = 64;
    const c = skin.getContext('2d'); c.fillStyle = '#fffaf0'; c.fillRect(0, 0, 128, 64); c.strokeStyle = '#c0341d'; c.lineWidth = 3; c.setLineDash([3, 2]);
    for (const o of [0, 64]) { c.beginPath(); c.moveTo(o, 32); c.bezierCurveTo(o + 16, 0, o + 48, 0, o + 64, 32); c.stroke(); }
    const tex = new THREE.CanvasTexture(skin); tex.colorSpace = THREE.SRGBColorSpace;
    this.ball = new THREE.Mesh(new THREE.SphereGeometry(0.24, 18, 12), new THREE.MeshStandardMaterial({ map: tex, roughness: 0.6, emissive: '#fff4dc', emissiveIntensity: 0.35 }));
    this.ball.castShadow = true; this.ball.visible = false;
    this.spot = new THREE.Mesh(new THREE.CircleGeometry(0.5, 20).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ map, color: '#000', transparent: true, opacity: 0.6, depthWrite: false }));
    this.ring = new THREE.Mesh(new THREE.RingGeometry(0.82, 1, 40).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: '#ffd257', transparent: true, opacity: 0.9, depthWrite: false }));
    this.tag = new THREE.Mesh(new THREE.RingGeometry(0.78, 1, 32).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: '#ffffff', transparent: true, opacity: 0.95, depthWrite: false }));
    for (const m of [this.spot, this.ring, this.tag]) { m.visible = false; m.renderOrder = 3; }
    scene.add(this.ball, this.spot, this.ring, this.tag);
    // The comet tail: a flat ribbon that always faces the camera.
    this.past = Array.from({ length: TRAIL }, () => V());
    const t = this.tailGeo = new THREE.BufferGeometry(), idx = [];
    t.setAttribute('position', new THREE.BufferAttribute(new Float32Array(TRAIL * 6), 3).setUsage(THREE.DynamicDrawUsage));
    t.setAttribute('k', new THREE.BufferAttribute(Float32Array.from({ length: TRAIL * 2 }, (_, i) => 1 - (i >> 1) / (TRAIL - 1)), 1));
    for (let i = 0; i < TRAIL - 1; i++) { const n = i * 2; idx.push(n, n + 1, n + 2, n + 1, n + 3, n + 2); }
    t.setIndex(idx);
    this.tail = new THREE.Mesh(t, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, uniforms: { color: { value: new THREE.Color('#fff0c8') }, power: { value: 0.6 } }, vertexShader: 'attribute float k; varying float vK; void main(){ vK = k; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }', fragmentShader: 'uniform vec3 color; uniform float power; varying float vK; void main(){ gl_FragColor = vec4(color * vK * vK * power, 1.0); }' }));
    this.tail.frustumCulled = false; this.tail.visible = false;
    scene.add(this.tail);
    this.rockets = [];
  }
  burst(kind, x, y, z, { scale = 1, color, dir } = {}) {
    const k = KINDS[kind], c = new THREE.Color(), n = Math.round(k.n * Math.min(1.6, scale));
    for (let i = 0; i < n; i++) {
      const b = this.bits[this.next = (this.next + 1) % MAX], a = Math.random() * 6.283, e = kind === 'firework' ? Math.acos(Math.random() * 2 - 1) : Math.random() * 1.57, s = k.speed * (kind === 'firework' ? 0.85 + Math.random() * 0.15 : 0.3 + Math.random() * 0.7);
      b.at.set(x, y, z); b.v.set(Math.cos(a) * Math.sin(e) * s, (kind === 'firework' ? Math.cos(e) * s : Math.random() * k.up), Math.sin(a) * Math.sin(e) * s);
      if (dir) b.v.addScaledVector(dir, k.speed * 0.8);
      b.life = b.full = k.life * (0.6 + Math.random() * 0.4); b.k = k; b.size = k.size * scale ** 0.5 * (0.7 + Math.random() * 0.6);
      c.set(color ?? k.color?.[Math.floor(Math.random() * k.color.length)] ?? '#ffd257'); b.c = [c.r, c.g, c.b];
    }
  }
  fireworks(colors, n = 7) { for (let i = 0; i < n; i++) this.rockets.push({ t: 0.2 + i * 0.32 + Math.random() * 0.2, x: (Math.random() - 0.5) * 260, y: 105 + Math.random() * 75, z: -390 - Math.random() * 60, c: colors[i % colors.length] }); }
  show(on) { this.ball.visible = on; if (!on) this.tail.visible = this.spot.visible = this.ring.visible = false; }
  // Puts the ball somewhere new without drawing a streak from the last place.
  drop(p) { this.ball.position.copy(p); this.past.forEach((q) => q.copy(p)); }
  update(dt, camera, scale, onRocket) {
    const { position: P, tint: T, size: S, glow: G } = this.geo.attributes;
    this.mat.uniforms.uScale.value = scale;
    for (let i = this.rockets.length - 1; i >= 0; i--) { const r = this.rockets[i]; if ((r.t -= dt) <= 0) { this.burst('firework', r.x, r.y, r.z, { color: r.c }); onRocket?.(); this.rockets.splice(i, 1); } }
    this.bits.forEach((b, i) => {
      if (b.life <= 0) { S.array[i] = 0; return; }
      b.life -= dt;
      b.v.multiplyScalar(Math.exp(-dt * b.k.drag)); b.v.y -= b.k.fall * dt; b.at.addScaledVector(b.v, dt);
      if (b.at.y < 0.05) { b.at.y = 0.05; b.v.y *= -0.3; }
      const q = Math.max(0, b.life / b.full);
      P.setXYZ(i, b.at.x, b.at.y, b.at.z); T.setXYZW(i, ...b.c, b.k.alpha * Math.min(1, q * 1.6)); G.array[i] = b.k.glow; S.array[i] = Math.max(0.05, b.size * (1 + b.k.grow * (1 - q)));
    });
    for (const a of [P, T, S, G]) a.needsUpdate = true;
    if (!this.ball.visible) return;
    const b = this.ball, far = b.position.distanceTo(camera.position);
    b.scale.setScalar(Math.max(1, (far * Math.tan((camera.fov * Math.PI) / 360)) / 24)); // never too small to follow
    b.rotation.x += dt * 22; b.rotation.y += dt * 7;
    this.past.pop(); this.past.unshift(b.position.clone());
    const A = this.tailGeo.attributes.position, side = V(), way = V(), wide = 0.22 * b.scale.x;
    for (let i = 0; i < TRAIL; i++) {
      const p = this.past[i]; way.copy(this.past[Math.max(0, i - 1)]).sub(this.past[Math.min(TRAIL - 1, i + 1)]);
      side.copy(camera.position).sub(p).cross(way); if (side.lengthSq() < 1e-8) side.set(0, 0, 0); else side.normalize().multiplyScalar(wide * (1 - i / TRAIL));
      A.setXYZ(i * 2, p.x + side.x, p.y + side.y, p.z + side.z); A.setXYZ(i * 2 + 1, p.x - side.x, p.y - side.y, p.z - side.z);
    }
    A.needsUpdate = true; this.tail.visible = true;
    this.spot.visible = true; this.spot.position.set(b.position.x, 0.09, b.position.z); this.spot.scale.setScalar(b.scale.x * (1 + b.position.y * 0.02)); this.spot.material.opacity = 0.65 / (1 + b.position.y * 0.02);
  }
}
