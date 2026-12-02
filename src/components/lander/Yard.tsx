import { useEffect, useLayoutEffect, useMemo, useRef } from "react";
import { useFrame } from "@react-three/fiber";
import * as THREE from "three";
import { useLander } from "@/lib/lander/store";
import { clampPad } from "@/lib/lander/sim";

function makeConcrete() {
  const canvas = document.createElement("canvas");
  canvas.width = 1024;
  canvas.height = 1024;
  const g = canvas.getContext("2d");
  if (!g) return null;
  g.fillStyle = "#8c8680";
  g.fillRect(0, 0, 1024, 1024);
  for (let i = 0; i < 14000; i += 1) {
    const v = 110 + Math.random() * 60;
    g.fillStyle = `rgba(${v}, ${v - 6}, ${v - 10}, 0.18)`;
    g.fillRect(Math.random() * 1024, Math.random() * 1024, 2, 2);
  }
  g.strokeStyle = "rgba(48, 42, 38, 0.35)";
  g.lineWidth = 4;
  for (let i = 0; i <= 8; i += 1) {
    g.beginPath();
    g.moveTo(i * 128, 0);
    g.lineTo(i * 128, 1024);
    g.stroke();
    g.beginPath();
    g.moveTo(0, i * 128);
    g.lineTo(1024, i * 128);
    g.stroke();
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(3, 3);
  return tex;
}

function makeSand() {
  const canvas = document.createElement("canvas");
  canvas.width = 512;
  canvas.height = 512;
  const g = canvas.getContext("2d");
  if (!g) return null;
  g.fillStyle = "#b48a62";
  g.fillRect(0, 0, 512, 512);
  for (let i = 0; i < 5000; i += 1) {
    const v = 150 + Math.random() * 70;
    g.fillStyle = `rgba(${v}, ${v * 0.62}, ${v * 0.38}, 0.2)`;
    g.fillRect(Math.random() * 512, Math.random() * 512, 3, 2);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(8, 8);
  return tex;
}

function makeWindows() {
  const canvas = document.createElement("canvas");
  canvas.width = 512;
  canvas.height = 256;
  const g = canvas.getContext("2d");
  if (!g) return null;
  g.fillStyle = "#241f1c";
  g.fillRect(0, 0, 512, 256);
  for (let y = 0; y < 3; y += 1) {
    for (let x = 0; x < 7; x += 1) {
      const on = (x * 3 + y) % 5 !== 0;
      g.fillStyle = on ? "#ffc27a" : "#14110f";
      g.fillRect(22 + x * 70, 28 + y * 72, 46, 40);
      if (on) {
        g.fillStyle = "rgba(255,255,255,0.18)";
        g.fillRect(22 + x * 70, 28 + y * 72, 46, 8);
      }
    }
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function SkyDome() {
  const material = useMemo(
    () =>
      new THREE.ShaderMaterial({
        side: THREE.BackSide,
        depthWrite: false,
        vertexShader: `
          varying vec3 vPos;
          void main() {
            vec4 world = modelMatrix * vec4(position, 1.0);
            vPos = world.xyz;
            gl_Position = projectionMatrix * viewMatrix * world;
          }
        `,
        fragmentShader: `
          varying vec3 vPos;
          void main() {
            vec3 dir = normalize(vPos);
            float h = clamp(dir.y, -0.02, 1.0);
            vec3 top = vec3(0.075, 0.065, 0.20);
            vec3 mid = vec3(0.40, 0.18, 0.38);
            vec3 hor = vec3(0.98, 0.52, 0.30);
            vec3 col = mix(hor, mid, smoothstep(0.0, 0.26, h));
            col = mix(col, top, smoothstep(0.2, 0.78, h));
            vec3 sunDir = normalize(vec3(-0.62, 0.16, -0.28));
            float sun = pow(max(dot(dir, sunDir), 0.0), 56.0);
            float glow = pow(max(dot(dir, sunDir), 0.0), 5.0);
            col += vec3(1.0, 0.74, 0.42) * sun;
            col += vec3(0.90, 0.38, 0.16) * glow * 0.38;
            gl_FragColor = vec4(col, 1.0);
          }
        `,
      }),
    [],
  );

  useEffect(() => () => material.dispose(), [material]);

  return (
    <mesh frustumCulled={false} renderOrder={-1}>
      <sphereGeometry args={[160, 28, 20]} />
      <primitive object={material} attach="material" />
    </mesh>
  );
}

function PadDisc({
  x,
  z,
  locked,
  hot,
}: {
  x: number;
  z: number;
  locked: boolean;
  hot: boolean;
}) {
  const dashes = useMemo(
    () =>
      Array.from({ length: 18 }, (_, i) => {
        const a = (i / 18) * Math.PI * 2;
        return { a, x: Math.cos(a) * 4.35, z: Math.sin(a) * 4.35 };
      }),
    [],
  );
  const ring = hot ? "#7dffa8" : "#f4f1ea";
  const dash = hot ? "#b8ffcf" : "#f0b429";
  const opacity = locked ? 0.96 : 0.4;
  const root = useRef<THREE.Group>(null);
  useLayoutEffect(() => {
    root.current?.traverse((obj) => {
      obj.raycast = () => undefined;
    });
  }, []);

  return (
    <group ref={root} position={[x, 0.06, z]}>
      <mesh rotation={[-Math.PI / 2, 0, 0]}>
        <circleGeometry args={[3.15, 40]} />
        <meshStandardMaterial color={hot ? "#1d3a2c" : "#6f6a64"} roughness={0.9} />
      </mesh>
      <mesh rotation={[-Math.PI / 2, 0, 0]}>
        <ringGeometry args={[3.25, 3.48, 48]} />
        <meshBasicMaterial color={ring} transparent opacity={opacity} />
      </mesh>
      <mesh rotation={[-Math.PI / 2, 0, 0]}>
        <ringGeometry args={[4.85, 5.05, 48]} />
        <meshBasicMaterial color="#f7f4ee" transparent opacity={locked ? 0.85 : 0.32} />
      </mesh>
      {dashes.map((d) => (
        <mesh key={d.a} position={[d.x, 0.02, d.z]} rotation={[-Math.PI / 2, 0, -d.a]}>
          <planeGeometry args={[0.62, 0.26]} />
          <meshBasicMaterial color={dash} transparent opacity={opacity} />
        </mesh>
      ))}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.03, 0]}>
        <planeGeometry args={[1.7, 0.1]} />
        <meshBasicMaterial color={ring} transparent opacity={opacity} />
      </mesh>
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.03, 0]}>
        <planeGeometry args={[0.1, 1.7]} />
        <meshBasicMaterial color={ring} transparent opacity={opacity} />
      </mesh>
      {[0, 1, 2, 3].map((i) => {
        const a = (i / 4) * Math.PI * 2 + 0.4;
        return (
          <mesh key={i} position={[Math.cos(a) * 5.3, 0.08, Math.sin(a) * 5.3]}>
            <sphereGeometry args={[0.08, 10, 10]} />
            <meshStandardMaterial color={hot ? "#b8ffcf" : "#ffe1a8"} emissive={hot ? "#3ddc84" : "#ffb15a"} emissiveIntensity={0.8} />
          </mesh>
        );
      })}
    </group>
  );
}

