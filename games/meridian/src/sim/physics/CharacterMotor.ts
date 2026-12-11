// The hero's body mover: slides along walls, walks up steps, sticks to slopes and stands on ground.
//
// Plain words: every tick the game says "I want to move this fast in this direction". The motor
// looks at everything close to the hero's body (walls, floors, ramps), turns each one into an
// invisible "fence" she can't cross, and then finds how far she can go before touching a fence.
// When she touches one she doesn't stop dead: the part of her movement that points into the fence
// is removed and she keeps sliding along it. Corners (two fences at once) slide along the crease.
// Slopes that are too steep count as walls, small steps are climbed automatically, and when she
// walks down a slope or stairs she is held to the ground instead of bouncing into the air.
//
// This is a TypeScript port of Jolt Physics' CharacterVirtual (MIT, © Jorrit Rouwe,
// https://github.com/jrouwe/JoltPhysics, Jolt/Physics/Character/CharacterVirtual.cpp). The function
// and setting names follow Jolt's so the two can be read side by side:
//   GetContactsAtPosition → getContacts      DetermineConstraints → determineConstraints
//   SolveConstraints      → solveConstraints MoveShape            → moveShape
//   UpdateSupportingContact → updateSupport  CancelVelocityTowardsSteepSlopes → cancelTowardsSteep
//   StickToFloor → stickToFloor   WalkStairs → walkStairs   ExtendedUpdate → extendedUpdate
// Left out: pushing dynamic bodies (Meridian has none; crates are pushed by their own mode) and
// character-vs-character contacts.

import { type V3, add, dot, len, scale, sub, v3 } from "../math";
import type { RuntimeBox, RuntimeCrate, World } from "../world/World";
import type { RampDef } from "../world/types";
import type { Heightfield } from "../world/Heightfield";
import { type Capsule, type ShapeContact, capsuleBox, capsuleRamp, capsuleTerrain, sweepCapsule } from "./Shapes";

export type GroundState = "onGround" | "onSteepGround" | "notSupported" | "inAir";

export interface MotorContact extends ShapeContact {
  /** How fast the touched surface moves (moving platforms). */
  velocity: V3;
  box?: RuntimeBox | RuntimeCrate;
  ramp?: RampDef;
  terrain?: boolean;
  /** The hero actually touched it this update (Jolt's mHadCollision). */
  hadCollision: boolean;
}

interface Constraint {
  contact: MotorContact;
  /** Velocity the plane moves with (surface velocity plus push-out for overlaps). */
  velocity: V3;
  /** Plane in "displacement space": signedDistance(d) = n·d + c. */
  n: V3;
  c: number;
  steep: boolean;
  toi: number;
  proj: number;
}

export interface MotorSettings {
  /** How far the body tries to stay from walls and floors (Jolt mCharacterPadding). */
  padding: number;
  /** How far outside the body to look for contacts (Jolt mPredictiveContactDistance). */
  predictive: number;
  /** Steepest slope (radians) that counts as ground (Jolt mMaxSlopeAngle). */
  maxSlope: number;
  /** Share of an overlap pushed out per update (Jolt mPenetrationRecoverySpeed). */
  penetrationRecovery: number;
  maxCollisionIterations: number;
  maxConstraintIterations: number;
  minTimeRemaining: number;
  /** Contacts closer than this count as touching (Jolt mCollisionTolerance). */
  collisionTolerance: number;
  /** How far down to look for the floor when walking off a slope or stair (Jolt mStickToFloorStepDown). */
  stickDown: number;
  /** Highest step climbed automatically (Jolt mWalkStairsStepUp). */
  stairsUp: number;
  stairsMinForward: number;
  stairsForwardTest: number;
  stairsCosAngleForwardContact: number;
}

export const MOTOR_DEFAULTS: MotorSettings = {
  padding: 0.02,
  predictive: 0.1,
  maxSlope: (50 * Math.PI) / 180,
  penetrationRecovery: 0.5,
  maxCollisionIterations: 5,
  maxConstraintIterations: 15,
  minTimeRemaining: 1e-4,
  collisionTolerance: 0.01,
  stickDown: 0.4,
  stairsUp: 0.4,
  stairsMinForward: 0.02,
  stairsForwardTest: 0.15,
  stairsCosAngleForwardContact: Math.cos((75 * Math.PI) / 180),
};

