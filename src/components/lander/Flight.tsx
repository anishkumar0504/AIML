import { useRef } from "react";
import { useFrame } from "@react-three/fiber";
import * as THREE from "three";
import { bridge } from "@/lib/lander/bridge";
import { playImpact, setEngine } from "@/lib/lander/audio";
import {
  FIXED_DT,
  TIME_SCALE,
  actionName,
  controlFor,
  integrate,
  potential,
  rewardFrom,
  settle,
  spawn,
  type Body,
  type Control,
  type EpisodeStyle,
  type Pad,
  type RewardParts,
} from "@/lib/lander/sim";
import { useLander, type Sample } from "@/lib/lander/store";

interface Run {
  key: string;
  body: Body;
  prev: ReturnType<typeof potential>;
  score: number;
  steps: number;
  fuel: number;
  ended: boolean;
  acc: number;
  hud: number;
  control: Control;
}

function observation(body: Body, pad: Pad): number[] {
  return [
    (body.x - pad.x) / 10,
    body.y / 10,
    (body.z - pad.z) / 10,
    body.vx / 5,
    body.vy / 5,
    body.vz / 5,
    Math.hypot(body.pitch, body.roll),
    Math.hypot(body.vp, body.vr),
  ];
}

function publish(run: Run, parts: RewardParts, pad: Pad) {
  const sample: Sample = {
    score: run.score,
    frame: parts.total,
    closer: parts.closer,
    slower: parts.slower,
    upright: parts.upright,
    legs: parts.legs,
    fuel: parts.fuel,
    terminal: parts.terminal,
    action: actionName(run.control),
    step: run.steps,
    obs: observation(run.body, pad),
    legL: run.body.legL,
    legR: run.body.legR,
    outcome: run.body.outcome,
    throttle: run.control.throttle,
  };
  useLander.getState().pushSample(sample);
}

