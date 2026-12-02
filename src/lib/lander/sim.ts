/** Lunar-style rocket. Continuous guidance, discrete action labels, real shaping reward. */

export const FIXED_DT = 1 / 60;
export const TIME_SCALE = 1.2;
export const GRAV = 3.2;
export const MAIN_ACC = 7.1;
export const PAD_LIMIT = 16;
export const SUCCESS_RADIUS = 2.35;

export type EpisodeStyle = 0 | 1 | 2 | 3;
export type ActionName = "IDLE" | "LEFT" | "MAIN" | "RIGHT";
export type Outcome = "flying" | "landed" | "tipped" | "missed" | "timeout";

export interface Pad {
  x: number;
  z: number;
}

export interface Body {
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  pitch: number;
  roll: number;
  vp: number;
  vr: number;
  legL: 0 | 1;
  legR: 0 | 1;
  t: number;
  done: boolean;
  success: boolean;
  crashed: boolean;
  outcome: Outcome;
}

export interface Control {
  throttle: number;
  torqueP: number;
  torqueR: number;
}

export interface Potential {
  dist: number;
  speed: number;
  tilt: number;
  legs: number;
  total: number;
}

export interface RewardParts {
  closer: number;
  slower: number;
  upright: number;
  legs: number;
  fuel: number;
  terminal: number;
  total: number;
}

export const ATTEMPT_META: { name: string; detail: string }[] = [
  { name: "Random policy", detail: "No shaping yet. It just burns and tumbles." },
  { name: "Unstable gains", detail: "It aims at the pad, then over-corrects and tips." },
  { name: "Offset target", detail: "Shaping pulls it down, but the target is beside the pad." },
  { name: "Solved policy", detail: "Potential-based reward. Fuel costs. Land on the mark." },
];

const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v));

export function clampPad(x: number, z: number): Pad {
  return {
    x: clamp(x, -PAD_LIMIT, PAD_LIMIT),
    z: clamp(z, -PAD_LIMIT, PAD_LIMIT),
  };
}

export function spawn(pad: Pad, episode: EpisodeStyle): Body {
  const dist = episode === 0 ? 11.5 : 13.5;
  const ang = 0.22;
  const x = pad.x + Math.sin(ang) * dist;
  const z = pad.z + Math.cos(ang) * dist;
  const dx = pad.x - x;
  const dz = pad.z - z;
  const d = Math.hypot(dx, dz) || 1;
  return {
    x,
    y: episode === 0 ? 12.5 : 15.2,
    z,
    vx: (dx / d) * (episode === 0 ? 0.4 : 1.15),
    vy: episode === 0 ? 0.6 : 0.15,
    vz: (dz / d) * (episode === 0 ? 0.4 : 1.15),
    pitch: episode === 0 ? 0.42 : 0.06,
    roll: episode === 0 ? -0.28 : -0.04,
    vp: episode === 0 ? 0.35 : 0,
    vr: episode === 0 ? -0.2 : 0,
    legL: 0,
    legR: 0,
    t: 0,
    done: false,
    success: false,
    crashed: false,
    outcome: "flying",
  };
}

export function potential(s: Body, pad: Pad): Potential {
  const dx = (s.x - pad.x) / 10;
  const dy = s.y / 10;
  const dz = (s.z - pad.z) / 10;
  const dist = Math.hypot(dx, dy, dz);
  const speed = Math.hypot(s.vx, s.vy, s.vz) / 5;
  const tilt = Math.hypot(s.pitch, s.roll);
  const legs = 10 * s.legL + 10 * s.legR;
  const total = -100 * dist - 100 * speed - 100 * tilt + legs;
  return { dist: -100 * dist, speed: -100 * speed, tilt: -100 * tilt, legs, total };
}

function touchLegs(s: Body) {
  const tilt = Math.hypot(s.pitch, s.roll);
  if (s.y < 0.7 && tilt < 0.55) {
    s.legL = s.roll < 0.45 ? 1 : 0;
    s.legR = s.roll > -0.45 ? 1 : 0;
  } else {
    s.legL = 0;
    s.legR = 0;
  }
}

