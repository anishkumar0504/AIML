import { useEffect } from "react";
import { Canvas } from "@react-three/fiber";
import * as THREE from "three";
import { bindLanderDebug, useLander } from "@/lib/lander/store";
import { Yard } from "@/components/lander/Yard";
import { Rocket } from "@/components/lander/Rocket";
import { ImpactDust, SimDriver } from "@/components/lander/Flight";
import { Hud } from "@/components/lander/Hud";

export function LanderApp() {
  const phase = useLander((s) => s.phase);

  useEffect(() => {
    bindLanderDebug();
  }, []);

  useEffect(() => {
    if (phase !== "arm") return;
    const id = window.setTimeout(() => {
      if (useLander.getState().phase === "arm") useLander.setState({ phase: "fly" });
    }, 900);
    return () => window.clearTimeout(id);
  }, [phase]);

  useEffect(() => {
    if (phase !== "between") return;
    const id = window.setTimeout(() => useLander.getState().advance(), 1700);
    return () => window.clearTimeout(id);
  }, [phase]);

  return (
    <main className="relative h-dvh w-full overflow-hidden bg-ink touch-none">
      <Canvas
        className="absolute inset-0 h-full w-full"
        dpr={[1, 1.7]}
        shadows
        camera={{ position: [5.5, 5.4, 11.2], fov: 34, near: 0.1, far: 240 }}
        gl={{
          antialias: true,
          toneMapping: THREE.ACESFilmicToneMapping,
          toneMappingExposure: 1.08,
          powerPreference: "high-performance",
        }}
        onPointerMissed={() => undefined}
      >
        <Yard />
        <Rocket />
        <ImpactDust />
        <SimDriver />
      </Canvas>
      <Hud />
    </main>
  );
}