export function SimDriver() {
  const run = useRef<Run | null>(null);
  const hover = useRef<Body | null>(null);
  const look = useRef(new THREE.Vector3(0, 1.2, 0));

  useFrame((state, raw) => {
    const delta = Math.min(raw, 0.05);
    const st = useLander.getState();
    const pad = st.pad;

    if (st.phase === "fly" && pad) {
      const episode = st.episode as EpisodeStyle;
      const key = `${episode}:${pad.x.toFixed(2)}:${pad.z.toFixed(2)}`;
      if (!run.current || run.current.key !== key) {
        const body = spawn(pad, episode);
        run.current = {
          key,
          body,
          prev: potential(body, pad),
          score: 0,
          steps: 0,
          fuel: 0,
          ended: false,
          acc: 0,
          hud: 0,
          control: { throttle: 0, torqueP: 0, torqueR: 0 },
        };
        publish(run.current, { closer: 0, slower: 0, upright: 0, legs: 0, fuel: 0, terminal: 0, total: 0 }, pad);
      }
      const current = run.current;
      if (!current.ended) {
        current.acc += delta * TIME_SCALE;
        let guard = 0;
        while (current.acc >= FIXED_DT && !current.body.done && guard < 8) {
          guard += 1;
          const control = controlFor(episode, current.body, pad);
          current.control = control;
          integrate(current.body, control, FIXED_DT);
          current.steps += 1;
          if (current.body.done) {
            if (current.body.outcome !== "timeout") settle(current.body, pad);
            const terminal = current.body.success ? 100 : -100;
            current.score += terminal;
            current.ended = true;
            bridge.shake = current.body.success ? 0.06 : 0.24;
            bridge.dust = 1;
            playImpact(current.body.success, useLander.getState().muted);
            publish(
              current,
              { closer: 0, slower: 0, upright: 0, legs: 0, fuel: 0, terminal, total: terminal },
              pad,
            );
            useLander.getState().endEpisode({
              score: current.score,
              steps: current.steps,
              fuel: current.fuel,
              outcome: current.body.outcome,
              success: current.body.success,
            });
          } else {
            const next = potential(current.body, pad);
            const parts = rewardFrom(current.prev, next, control, FIXED_DT, 0);
            current.prev = next;
            current.score += parts.total;
            current.fuel += -parts.fuel;
            current.hud += FIXED_DT;
            if (current.hud >= 0.12) {
              current.hud = 0;
              publish(current, parts, pad);
            }
          }
          current.acc -= FIXED_DT;
        }
      }
      bridge.display = current.body;
      bridge.throttle = current.ended ? 0 : current.control.throttle;
      bridge.torqueP = current.control.torqueP;
      bridge.torqueR = current.control.torqueR;
      setEngine(bridge.throttle, st.muted);
    } else if (st.phase === "place" || st.phase === "arm") {
      const focus = st.pad ?? st.ghost ?? { x: 0, z: 0 };
      if (!hover.current) hover.current = spawn(focus, 3);
      const body = hover.current;
      const bob = Math.sin(state.clock.elapsedTime * 1.5) * 0.16;
      if (st.phase === "arm") {
        const start = spawn(focus, 0);
        body.x = start.x;
        body.y = start.y + bob * 0.25;
        body.z = start.z;
        body.pitch = Math.sin(state.clock.elapsedTime * 0.8) * 0.05;
        body.roll = 0.02;
        bridge.throttle = 0.48;
      } else {
        body.x = focus.x;
        body.y = 3.6 + bob;
        body.z = focus.z;
        body.pitch = Math.sin(state.clock.elapsedTime * 0.6) * 0.05;
        body.roll = Math.cos(state.clock.elapsedTime * 0.45) * 0.04;
        bridge.throttle = 0.4;
      }
      body.outcome = "flying";
      bridge.display = body;
      bridge.torqueP = 0.2;
      bridge.torqueR = 0;
      setEngine(0.28, st.muted);
    } else {
      bridge.throttle = 0;
      bridge.torqueP = 0;
      bridge.torqueR = 0;
      setEngine(0, true);
    }

    if (bridge.shake > 0) bridge.shake = Math.max(0, bridge.shake - delta * 1.15);
    if (bridge.dust > 0) bridge.dust = Math.max(0, bridge.dust - delta * 0.7);

    const focus = st.pad ?? st.ghost ?? { x: 0, z: 0 };
    const body = bridge.display;
    const sx = Math.sin(0.22);
    const sz = Math.cos(0.22);
    let camX = focus.x + 5.5;
    let camY = 5.4;
    let camZ = focus.z + 11.2;
    let tx = focus.x;
    let ty = 1.6;
    let tz = focus.z;
    if (st.phase !== "place" && body) {
      camX = body.x + sx * 9 + sz * 3.2;
      camY = Math.max(3.6, body.y * 0.22 + 2.6);
      camZ = body.z + sz * 9 - sx * 3.2;
      tx = body.x * 0.78 + focus.x * 0.22;
      ty = body.y * 0.62 + 0.9;
      tz = body.z * 0.78 + focus.z * 0.22;
      if (bridge.shake > 0) {
        camX += Math.sin(state.clock.elapsedTime * 42) * bridge.shake;
        camY += Math.cos(state.clock.elapsedTime * 36) * bridge.shake * 0.55;
      }
    }
    const cam = state.camera;
    const k = 1 - Math.exp(-delta * (st.phase === "place" ? 2.4 : 1.7));
    cam.position.x += (camX - cam.position.x) * k;
    cam.position.y += (camY - cam.position.y) * k;
    cam.position.z += (camZ - cam.position.z) * k;
    look.current.x += (tx - look.current.x) * k;
    look.current.y += (ty - look.current.y) * k;
    look.current.z += (tz - look.current.z) * k;
    cam.lookAt(look.current);
  });

  return null;
}

export function ImpactDust() {
  const mesh = useRef<THREE.Mesh>(null);

  useFrame(() => {
    const body = bridge.display;
    if (!mesh.current || !body) return;
    const life = bridge.dust;
    mesh.current.visible = life > 0.03;
    mesh.current.position.set(body.x, 0.09, body.z);
    const spread = 0.6 + (1 - life) * 5;
    mesh.current.scale.set(spread, spread, spread);
    const mat = mesh.current.material as THREE.MeshBasicMaterial;
    mat.opacity = life * 0.4;
  });

  return (
    <mesh ref={mesh} rotation={[-Math.PI / 2, 0, 0]} visible={false}>
      <ringGeometry args={[0.35, 0.62, 28]} />
      <meshBasicMaterial color="#e6d3b4" transparent opacity={0} depthWrite={false} />
    </mesh>
  );
}
