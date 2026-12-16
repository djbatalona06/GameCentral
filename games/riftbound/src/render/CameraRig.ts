import * as THREE from "three";
import { angleDiff, clamp, damp } from "../sim/rng";
import { heightAt } from "../sim/terrain";

// One camera that blends between third person and first person. Using a single camera (rather
// than swapping two) means switching views is a smooth glide, never a cut, and switching
// characters just moves the point the camera orbits.

export type CamMode = "third" | "first";

export interface CamTarget {
  x: number;
  y: number;
  z: number;
  facing: number;
  /** Height of the character (third person orbit point). */
  height: number;
  /** Eye height (first person). */
  eye: number;
  moving: boolean;
}

const BLEND_TIME = 0.35;
const MIN_DIST = 2.6;
const MAX_DIST = 14;

export class CameraRig {
  readonly camera: THREE.PerspectiveCamera;
  mode: CamMode = "third";
  /** 0 = third person, 1 = first person. */
  blend = 0;
  yaw = Math.PI;
  pitch = 0.42;
  zoom = 7;
  sensitivity = 1;
  invertY = false;
  autoFollow = true;
  reducedMotion = false;
  private dist = 7;
  private pivot = new THREE.Vector3();
  private sinceLook = 99;
  private started = false;
  private shake = 0;

  constructor(aspect: number) {
    this.camera = new THREE.PerspectiveCamera(55, aspect, 0.08, 520);
  }

  toggle() {
    this.mode = this.mode === "third" ? "first" : "third";
  }

  look(dx: number, dy: number) {
    if (dx === 0 && dy === 0) return;
    const s = 0.0042 * this.sensitivity;
    this.yaw -= dx * s;
    this.pitch += dy * s * (this.invertY ? -1 : 1);
    this.sinceLook = 0;
  }

  zoomBy(delta: number) {
    if (this.mode === "first" && delta < 0) return;
    if (this.mode === "first" && delta > 0) {
      // Zooming out from first person goes back to third person.
      this.mode = "third";
      return;
    }
    this.zoom = clamp(this.zoom + delta, MIN_DIST, MAX_DIST);
    // Pinching all the way in drops into first person.
    if (delta < 0 && this.zoom <= MIN_DIST + 0.01) this.mode = "first";
  }

  kick(amount: number) {
    if (!this.reducedMotion) this.shake = Math.max(this.shake, amount);
  }

  /** Horizontal forward and right vectors for turning stick input into world movement. */
  basis(): { fx: number; fz: number; rx: number; rz: number } {
    const fx = -Math.sin(this.yaw);
    const fz = -Math.cos(this.yaw);
    return { fx, fz, rx: -fz, rz: fx };
  }

  update(dt: number, t: CamTarget) {
    this.sinceLook += dt;
    const want = this.mode === "first" ? 1 : 0;
    this.blend = this.reducedMotion ? want : clamp(this.blend + (want ? dt : -dt) / BLEND_TIME, 0, 1);
    const e = this.blend * this.blend * (3 - 2 * this.blend);

    const py = t.y + t.height * 0.85 * (1 - e) + t.eye * e;
    if (!this.started) {
      this.pivot.set(t.x, py, t.z);
      this.yaw = t.facing + Math.PI;
      this.started = true;
    }
    // Follow quickly; a character switch becomes a short glide.
    const sharp = this.reducedMotion ? 40 : 12;
    this.pivot.x = damp(this.pivot.x, t.x, sharp, dt);
    this.pivot.y = damp(this.pivot.y, py, sharp, dt);
    this.pivot.z = damp(this.pivot.z, t.z, sharp, dt);

    // Third person drifts back behind the character when you run and leave the camera alone.
    if (this.autoFollow && t.moving && this.mode === "third" && this.sinceLook > 1.4) {
      const behind = t.facing + Math.PI;
      this.yaw += angleDiff(this.yaw, behind) * (1 - Math.exp(-0.9 * dt));
    }

    this.pitch = clamp(this.pitch, -0.35 - e * 0.9, 1.25 - e * 0.1);
    const target = this.zoom * (1 - e);
    const dir = new THREE.Vector3(Math.sin(this.yaw) * Math.cos(this.pitch), Math.sin(this.pitch), Math.cos(this.yaw) * Math.cos(this.pitch));

    // Keep the camera out of hills: walk along the line and stop before the ground.
    let allowed = target;
    for (let i = 1; i <= 14; i++) {
      const d = (target * i) / 14;
      const px = this.pivot.x + dir.x * d;
      const pyy = this.pivot.y + dir.y * d;
      const pz = this.pivot.z + dir.z * d;
      if (pyy < heightAt(px, pz) + 0.45) {
        allowed = Math.max(0, d - target / 14);
        break;
      }
    }
    this.dist = allowed < this.dist ? allowed : damp(this.dist, allowed, 4, dt);

    const cam = this.camera;
    cam.position.copy(this.pivot).addScaledVector(dir, this.dist);
    const ground = heightAt(cam.position.x, cam.position.z) + 0.3;
    if (cam.position.y < ground) cam.position.y = ground;
    if (this.shake > 0) {
      cam.position.x += (Math.random() - 0.5) * this.shake;
      cam.position.y += (Math.random() - 0.5) * this.shake;
      this.shake = Math.max(0, this.shake - dt * 1.5);
    }
    const look = this.pivot.clone().addScaledVector(dir, -1);
    cam.lookAt(look);
    const fov = 55 + 17 * e;
    if (Math.abs(cam.fov - fov) > 0.01) {
      cam.fov = fov;
      cam.updateProjectionMatrix();
    }
  }

  /** Hide the controlled character's own body when the camera is inside it. */
  get hideActive(): boolean {
    return this.blend > 0.6 || this.dist < 0.9;
  }
}