export interface MotorWorld {
  world: World;
  /** Velocity of each moving platform group this tick (m/s). */
  groupVelocity?: Map<string, V3>;
}

export interface UpdateOptions {
  /** Hold to the floor when walking off a slope or stair (only while on the ground). */
  stickToFloor: boolean;
  /** Climb small steps automatically (only while on the ground). */
  walkStairs: boolean;
}

const UP = v3(0, 1, 0);
/** Share of the padding the sweeps leave as slack (see CharacterMotor.sweep). */
const SWEEP_SLACK = 0.5;

export class CharacterMotor {
  groundState: GroundState = "inAir";
  groundNormal: V3 = v3();
  /** How fast the ground under the hero moves (a moving platform), m/s. */
  groundVelocity: V3 = v3();
  groundContact: MotorContact | null = null;
  /** Contacts around the hero after the last update. */
  contacts: MotorContact[] = [];
  private cosMaxSlope: number;
  // The geometry near the hero for the current update (the broad phase).
  private near: Array<RuntimeBox | RuntimeCrate> = [];
  private ramps: RampDef[] = [];
  private terrain: Heightfield | null = null;
  private groupVel: Map<string, V3> | undefined;

  constructor(
    public radius: number,
    public height: number,
    readonly s: MotorSettings = MOTOR_DEFAULTS,
  ) {
    this.cosMaxSlope = Math.cos(s.maxSlope);
  }

  get supported(): boolean {
    return this.groundState === "onGround" || this.groundState === "onSteepGround";
  }

  isSlopeTooSteep(n: V3): boolean {
    return n.y < this.cosMaxSlope;
  }

  private capsule(pos: V3): Capsule {
    return { x: pos.x, z: pos.z, foot: pos.y + this.s.padding, radius: this.radius, height: this.height };
  }

  /** Gathers the boxes, ramps and terrain near a stretch of movement. */
  private gather(mw: MotorWorld, pos: V3, disp: V3): void {
    const min = v3(Math.min(pos.x, pos.x + disp.x) - this.radius, Math.min(pos.y, pos.y + disp.y), Math.min(pos.z, pos.z + disp.z) - this.radius);
    const max = v3(Math.max(pos.x, pos.x + disp.x) + this.radius, Math.max(pos.y, pos.y + disp.y) + this.height, Math.max(pos.z, pos.z + disp.z) + this.radius);
    const pad = this.s.predictive + this.s.padding + Math.max(this.s.stairsUp, this.s.stickDown) + this.s.stairsForwardTest + 0.1;
    this.near = mw.world.solidsNear(min, max, pad);
    this.ramps = mw.world.data.ramps;
    this.terrain = mw.world.data.terrainCollision ? mw.world.heightfield : null;
    this.groupVel = mw.groupVelocity;
  }

  private surfaceVelocity(b?: RuntimeBox | RuntimeCrate): V3 {
    const g = b && "group" in b ? (b as RuntimeBox).group : undefined;
    return (g && this.groupVel?.get(g)) || v3();
  }

  /** Jolt GetContactsAtPosition: every surface within padding + predictive distance. */
  getContacts(pos: V3): MotorContact[] {
    const cap = this.capsule(pos);
    const limit = this.s.predictive;
    const out: MotorContact[] = [];
    const push = (sc: ShapeContact | null, extra: Partial<MotorContact>) => {
      if (!sc) return;
      // Like Jolt, the solver keeps the body `padding` away, so distances are measured from there.
      // (The capsule is lifted by `padding` too, so her feet end up exactly on the floor.)
      const distance = sc.distance - this.s.padding;
      if (distance >= limit) return;
      out.push({ ...sc, distance, velocity: v3(), hadCollision: false, ...extra });
    };
    for (const b of this.near) push(capsuleBox(cap, b), { box: b, velocity: this.surfaceVelocity(b) });
    for (const r of this.ramps) push(capsuleRamp(cap, r), { ramp: r });
    if (this.terrain) push(capsuleTerrain(cap, this.terrain), { terrain: true });
    return out;
  }