function Scoreboard() {
  const pad = useLander((s) => s.pad);
  const ghost = useLander((s) => s.ghost);
  const score = useLander((s) => s.sample.score);
  const phase = useLander((s) => s.phase);
  const focus = pad ?? ghost ?? { x: 0, z: 0 };
  const canvas = useMemo(() => {
    const el = document.createElement("canvas");
    el.width = 512;
    el.height = 288;
    return el;
  }, []);
  const texture = useMemo(() => {
    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    return tex;
  }, [canvas]);
  const board = useRef<THREE.Group>(null);

  useEffect(() => {
    const g = canvas.getContext("2d");
    if (!g) return;
    g.fillStyle = "#07080d";
    g.fillRect(0, 0, 512, 288);
    g.fillStyle = "#f4f0e6";
    g.font = "600 46px sans-serif";
    g.fillText("SCORE", 40, 78);
    const show = phase === "place" || phase === "arm" ? null : Math.round(score);
    const positive = (show ?? 0) >= 0;
    g.fillStyle = show === null ? "#6d6878" : positive ? "#3ddc84" : "#ff4d4d";
    g.font = "700 132px sans-serif";
    const label = show === null ? "—" : `${show > 0 ? "+" : ""}${show}`;
    g.fillText(label, 36, 210);
    g.strokeStyle = show === null ? "#3a3548" : positive ? "#3ddc84" : "#ff4d4d";
    g.lineWidth = 8;
    g.beginPath();
    g.moveTo(40, 236);
    g.lineTo(440, 236);
    g.stroke();
    texture.needsUpdate = true;
  }, [canvas, phase, score, texture]);

  useFrame((state) => {
    if (!board.current) return;
    const dx = state.camera.position.x - board.current.position.x;
    const dz = state.camera.position.z - board.current.position.z;
    board.current.rotation.y = Math.atan2(dx, dz);
  });

  return (
    <group ref={board} position={[focus.x - 8.2, 3.35, focus.z - 1.2]}>
      <mesh position={[-1.55, -1.55, 0]}>
        <cylinderGeometry args={[0.08, 0.08, 3.1, 8]} />
        <meshStandardMaterial color="#8d939c" metalness={0.7} roughness={0.3} />
      </mesh>
      <mesh position={[1.55, -1.55, 0]}>
        <cylinderGeometry args={[0.08, 0.08, 3.1, 8]} />
        <meshStandardMaterial color="#8d939c" metalness={0.7} roughness={0.3} />
      </mesh>
      <mesh position={[0, 0.05, 0]}>
        <boxGeometry args={[3.5, 2.05, 0.12]} />
        <meshStandardMaterial color="#101218" roughness={0.6} metalness={0.2} />
      </mesh>
      <mesh position={[0, 0.05, 0.07]}>
        <planeGeometry args={[3.25, 1.82]} />
        <meshBasicMaterial map={texture} toneMapped={false} />
      </mesh>
    </group>
  );
}

