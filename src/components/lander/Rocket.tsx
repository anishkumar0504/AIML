import { useLayoutEffect, useMemo, useRef } from "react";
import { useFrame } from "@react-three/fiber";
import * as THREE from "three";
import { bridge } from "@/lib/lander/bridge";

function Leg({ angle }: { angle: number }) {
  const pose = useMemo(() => {
    const hip = new THREE.Vector3(Math.cos(angle) * 0.4, 1.05, Math.sin(angle) * 0.4);
    const foot = new THREE.Vector3(Math.cos(angle) * 1.08, 0.02, Math.sin(angle) * 1.08);
    const len = hip.distanceTo(foot);
    const mid = hip.clone().add(foot).multiplyScalar(0.5);
    const q = new THREE.Quaternion().setFromUnitVectors(
      new THREE.Vector3(0, 1, 0),
      foot.clone().sub(hip).normalize(),
    );
    return { mid, q, len, foot };
  }, [angle]);

  return (
    <group>
      <mesh position={pose.mid} quaternion={pose.q} castShadow>
        <cylinderGeometry args={[0.038, 0.05, pose.len, 7]} />
        <meshStandardMaterial color="#c8c2b6" metalness={0.72} roughness={0.32} />
      </mesh>
      <mesh position={pose.foot} receiveShadow castShadow>
        <cylinderGeometry args={[0.15, 0.2, 0.07, 12]} />
        <meshStandardMaterial color="#ded8cc" metalness={0.4} roughness={0.42} />
      </mesh>
    </group>
  );
}