  /** Jolt DetermineConstraints: a plane per contact, plus a vertical one for steep slopes. */
  private determineConstraints(contacts: MotorContact[], dt: number): Constraint[] {
    const out: Constraint[] = [];
    for (const c of contacts) {
      let vel = c.velocity;
      // Overlapping: the plane moves out at the recovery speed, pushing the hero out smoothly.
      if (c.distance < 0) vel = sub(vel, scale(c.normal, (c.distance * this.s.penetrationRecovery) / dt));
      const con: Constraint = { contact: c, velocity: vel, n: c.normal, c: c.distance, steep: false, toi: 0, proj: 0 };
      out.push(con);
      if (this.isSlopeTooSteep(c.surface)) {
        const d = dot(c.normal, UP);
        if (d > 1e-3) {
          // A slope too steep to walk up also gets a vertical wall, so she can't climb it.
          con.steep = true;
          const h = v3(c.normal.x, 0, c.normal.z);
          const hl = len(h);
          const n = scale(h, 1 / hl);
          out.push({ contact: c, velocity: scale(n, dot(c.velocity, n)), n, c: c.distance / dot(n, c.normal), steep: false, toi: 0, proj: 0 });
        }
      }
    }
    return out;
  }

  /**
   * Jolt SolveConstraints: moves along `velocity` for `time`, stopping at the first plane it would
   * cross, removing the velocity into that plane, and repeating. Returns the displacement and the
   * time actually simulated.
   */
  private solveConstraints(velocity: V3, time: number, constraints: Constraint[]): { disp: V3; simulated: number } {
    let disp = v3();
    let simulated = 0;
    if (constraints.length === 0) return { disp: scale(velocity, time), simulated: time };
    let vel = velocity;
    let lastVel = velocity;
    const previous: Constraint[] = [];
    for (let iter = 0; iter < this.s.maxConstraintIterations; iter++) {
      // Time of impact for every plane.
      for (const c of constraints) {
        c.proj = dot(c.n, sub(c.velocity, vel));
        if (c.proj < 1e-6) c.toi = Infinity;
        else {
          const d = dot(c.n, disp) + c.c;
          c.toi = d - c.proj * time > -1e-4 ? Infinity : Math.max(0, d / c.proj);
        }
      }
      const sorted = [...constraints].sort((a, b) => {
        if (a.toi <= 0 && b.toi <= 0) return b.proj - a.proj;
        return a.toi - b.toi;
      });
      const first = sorted[0];
      if (!first || first.toi >= time) {
        disp = add(disp, scale(vel, time));
        simulated += time;
        return { disp, simulated };
      }
      first.contact.hadCollision = true;
      // Move to the contact.
      disp = add(disp, scale(vel, first.toi));
      time -= first.toi;
      simulated += first.toi;
      if (time < this.s.minTimeRemaining) return { disp, simulated };
      if (first.toi > 1e-4) previous.length = 0;
      const n = first.n;
      // Hitting a steep slope: first remove velocity into the slope's vertical wall so she doesn't
      // creep up it.
      if (first.steep) {
        const vn = v3(n.x, 0, n.z);
        const vnl2 = dot(vn, vn);
        const rel = sub(vel, first.velocity);
        vel = sub(vel, scale(vn, Math.min(0, dot(rel, vn)) / vnl2));
      }
      // Cancel the velocity into this plane.
      const rel = sub(vel, first.velocity);
      let next = sub(vel, scale(n, dot(rel, n)));
      // Of the planes touched before without moving, find the one this new direction breaks most.
      let worst = 0;
      let other: Constraint | null = null;
      for (const p of previous) {
        if (p === first) continue;
        const on = p.n;
        const pen = dot(sub(p.velocity, next), on);
        if (pen > worst) {
          const nd = dot(on, n);
          if (nd < 0.984 && nd > -0.984) {
            worst = pen;
            other = p;
          }
        }
        first.velocity = sub(first.velocity, scale(on, Math.min(0, dot(first.velocity, on))));
        p.velocity = sub(p.velocity, scale(n, Math.min(0, dot(p.velocity, n))));
      }
      if (other) {
        // Two planes at once: slide along the crease where they meet.
        const cr = v3(n.y * other.n.z - n.z * other.n.y, n.z * other.n.x - n.x * other.n.z, n.x * other.n.y - n.y * other.n.x);
        const cl = len(cr);
        if (cl > 1e-9) {
          const slide = scale(cr, 1 / cl);
          const along = scale(slide, dot(next, slide));
          const perp = sub(first.velocity, scale(slide, dot(first.velocity, slide)));
          const operp = sub(other.velocity, scale(slide, dot(other.velocity, slide)));
          next = add(add(along, perp), operp);
        }
      }
      vel = next;
      previous.push(first);
      if (first.proj < 1e-8 && dot(vel, vel) < 1e-8) return { disp, simulated };
      if (dot(first.velocity, first.velocity) > 1e-16) lastVel = first.velocity;
      else if (dot(vel, lastVel) < 0) return { disp, simulated };
    }
    return { disp, simulated };
  }