export function expert(s: Body, target: Pad, brake = 1): Control {
  const dx = target.x - s.x;
  const dz = target.z - s.z;
  const dist = Math.hypot(dx, dz);
  const dir = dist < 1e-4 ? 0 : 1 / dist;
  const hSpeed = Math.hypot(s.vx, s.vz);
  const commit = dist < 1.45 && s.y < 2.4 && hSpeed < 1.7;

  if (commit) {
    const vyDes = s.y > 0.55 ? -0.85 : -0.45;
    const ay = (vyDes - s.vy) * 3.4;
    const ax = -s.vx * 2.6;
    const az = -s.vz * 2.6;
    const vert = Math.max(0.15, GRAV + ay);
    const desPitch = clamp(Math.atan2(ax, vert), -0.28, 0.28);
    const desRoll = clamp(Math.atan2(az, vert), -0.28, 0.28);
    return {
      throttle: clamp(vert / MAIN_ACC, 0, 1),
      torqueP: (desPitch - s.pitch) * 13 - s.vp * 8.5,
      torqueR: (desRoll - s.roll) * 13 - s.vr * 8.5,
    };
  }

  const yDes = 0.15 + dist * 0.5;
  const vMag = Math.min(4.6, 0.55 + dist * 0.34);
  const vxDes = dx * dir * vMag;
  const vzDes = dz * dir * vMag;
  const ay = (yDes - s.y) * 0.9 - s.vy * 1.55 * brake;
  const ax = (vxDes - s.vx) * 1.2;
  const az = (vzDes - s.vz) * 1.2;
  const vert = Math.max(0.4, GRAV + ay);
  const desPitch = clamp(Math.atan2(ax, vert), -0.58, 0.58);
  const desRoll = clamp(Math.atan2(az, vert), -0.58, 0.58);
  return {
    throttle: clamp(vert / MAIN_ACC, 0, 1),
    torqueP: (desPitch - s.pitch) * 8.4 - s.vp * 5.6,
    torqueR: (desRoll - s.roll) * 8.4 - s.vr * 5.6,
  };
}

export function controlFor(episode: EpisodeStyle, s: Body, pad: Pad): Control {
  if (episode === 0) {
    const pop = s.t < 0.85 ? 0.78 : 0;
    return {
      throttle: pop || 0.1 + 0.05 * Math.sin(s.t * 4.2),
      torqueP: Math.sin(s.t * 2.15) * 1.65 + 0.45,
      torqueR: Math.cos(s.t * 2.7) * 1.45,
    };
  }
  if (episode === 1) {
    const dist = Math.hypot(s.x - pad.x, s.z - pad.z);
    const c = expert(s, pad, 1);
    if (s.y < 7.2 && dist < 8) {
      return {
        throttle: 0.12,
        torqueP: 2.6,
        torqueR: -1.7,
      };
    }
    return { ...c, throttle: clamp(c.throttle * 0.92, 0, 1) };
  }
  if (episode === 2) {
    return expert(s, { x: pad.x + 5.6, z: pad.z - 3.1 }, 1);
  }
  return expert(s, pad, 1);
}

export function actionName(c: Control): ActionName {
  const sideP = Math.abs(c.torqueP);
  const sideR = Math.abs(c.torqueR);
  if (c.throttle > 0.22 && sideP < 0.7 && sideR < 0.7) return "MAIN";
  if (sideP >= sideR && sideP > 0.55) return c.torqueP > 0 ? "RIGHT" : "LEFT";
  if (sideR > 0.55) return c.torqueR > 0 ? "RIGHT" : "LEFT";
  if (c.throttle > 0.18) return "MAIN";
  return "IDLE";
}

export function integrate(s: Body, c: Control, dt: number) {
  const throttle = clamp(c.throttle, 0, 1);
  s.vp += c.torqueP * dt;
  s.vr += c.torqueR * dt;
  s.vp = clamp(s.vp, -3.2, 3.2);
  s.vr = clamp(s.vr, -3.2, 3.2);
  const damp = Math.exp(-1.35 * dt);
  s.vp *= damp;
  s.vr *= damp;
  s.pitch = clamp(s.pitch + s.vp * dt, -1.65, 1.65);
  s.roll = clamp(s.roll + s.vr * dt, -1.65, 1.65);

  const cp = Math.cos(s.pitch);
  const upx = Math.sin(s.pitch);
  const upy = cp * Math.cos(s.roll);
  const upz = cp * Math.sin(s.roll);
  const acc = MAIN_ACC * throttle;
  s.vx += upx * acc * dt;
  s.vy += upy * acc * dt;
  s.vz += upz * acc * dt;
  s.vy -= GRAV * dt;

  s.x += s.vx * dt;
  s.y += s.vy * dt;
  s.z += s.vz * dt;
  s.t += dt;
  touchLegs(s);

  if (s.y <= 0) {
    s.y = 0;
    s.done = true;
    s.vy = Math.min(0, s.vy);
  } else if (s.t > 16) {
    s.done = true;
    s.crashed = true;
    s.outcome = "timeout";
  }
}