export function Rocket() {
  const group = useRef<THREE.Group>(null);
  const flame = useRef<THREE.Mesh>(null);
  const flameInner = useRef<THREE.Mesh>(null);
  const sideL = useRef<THREE.Mesh>(null);
  const sideR = useRef<THREE.Mesh>(null);
  const light = useRef<THREE.PointLight>(null);

  useLayoutEffect(() => {
    group.current?.traverse((obj) => {
      obj.raycast = () => undefined;
    });
  }, []);

  const checker = useMemo(() => {
    const canvas = document.createElement("canvas");
    canvas.width = 256;
    canvas.height = 48;
    const g = canvas.getContext("2d");
    if (!g) return null;
    for (let i = 0; i < 10; i += 1) {
      g.fillStyle = i % 2 === 0 ? "#f6f3ec" : "#141414";
      g.fillRect(i * 26, 0, 26, 48);
    }
    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.wrapS = THREE.RepeatWrapping;
    return tex;
  }, []);

  useFrame((state) => {
    const body = bridge.display;
    if (!group.current || !body) {
      if (group.current) group.current.visible = false;
      return;
    }
    group.current.visible = true;
    const tilt = Math.hypot(body.pitch, body.roll);
    const lift = Math.min(0.95, tilt * 0.62);
    group.current.position.set(body.x, body.y + lift, body.z);
    group.current.rotation.order = "XYZ";
    group.current.rotation.set(body.roll, 0, -body.pitch);

    const th = bridge.throttle;
    const flick = 0.82 + Math.sin(state.clock.elapsedTime * 46) * 0.08 + Math.sin(state.clock.elapsedTime * 91) * 0.05;
    const flameH = (0.35 + th * 1.55) * flick;
    if (flame.current) {
      flame.current.visible = th > 0.06;
      flame.current.scale.set(0.75 + th * 0.45, flameH, 0.75 + th * 0.45);
    }
    if (flameInner.current) {
      flameInner.current.visible = th > 0.06;
      flameInner.current.scale.set(0.45, flameH * 0.72, 0.45);
    }
    const side = Math.min(1, (Math.abs(bridge.torqueP) + Math.abs(bridge.torqueR)) / 3);
    if (sideL.current) sideL.current.visible = side > 0.25 && th < 0.95;
    if (sideR.current) sideR.current.visible = side > 0.25;
    if (sideL.current) sideL.current.scale.setScalar(0.4 + side);
    if (sideR.current) sideR.current.scale.setScalar(0.4 + side);
    if (light.current) {
      light.current.intensity = th * 8;
    }
  });

  const paint = (
    <meshPhysicalMaterial color="#f3f0e8" roughness={0.38} metalness={0.04} clearcoat={0.55} clearcoatRoughness={0.35} />
  );

  return (
    <group ref={group}>
      <mesh position={[0, 1.55, 0]} castShadow receiveShadow>
        <cylinderGeometry args={[0.4, 0.48, 1.28, 24]} />
        {paint}
      </mesh>
      <mesh position={[0, 2.28, 0]} castShadow>
        <sphereGeometry args={[0.4, 24, 18, 0, Math.PI * 2, 0, Math.PI / 2]} />
        {paint}
      </mesh>
      <mesh position={[0, 2.02, 0]}>
        <cylinderGeometry args={[0.43, 0.43, 0.2, 24]} />
        <meshStandardMaterial map={checker ?? undefined} color={checker ? "#ffffff" : "#111111"} roughness={0.55} />
      </mesh>
      <mesh position={[0, 1.15, 0]} rotation={[Math.PI / 2, 0, 0]}>
        <torusGeometry args={[0.48, 0.035, 10, 28]} />
        <meshStandardMaterial color="#e2a227" metalness={0.65} roughness={0.28} />
      </mesh>
      <mesh position={[0, 0.72, 0]} castShadow>
        <cylinderGeometry args={[0.28, 0.36, 0.42, 20]} />
        <meshStandardMaterial color="#2a292d" metalness={0.78} roughness={0.34} />
      </mesh>
      <mesh position={[0, 0.48, 0]}>
        <cylinderGeometry args={[0.16, 0.24, 0.18, 16]} />
        <meshStandardMaterial color="#1a1a1e" metalness={0.7} roughness={0.4} />
      </mesh>
      <mesh position={[0, 1.62, 0.36]}>
        <sphereGeometry args={[0.13, 16, 16]} />
        <meshStandardMaterial color="#8fd0ea" emissive="#6bbcde" emissiveIntensity={0.35} roughness={0.12} metalness={0.05} />
      </mesh>
      <mesh position={[0, 2.72, 0]}>
        <cylinderGeometry args={[0.02, 0.02, 0.42, 8]} />
        <meshStandardMaterial color="#d9d3c8" metalness={0.6} roughness={0.3} />
      </mesh>
      <mesh position={[0, 2.96, 0]}>
        <sphereGeometry args={[0.055, 12, 12]} />
        <meshStandardMaterial color="#ff6a2a" emissive="#ff4d1a" emissiveIntensity={0.4} />
      </mesh>
      <mesh position={[0.48, 1.7, 0]}>
        <boxGeometry args={[0.12, 0.18, 0.22]} />
        <meshStandardMaterial color="#2c2c30" metalness={0.5} roughness={0.4} />
      </mesh>
      <mesh position={[-0.48, 1.7, 0]}>
        <boxGeometry args={[0.12, 0.18, 0.22]} />
        <meshStandardMaterial color="#2c2c30" metalness={0.5} roughness={0.4} />
      </mesh>
      {[0, 1, 2, 3].map((i) => (
        <Leg key={i} angle={Math.PI / 4 + (i * Math.PI) / 2} />
      ))}
      <mesh ref={flame} position={[0, 0.12, 0]} rotation={[Math.PI, 0, 0]}>
        <coneGeometry args={[0.2, 0.9, 14]} />
        <meshBasicMaterial color="#ff9a3c" transparent opacity={0.9} blending={THREE.AdditiveBlending} depthWrite={false} />
      </mesh>
      <mesh ref={flameInner} position={[0, 0.18, 0]} rotation={[Math.PI, 0, 0]}>
        <coneGeometry args={[0.1, 0.7, 12]} />
        <meshBasicMaterial color="#fff1c9" transparent opacity={0.95} blending={THREE.AdditiveBlending} depthWrite={false} />
      </mesh>
      <mesh ref={sideL} position={[-0.62, 1.15, 0]} rotation={[0, 0, Math.PI / 2]}>
        <coneGeometry args={[0.06, 0.28, 8]} />
        <meshBasicMaterial color="#ffb15a" transparent opacity={0.75} blending={THREE.AdditiveBlending} depthWrite={false} />
      </mesh>
      <mesh ref={sideR} position={[0.62, 1.15, 0]} rotation={[0, 0, -Math.PI / 2]}>
        <coneGeometry args={[0.06, 0.28, 8]} />
        <meshBasicMaterial color="#ffb15a" transparent opacity={0.75} blending={THREE.AdditiveBlending} depthWrite={false} />
      </mesh>
      <pointLight ref={light} position={[0, 0.2, 0]} color="#ff9a3c" intensity={0} distance={8} />
    </group>
  );
}