  /** Jolt MoveShape: up to a few rounds of contacts → planes → solve → check with a sweep. */
  moveShape(pos: V3, velocity: V3, dt: number, storeContacts = true): V3 {
    let p = { ...pos };
    let remaining = dt;
    for (let it = 0; it < this.s.maxCollisionIterations && remaining >= this.s.minTimeRemaining; it++) {
      const contacts = this.getContacts(p);
      const constraints = this.determineConstraints(contacts, dt);
      let { disp, simulated } = this.solveConstraints(velocity, remaining, constraints);
      if (storeContacts) this.contacts = contacts;
      // Make sure the path is really clear (thin things the contacts didn't see yet).
      const hit = this.sweep(p, disp);
      if (hit) {
        disp = scale(disp, hit.fraction);
        simulated *= hit.fraction;
      }
      p = add(p, disp);
      remaining -= simulated;
      if (dot(disp, disp) < 1e-8) break;
    }
    return p;
  }

  /**
   * Sweeps the body. The swept shape is the padded body shrunk by half the padding, so sliding along
   * a wall the solver keeps her `padding` from never counts as a hit. Downward placements add that
   * half back (see `SWEEP_SLACK`).
   */
  private sweep(pos: V3, disp: V3) {
    const m = this.s.padding * SWEEP_SLACK;
    const cap: Capsule = { x: pos.x, z: pos.z, foot: pos.y + m, radius: this.radius + this.s.padding - m, height: this.height + 2 * (this.s.padding - m) };
    return sweepCapsule(cap, disp, this.near, this.ramps, this.terrain);
  }

  /** Puts the feet back on a floor found by a downward sweep. */
  private landed(p: V3): V3 {
    return { x: p.x, y: p.y + this.s.padding * SWEEP_SLACK, z: p.z };
  }

  /** Jolt UpdateSupportingContact: works out what she stands on, from contacts at `pos`. */
  private updateSupport(pos: V3, velocity: V3, skipVelocityCheck = false): void {
    const contacts = this.getContacts(pos);
    for (const c of contacts) {
      // Normally a surface she is moving away from doesn't count. Right after we placed her on the
      // floor ourselves (stick to floor, stairs) it does: running down a ramp always "moves away".
      if (c.distance < this.s.collisionTolerance && (skipVelocityCheck || dot(c.surface, sub(velocity, c.velocity)) <= 1e-4)) c.hadCollision = true;
    }
    this.contacts = contacts;
    // Only things below the bottom of the body can hold her up.
    const supportY = pos.y + this.s.padding + this.radius + 1e-4;
    let supported = 0;
    let sliding = 0;
    let avgN = v3();
    let avgV = v3();
    let nAvg = 0;
    let best: MotorContact | null = null;
    let bestCos = -Infinity;
    let deepest: MotorContact | null = null;
    for (const c of contacts) {
      if (!c.hadCollision) continue;
      if (!deepest || c.distance < deepest.distance) deepest = c;
      if (c.point.y > supportY) continue;
      const cos = c.surface.y;
      if (cos > bestCos) {
        best = c;
        bestCos = cos;
      }
      if (cos >= this.cosMaxSlope) supported++;
      else sliding++;
      if (cos >= 0.08) {
        avgN = add(avgN, c.surface);
        avgV = add(avgV, c.velocity);
        nAvg++;
      }
    }
    const bestContact = best ?? deepest;
    if (nAvg > 0) {
      const l = len(avgN);
      this.groundNormal = scale(avgN, 1 / l);
      this.groundVelocity = scale(avgV, 1 / nAvg);
    } else if (bestContact) {
      this.groundNormal = bestContact.surface;
      this.groundVelocity = bestContact.velocity;
    } else {
      this.groundNormal = v3();
      this.groundVelocity = v3();
    }
    this.groundContact = bestContact;
    if (supported > 0) this.groundState = "onGround";
    else if (sliding > 0) this.groundState = "onSteepGround";
    else this.groundState = bestContact ? "notSupported" : "inAir";
  }