function Hangar() {
  const windows = useMemo(() => makeWindows(), []);
  return (
    <group position={[11.5, 0, -18]}>
      <mesh position={[0, 2.7, 0]} castShadow receiveShadow>
        <boxGeometry args={[16, 5.4, 8]} />
        <meshStandardMaterial color="#6e675f" roughness={0.88} metalness={0.05} />
      </mesh>
      <mesh position={[0, 5.55, 0]} castShadow>
        <boxGeometry args={[16.6, 0.28, 8.4]} />
        <meshStandardMaterial color="#4e4a46" roughness={0.7} metalness={0.2} />
      </mesh>
      <mesh position={[0, 2.5, 4.06]}>
        <planeGeometry args={[13.2, 3.3]} />
        <meshStandardMaterial
          map={windows ?? undefined}
          emissiveMap={windows ?? undefined}
          emissive="#ffb15a"
          emissiveIntensity={0.85}
          roughness={1}
          color="#ffffff"
        />
      </mesh>
      <mesh position={[-6.4, 1.15, 4.2]} castShadow>
        <boxGeometry args={[2.2, 2.3, 0.3]} />
        <meshStandardMaterial color="#3c3936" roughness={0.8} />
      </mesh>
      <mesh position={[5.2, 6.3, -0.4]}>
        <cylinderGeometry args={[0.08, 0.1, 1.5, 8]} />
        <meshStandardMaterial color="#c9c3b8" metalness={0.6} roughness={0.35} />
      </mesh>
      <mesh position={[5.2, 7.15, -0.2]} rotation={[0.7, 0.5, 0.1]}>
        <sphereGeometry args={[0.85, 20, 12, 0, Math.PI * 2, 0, Math.PI / 2.15]} />
        <meshStandardMaterial color="#e4ddd2" metalness={0.55} roughness={0.32} side={THREE.DoubleSide} />
      </mesh>
      <pointLight position={[0, 3.2, 6.5]} color="#ffb15a" intensity={4} distance={16} />
    </group>
  );
}

function Barrel({ position, color }: { position: [number, number, number]; color: string }) {
  return (
    <mesh position={position} castShadow>
      <cylinderGeometry args={[0.28, 0.28, 0.72, 12]} />
      <meshStandardMaterial color={color} roughness={0.55} metalness={0.15} />
    </mesh>
  );
}