export function settle(s: Body, pad: Pad) {
  if (s.outcome === "timeout") {
    s.crashed = true;
    s.success = false;
    s.legL = 0;
    s.legR = 0;
    return;
  }
  const dist = Math.hypot(s.x - pad.x, s.z - pad.z);
  const speed = Math.hypot(s.vx, s.vy, s.vz);
  const tilt = Math.hypot(s.pitch, s.roll);
  const gentle = speed < 1.65 && tilt < 0.22 && s.vy > -1.7;
  if (gentle && dist < SUCCESS_RADIUS) {
    s.success = true;
    s.crashed = false;
    s.outcome = "landed";
    s.x += clamp(pad.x - s.x, -0.45, 0.45) * 0.85;
    s.z += clamp(pad.z - s.z, -0.45, 0.45) * 0.85;
    s.vx = 0;
    s.vy = 0;
    s.vz = 0;
    s.vp = 0;
    s.vr = 0;
    s.pitch *= 0.12;
    s.roll *= 0.12;
    s.legL = 1;
    s.legR = 1;
    return;
  }
  s.success = false;
  s.crashed = true;
  s.vx *= 0.12;
  s.vz *= 0.12;
  s.vy = 0;
  if (gentle && dist >= SUCCESS_RADIUS) {
    s.outcome = "missed";
    s.legL = 1;
    s.legR = 1;
    return;
  }
  s.outcome = "tipped";
  s.pitch = clamp(s.pitch + Math.sign(s.pitch || 1) * 0.9, -1.5, 1.5);
  s.roll = clamp(s.roll * 0.35, -0.7, 0.7);
  s.legL = 0;
  s.legR = 0;
  s.y = 0.18;
}

export function rewardFrom(prev: Potential, next: Potential, c: Control, dt: number, terminal: number): RewardParts {
  const closer = next.dist - prev.dist;
  const slower = next.speed - prev.speed;
  const upright = next.tilt - prev.tilt;
  const legs = next.legs - prev.legs;
  const fuelMain = c.throttle > 0.45 ? -0.3 * dt * 50 : c.throttle > 0.12 ? -0.12 * dt * 50 : 0;
  const side = Math.abs(c.torqueP) + Math.abs(c.torqueR) > 0.65 ? -0.03 * dt * 50 : 0;
  const fuel = fuelMain + side;
  if (terminal !== 0) {
    return { closer: 0, slower: 0, upright: 0, legs: 0, fuel: 0, terminal, total: terminal };
  }
  const total = closer + slower + upright + legs + fuel;
  return { closer, slower, upright, legs, fuel, terminal: 0, total };
}

export interface FlightResult {
  success: boolean;
  crashed: boolean;
  outcome: Outcome;
  ret: number;
  steps: number;
  time: number;
  dist: number;
  end: { x: number; y: number; z: number; pitch: number; roll: number };
}

/** Headless curriculum check. Not used by the view. */
export function simulateEpisode(pad: Pad, episode: EpisodeStyle): FlightResult {
  const s = spawn(pad, episode);
  let prev = potential(s, pad);
  let ret = 0;
  let steps = 0;
  while (!s.done && steps < 2000) {
    const c = controlFor(episode, s, pad);
    integrate(s, c, FIXED_DT);
    steps += 1;
    if (s.done) {
      if (s.outcome !== "timeout") settle(s, pad);
      const terminal = s.success ? 100 : -100;
      ret += terminal;
    } else {
      const next = potential(s, pad);
      ret += rewardFrom(prev, next, c, FIXED_DT, 0).total;
      prev = next;
    }
  }
  return {
    success: s.success,
    crashed: s.crashed,
    outcome: s.outcome,
    ret,
    steps,
    time: s.t,
    dist: Math.hypot(s.x - pad.x, s.z - pad.z),
    end: { x: s.x, y: s.y, z: s.z, pitch: s.pitch, roll: s.roll },
  };
}

export function runCurriculum(pad: Pad = { x: 0, z: 0 }): FlightResult[] {
  return ([0, 1, 2, 3] as EpisodeStyle[]).map((ep) => simulateEpisode(pad, ep));
}