  /** Jolt CancelVelocityTowardsSteepSlopes: don't push into slopes too steep to climb. */
  cancelTowardsSteep(desired: V3): V3 {
    if (this.groundState === "onGround" || this.groundState === "inAir") return desired;
    let v = desired;
    for (const c of this.contacts) {
      if (!c.hadCollision || !this.isSlopeTooSteep(c.surface)) continue;
      const n = v3(c.normal.x, 0, c.normal.z);
      const l2 = dot(n, n);
      if (l2 > 1e-12) {
        const d = dot(n, v);
        if (d < 0) v = sub(v, scale(n, d / l2));
      }
    }
    return v;
  }

  /** Jolt StickToFloor: look down a little and, if there's floor, put her on it. */
  stickToFloor(pos: V3, stepDown: number): V3 | null {
    const down = v3(0, -stepDown, 0);
    const hit = this.sweep(pos, down);
    if (!hit || this.isSlopeTooSteep(hit.surface)) return null;
    return this.landed(add(pos, scale(down, hit.fraction)));
  }

  /** Jolt CanWalkStairs: on the ground and pushing into something too steep to walk up. */
  private canWalkStairs(velocity: V3): boolean {
    if (!this.supported) return false;
    const h = v3(velocity.x, 0, velocity.z);
    if (dot(h, h) < 1e-12) return false;
    return this.contacts.some((c) => c.hadCollision && dot(c.surface, sub(h, c.velocity)) < 0 && this.isSlopeTooSteep(c.surface));
  }

  /**
   * Jolt WalkStairs: lift up by a step, move forward, then come back down onto the step. Cancelled
   * if there's no room, no progress, nothing to land on, or the landing is too steep.
   */
  walkStairs(pos: V3, dt: number, stepForward: V3, stepForwardTest: V3): V3 | null {
    let up = v3(0, this.s.stairsUp, 0);
    const upHit = this.sweep(pos, up);
    if (upHit) {
      if (upHit.fraction < 1e-6) return null;
      up = scale(up, upHit.fraction);
    }
    const upPos = add(pos, up);
    const charVel = scale(stepForward, 1 / dt);
    const steepNormals = this.contacts.filter((c) => c.hadCollision && dot(c.surface, sub(charVel, c.velocity)) < 0 && this.isSlopeTooSteep(c.surface)).map((c) => c.surface);
    if (steepNormals.length === 0) return null;
    const newPos = this.moveShape(upPos, charVel, dt, false);
    const moved = sub(newPos, upPos);
    const movedSq = dot(moved, moved);
    if (movedSq < 1e-8) return null;
    // Did we actually move toward a step, or just slide along it?
    const fl = len(stepForward);
    const fwd = scale(stepForward, 1 / fl);
    const progress = steepNormals.some((n) => {
      let d = v3(-n.x, 0, -n.z);
      const dl = len(d);
      if (dl < 1e-6) return false;
      d = scale(d, 1 / dl);
      return dot(d, fwd) > 0.707107 && dot(d, moved) > 0.05 * fl;
    });
    if (!progress) return null;
    const down = v3(0, -up.y, 0);
    const downHit = this.sweep(newPos, down);
    if (!downHit) return null;
    const finalPos = this.landed(add(newPos, scale(down, downHit.fraction)));
    let surface = downHit.surface;
    if (this.isSlopeTooSteep(surface)) {
      // Maybe we landed on the very edge: test a little further forward for flat floor.
      if (dot(stepForwardTest, stepForwardTest) < 1e-12) return null;
      const testPos = this.moveShape(upPos, scale(stepForwardTest, 1 / dt), dt, false);
      const tm = sub(testPos, upPos);
      if (dot(tm, tm) <= movedSq + 1e-8) return null;
      const testHit = this.sweep(testPos, down);
      if (!testHit || this.isSlopeTooSteep(testHit.surface)) return null;
      surface = testHit.surface;
    }
    // No height gained: pointless.
    if (dot(sub(finalPos, pos), surface) < 1e-4) return null;
    return finalPos;
  }