export function Yard() {
  const concrete = useMemo(() => makeConcrete(), []);
  const sand = useMemo(() => makeSand(), []);
  const phase = useLander((s) => s.phase);
  const pad = useLander((s) => s.pad);
  const ghost = useLander((s) => s.ghost);
  const outcome = useLander((s) => s.sample.outcome);
  const mark = phase === "place" ? (pad ?? ghost ?? { x: 0, z: 0 }) : (pad ?? { x: 0, z: 0 });
  const hot = outcome === "landed" && (phase === "between" || phase === "done" || phase === "fly");

  return (
    <>
      <SkyDome />
      <mesh position={[-48, -6, -62]}>
        <sphereGeometry args={[24, 18, 12]} />
        <meshStandardMaterial color="#3a2a3c" roughness={1} />
      </mesh>
      <mesh position={[36, -8, -70]}>
        <sphereGeometry args={[28, 18, 12]} />
        <meshStandardMaterial color="#4a3040" roughness={1} />
      </mesh>
      <mesh position={[8, -4, -86]}>
        <sphereGeometry args={[20, 16, 10]} />
        <meshStandardMaterial color="#2e2436" roughness={1} />
      </mesh>
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, -0.05, 0]} receiveShadow>
        <planeGeometry args={[220, 220]} />
        <meshStandardMaterial map={sand ?? undefined} color="#c49a72" roughness={1} />
      </mesh>
      <mesh
        rotation={[-Math.PI / 2, 0, 0]}
        position={[0, 0, 0]}
        receiveShadow
        onPointerMove={(e) => {
          if (useLander.getState().phase !== "place") return;
          e.stopPropagation();
          useLander.getState().setGhost(clampPad(e.point.x, e.point.z));
        }}
        onPointerDown={(e) => {
          if (useLander.getState().phase !== "place") return;
          e.stopPropagation();
          useLander.getState().placePad(clampPad(e.point.x, e.point.z));
        }}
      >
        <planeGeometry args={[52, 52]} />
        <meshStandardMaterial map={concrete ?? undefined} color="#ffffff" roughness={0.92} metalness={0.02} />
      </mesh>
      <PadDisc x={mark.x} z={mark.z} locked={!!pad || phase !== "place"} hot={hot} />
      <Hangar />
      <mesh position={[-18, 1.6, -14]} castShadow receiveShadow>
        <boxGeometry args={[7, 3.2, 5]} />
        <meshStandardMaterial color="#5e5954" roughness={0.9} />
      </mesh>
      <Barrel position={[7.2, 0.36, -12.4]} color="#c0392b" />
      <Barrel position={[7.9, 0.36, -12.2]} color="#c0392b" />
      <Barrel position={[8.5, 0.36, -12.7]} color="#24518a" />
      <mesh position={[-4.2, 0.28, 6.5]} rotation={[0, 0.4, 0]}>
        <coneGeometry args={[0.22, 0.55, 10]} />
        <meshStandardMaterial color="#e25a22" roughness={0.6} />
      </mesh>
      <mesh position={[3.4, 0.28, 8]} rotation={[0, 0.2, 0]}>
        <coneGeometry args={[0.22, 0.55, 10]} />
        <meshStandardMaterial color="#e25a22" roughness={0.6} />
      </mesh>
      <Scoreboard />
      <ambientLight intensity={0.18} />
      <hemisphereLight args={["#ffd2b4", "#6a5c52", 0.62]} />
      <directionalLight
        position={[-22, 18, 10]}
        intensity={2.6}
        color="#ffc49a"
        castShadow
        shadow-mapSize-width={2048}
        shadow-mapSize-height={2048}
        shadow-camera-near={2}
        shadow-camera-far={70}
        shadow-camera-left={-28}
        shadow-camera-right={28}
        shadow-camera-top={28}
        shadow-camera-bottom={-28}
        shadow-bias={-0.0004}
      />
      <directionalLight position={[12, 6, 16]} intensity={0.28} color="#9eb0ff" />
      <fog attach="fog" args={["#e39a72", 36, 120]} />
      <mesh position={[-40, 9, -20]}>
        <sphereGeometry args={[2.2, 16, 16]} />
        <meshBasicMaterial color="#ffd2a2" />
      </mesh>
    </>
  );
}
