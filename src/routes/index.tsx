import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useState, type ComponentType } from "react";

export const Route = createFileRoute("/")({
  ssr: false,
  component: Home,
});

function Home() {
  const [Client, setClient] = useState<ComponentType | null>(null);

  useEffect(() => {
    void import("@/components/lander/LanderApp").then((mod) => setClient(() => mod.LanderApp));
  }, []);

  if (!Client) {
    return (
      <main className="grid h-dvh place-items-center bg-ink text-dim">
        <p className="font-display text-sm tracking-widest">SPINNING UP THE YARD</p>
      </main>
    );
  }

  return <Client />;
}