  /**
   * Jolt ExtendedUpdate: move, then stick to the floor if we just walked off it, then try stairs if
   * something stopped us. Returns the new position; ground state and contacts are updated.
   */
  extendedUpdate(mw: MotorWorld, pos: V3, desiredVelocity: V3, dt: number, opts: UpdateOptions): V3 {
    this.gather(mw, pos, scale(desiredVelocity, dt));
    const velocity = this.cancelTowardsSteep(desiredVelocity);
    const oldPos = pos;
    let groundToAir = this.supported;
    let p = this.moveShape(pos, velocity, dt);
    this.updateSupport(p, velocity);
    if (this.supported) groundToAir = false;
    // Walked off a slope or stair while not going up: hold her to the floor.
    // (Like Jolt, this checks the speed she asked for, not how far she moved: being nudged up out of
    // an edge by a centimetre must not count as jumping.)
    if (groundToAir && opts.stickToFloor && velocity.y <= 1e-6) {
      const stuck = this.stickToFloor(p, this.s.stickDown);
      if (stuck) {
        p = stuck;
        this.updateSupport(p, velocity, true);
      }
    }
    // Standing a hair above the floor (after a climb or a step): settle onto it. Jolt does this by
    // adding gravity every update; doing it directly keeps her from creeping down ramps.
    const g = this.groundContact;
    if (opts.stickToFloor && this.groundState === "onGround" && g && g.distance > 1e-4 && g.distance < this.s.collisionTolerance * 2) {
      p = { x: p.x, y: p.y - g.distance / Math.max(0.5, g.normal.y), z: p.z };
      this.updateSupport(p, velocity, true);
    }
    if (opts.walkStairs) {
      const want = v3(desiredVelocity.x * dt, 0, desiredVelocity.z * dt);
      const wantLen = len(want);
      if (wantLen > 0) {
        const fwd = scale(want, 1 / wantLen);
        const got = Math.max(0, dot(v3(p.x - oldPos.x, 0, p.z - oldPos.z), fwd));
        if (got + 1e-4 < wantLen && this.canWalkStairs(desiredVelocity)) {
          // Step toward the contact that blocks us most, so stairs work at an angle too.
          let dir = fwd;
          let maxDot = this.s.stairsCosAngleForwardContact;
          for (const c of this.contacts) {
            if (!c.hadCollision || dot(c.surface, sub(desiredVelocity, c.velocity)) >= 0 || !this.isSlopeTooSteep(c.surface)) continue;
            let t = v3(-c.surface.x, 0, -c.surface.z);
            const tl = len(t);
            if (tl < 1e-6) continue;
            t = scale(t, 1 / tl);
            const d = dot(t, fwd);
            if (d > maxDot) {
              dir = t;
              maxDot = d;
            }
          }
          const stepped = this.walkStairs(p, dt, scale(dir, Math.max(this.s.stairsMinForward, wantLen - got)), scale(dir, this.s.stairsForwardTest));
          if (stepped) {
            p = stepped;
            this.updateSupport(p, velocity, true);
            this.groundState = "onGround";
          }
        }
      }
    }
    return p;
  }
}
