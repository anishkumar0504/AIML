import { MapPin, RotateCcw, Volume2, VolumeX } from "lucide-react";
import { ATTEMPT_META } from "@/lib/lander/sim";
import { ATTEMPTS, useLander } from "@/lib/lander/store";
import { unlockAudio } from "@/lib/lander/audio";
import { useEffect, useRef, useState } from "react";

const OBS = ["dx", "alt", "dz", "vx", "vy", "vz", "tilt", "spin"] as const;

function signed(n: number, digits = 2) {
  const v = n.toFixed(digits);
  return n > 0 ? `+${v}` : v;
}

function outcomeCopy(outcome: string) {
  if (outcome === "landed") return "Touchdown";
  if (outcome === "missed") return "Missed the pad";
  if (outcome === "timeout") return "Timed out";
  if (outcome === "tipped") return "Tipped over";
  return "In flight";
}

/** Sparse 4 → 4 → 1 network that only “thinks” while the agent is flying */
function AnnViz({
  outcome,
  phase,
}: {
  outcome: string;
  phase: string;
}) {
  // [layer0 index, layer1 index, output]
  const [active, setActive] = useState<[number, number, number]>([1, 2, 0]);
  const intervalRef = useRef<ReturnType<typeof setInterval> | null>(null);

  const isFlying = phase === "fly" || phase === "arm";
  const isSuccess = outcome === "landed" || phase === "done";
  const isCrash =
    outcome === "tipped" ||
    outcome === "missed" ||
    outcome === "timeout" ||
    (phase === "between" && outcome !== "landed");

  // Only run the thinking animation while the agent is deciding
  useEffect(() => {
    if (!isFlying) {
      if (intervalRef.current) {
        clearInterval(intervalRef.current);
        intervalRef.current = null;
      }
      return;
    }

    let step = 0;
    intervalRef.current = setInterval(() => {
      step = (step + 1) % 3;

      setActive((prev) => {
        const next: [number, number, number] = [...prev];
        if (step === 0) {
          next[0] = Math.floor(Math.random() * 4);
        } else if (step === 1) {
          next[1] = Math.floor(Math.random() * 4);
        } else {
          next[2] = 0; // pulse the single output
        }
        return next;
      });
    }, 280); // a bit slower so it feels like computation

    return () => {
      if (intervalRef.current) {
        clearInterval(intervalRef.current);
        intervalRef.current = null;
      }
    };
  }, [isFlying]);

  const activeClass = isSuccess
    ? "bg-signal shadow-[0_0_8px_rgba(34,197,94,0.85)] scale-125"
    : isCrash
      ? "bg-alarm shadow-[0_0_8px_rgba(239,68,68,0.75)] scale-125"
      : "bg-sky-400 shadow-[0_0_8px_rgba(56,189,248,0.7)] scale-125";

  const inactiveClass = "bg-line/60";

  return (
    <div className="mt-4 rounded-lg border border-line/60 bg-ink/40 px-3 py-3">
      <div className="mb-2.5 flex items-center justify-between">
        <p className="font-display text-[10px] tracking-widest text-dim">
          POLICY NET
        </p>
        {isFlying && (
          <span className="text-[9px] font-display tracking-wider text-sky-400/80 animate-pulse">
            THINKING
          </span>
        )}
        {isSuccess && !isFlying && (
          <span className="text-[9px] font-display tracking-wider text-signal">
            LOCKED
          </span>
        )}
        {isCrash && !isFlying && (
          <span className="text-[9px] font-display tracking-wider text-alarm">
            FAIL
          </span>
        )}
      </div>

      <div className="relative flex items-center justify-between px-1">
        {/* Layer 1 – 4 nodes */}
        <div className="flex flex-col gap-2.5">
          {[0, 1, 2, 3].map((i) => (
            <div
              key={i}
              className={`size-2.5 rounded-full transition-all duration-300 ${
                active[0] === i ? activeClass : inactiveClass
              }`}
            />
          ))}
        </div>

        {/* Connecting lines */}
        <svg
          className="absolute left-1/2 top-1/2 h-16 w-16 -translate-x-1/2 -translate-y-1/2 pointer-events-none"
          viewBox="0 0 64 64"
        >
          <line x1="8" y1="8"  x2="56" y2="8"  stroke="currentColor" strokeWidth="0.7" className="text-line/40" />
          <line x1="8" y1="8"  x2="56" y2="24" stroke="currentColor" strokeWidth="0.7" className="text-line/30" />
          <line x1="8" y1="24" x2="56" y2="8"  stroke="currentColor" strokeWidth="0.7" className="text-line/30" />
          <line x1="8" y1="24" x2="56" y2="24" stroke="currentColor" strokeWidth="0.7" className="text-line/40" />
          <line x1="8" y1="24" x2="56" y2="40" stroke="currentColor" strokeWidth="0.7" className="text-line/30" />
          <line x1="8" y1="40" x2="56" y2="24" stroke="currentColor" strokeWidth="0.7" className="text-line/30" />
          <line x1="8" y1="40" x2="56" y2="40" stroke="currentColor" strokeWidth="0.7" className="text-line/40" />
          <line x1="8" y1="40" x2="56" y2="56" stroke="currentColor" strokeWidth="0.7" className="text-line/30" />
          <line x1="8" y1="56" x2="56" y2="40" stroke="currentColor" strokeWidth="0.7" className="text-line/30" />
          <line x1="8" y1="56" x2="56" y2="56" stroke="currentColor" strokeWidth="0.7" className="text-line/40" />
        </svg>

        {/* Layer 2 – 4 nodes */}
        <div className="flex flex-col gap-2.5">
          {[0, 1, 2, 3].map((i) => (
            <div
              key={i}
              className={`size-2.5 rounded-full transition-all duration-300 ${
                active[1] === i ? activeClass : inactiveClass
              }`}
            />
          ))}
        </div>

        {/* Output node */}
        <div className="relative flex items-center">
          <div className="absolute -left-3 top-1/2 h-px w-3 -translate-y-1/2 bg-line/40" />
          <div
            className={`size-3 rounded-full transition-all duration-300 ${
              active[2] === 0 ? activeClass : inactiveClass
            }`}
          />
        </div>
      </div>

      <div className="mt-2 flex justify-between px-1 text-[9px] text-dim">
        <span>4</span>
        <span>4</span>
        <span>π</span>
      </div>
    </div>
  );
}

export function Hud() {
  const phase = useLander((s) => s.phase);
  const episode = useLander((s) => s.episode);
  const sample = useLander((s) => s.sample);
  const pad = useLander((s) => s.pad);
  const returns = useLander((s) => s.returns);
  const mean = useLander((s) => s.mean);
  const best = useLander((s) => s.best);
  const crashes = useLander((s) => s.crashes);
  const landings = useLander((s) => s.landings);
  const totalSteps = useLander((s) => s.totalSteps);
  const fuelBurn = useLander((s) => s.fuelBurn);
  const muted = useLander((s) => s.muted);
  const start = useLander((s) => s.start);
  const flyAgain = useLander((s) => s.flyAgain);
  const movePad = useLander((s) => s.movePad);
  const toggleMute = useLander((s) => s.toggleMute);

  const meta = ATTEMPT_META[episode] ?? ATTEMPT_META[0];
  const score = sample.score;
  const scoreTone = score >= 0 ? "text-signal" : "text-alarm";
  const showRun = phase === "fly" || phase === "between" || phase === "done" || phase === "arm";

  return (
    <div
      className="pointer-events-none absolute inset-0"
      data-phase={phase}
      data-episode={episode}
      data-outcome={sample.outcome}
      data-score={score.toFixed(1)}
    >
      <div className="vignette absolute inset-0" />

      <header className="pointer-events-auto absolute top-3 left-3 z-10 flex max-w-xs items-start gap-2 rounded-xl bg-ink/80 px-3 py-2 backdrop-blur-md sm:top-5 sm:left-5 sm:px-4 sm:py-3">
        <div>
          <p className="font-display text-xs tracking-widest text-gold">DUSK LANDER</p>
          <h1 className="mt-1 font-display text-lg leading-none text-mist sm:text-xl">
            Reward shaping
          </h1>
          <p className="mt-2 hidden text-sm leading-snug text-dim sm:block">
            {phase === "place"
              ? "Tap the concrete to mark the pad. The rocket flies itself."
              : `${meta.name} · attempt ${episode + 1} of ${ATTEMPTS}`}
          </p>
        </div>
        <button
          type="button"
          onClick={toggleMute}
          className="grid size-11 shrink-0 place-items-center rounded-full border border-line text-mist"
          aria-label={muted ? "Unmute engine" : "Mute engine"}
        >
          {muted ? <VolumeX className="size-4" /> : <Volume2 className="size-4" />}
        </button>
      </header>

      {phase !== "done" && (
        <aside className="pointer-events-auto absolute top-20 right-3 z-10 max-h-[calc(100vh-6rem)] w-44 overflow-y-auto rounded-xl border border-line bg-panel/90 px-3 py-3 text-mist shadow-lg backdrop-blur-md sm:top-5 sm:max-h-[calc(100vh-2.5rem)] sm:w-64">
          <div className="flex items-baseline justify-between gap-2">
            <p className="font-display text-xs tracking-widest text-dim">TELEMETRY</p>
            <p className="font-display text-xs tracking-wider text-gold">PPO</p>
          </div>
          <p
            className={`mt-1 font-display text-4xl leading-none tabular-nums ${
              showRun ? scoreTone : "text-dim"
            }`}
          >
            {showRun ? signed(score, 1) : "0.0"}
          </p>
          <p className="mt-1 text-xs text-dim">
            frame {signed(sample.frame, 2)} · step {sample.step}
          </p>

          <div className="mt-3 grid grid-cols-2 gap-x-3 gap-y-1 font-display text-xs tabular-nums">
            {OBS.map((label, i) => (
              <div
                key={label}
                className="flex items-baseline justify-between gap-2 border-b border-line/70 py-0.5"
              >
                <span className="text-dim">{label}</span>
                <span>{(sample.obs[i] ?? 0).toFixed(2)}</span>
              </div>
            ))}
          </div>

          <div className="mt-3 flex items-center justify-between text-xs">
            <span className="text-dim">Action</span>
            <span className="font-display tracking-wider text-gold">
              {showRun ? sample.action : "IDLE"}
            </span>
          </div>
          <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-ink">
            <div
              className="h-full bg-gold"
              style={{ width: `${Math.round(sample.throttle * 100)}%` }}
            />
          </div>
          <div className="mt-2 flex gap-3 text-xs">
            <span className={sample.legL ? "text-signal" : "text-dim"}>
              Leg L {sample.legL ? "down" : "up"}
            </span>
            <span className={sample.legR ? "text-signal" : "text-dim"}>
              Leg R {sample.legR ? "down" : "up"}
            </span>
          </div>

          <dl className="mt-3 hidden grid-cols-2 gap-x-3 gap-y-1 text-xs tabular-nums sm:grid">
            <dt className="text-dim">Closer</dt>
            <dd className="text-right">{signed(sample.closer)}</dd>
            <dt className="text-dim">Slower</dt>
            <dd className="text-right">{signed(sample.slower)}</dd>
            <dt className="text-dim">Upright</dt>
            <dd className="text-right">{signed(sample.upright)}</dd>
            <dt className="text-dim">Fuel</dt>
            <dd className="text-right text-alarm">{signed(sample.fuel)}</dd>
          </dl>
          <p className="mt-3 hidden text-xs text-dim sm:block">
            ep mean {returns.length ? signed(mean, 1) : "—"} · γ 0.99
          </p>
          <div className="mt-2 hidden h-8 items-end gap-1 sm:flex">
            {Array.from({ length: ATTEMPTS }, (_, i) => {
              const value = returns[i];
              const h = value === undefined ? 8 : Math.max(8, Math.min(32, Math.abs(value) / 8));
              return (
                <div
                  key={i}
                  className={`w-3 rounded-sm ${
                    value === undefined ? "bg-line" : value >= 0 ? "bg-signal" : "bg-alarm"
                  }`}
                  style={{ height: h }}
                />
              );
            })}
          </div>

          <AnnViz outcome={sample.outcome} phase={phase} />
        </aside>
      )}

      {phase === "done" && (
        <div className="pointer-events-none absolute top-5 right-3 z-10 w-40 sm:w-48">
          <div className="rounded-xl border border-line bg-panel/90 px-3 py-2 backdrop-blur-md">
            <AnnViz outcome={sample.outcome} phase={phase} />
          </div>
        </div>
      )}

      {phase === "place" && (
        <div className="absolute inset-x-0 bottom-5 flex justify-center px-4">
          <div className="pointer-events-auto flex w-full max-w-md flex-col items-stretch gap-3 rounded-2xl bg-ink/80 p-3 backdrop-blur-md sm:flex-row sm:items-center">
            <p className="flex items-center gap-2 px-2 text-sm text-mist">
              <MapPin className="size-4 text-gold" />
              {pad ? "Pad locked. Tap again to move it." : "Tap the apron to drop the pad."}
            </p>
            <button
              type="button"
              disabled={!pad}
              onClick={() => {
                unlockAudio();
                start();
              }}
              className="h-12 shrink-0 rounded-full bg-gold px-5 font-display text-sm font-semibold tracking-wide text-ink disabled:opacity-40"
            >
              Start training
            </button>
          </div>
        </div>
      )}

      {phase === "arm" && (
        <div className="absolute inset-x-0 bottom-8 flex justify-center">
          <p className="rounded-full bg-ink/80 px-4 py-2 font-display text-sm tracking-widest text-gold">
            ARMING
          </p>
        </div>
      )}

      {phase === "fly" && (
        <div className="absolute inset-x-0 bottom-5 flex justify-center px-4">
          <p className="max-w-md rounded-full bg-ink/75 px-4 py-2 text-center text-sm text-mist">
            {meta.detail}
          </p>
        </div>
      )}

      {phase === "between" && (
        <div className="absolute inset-0 grid place-items-center px-4">
          <div className="rise w-full max-w-sm rounded-2xl border border-line bg-panel/95 px-5 py-5 text-center backdrop-blur-md">
            <p className="font-display text-xs tracking-widest text-dim">
              ATTEMPT {episode + 1}
            </p>
            <h2
              className={`mt-2 font-display text-3xl ${
                sample.outcome === "landed" ? "text-signal" : "text-alarm"
              }`}
            >
              {outcomeCopy(sample.outcome)}
            </h2>
            <p className={`mt-2 font-display text-2xl tabular-nums ${scoreTone}`}>
              {signed(score, 1)}
            </p>
            <p className="mt-2 text-sm text-dim">
              {episode >= ATTEMPTS - 1 ? "Scoring the mission." : "Next attempt arms itself."}
            </p>
          </div>
        </div>
      )}

      {phase === "done" && (
        <div className="absolute inset-0 grid place-items-center px-4">
          <div className="pointer-events-auto w-full max-w-md rounded-2xl border border-line bg-panel/95 px-5 py-5 backdrop-blur-md">
            <p className="font-display text-xs tracking-widest text-gold">
              {landings > 0 ? "MISSION COMPLETE" : "CURRICULUM FINISHED"}
            </p>
            <h2 className="mt-2 font-display text-3xl text-mist">
              {sample.outcome === "landed" ? "It stuck the landing." : "The pad is still open."}
            </h2>
            <p className="mt-2 text-sm leading-relaxed text-dim">
              Four automated attempts. Reward is Lunar Lander shaping: closer, slower, upright, minus
              fuel, then +100 or −100. Solved means a return over 200 on the real pad.
            </p>
            <dl className="mt-4 grid grid-cols-2 gap-x-4 gap-y-2 text-sm tabular-nums">
              <dt className="text-dim">Attempts</dt>
              <dd className="text-right">{ATTEMPTS}</dd>
              <dt className="text-dim">Crashes</dt>
              <dd className="text-right">{crashes}</dd>
              <dt className="text-dim">Landings</dt>
              <dd className="text-right">{landings}</dd>
              <dt className="text-dim">Final return</dt>
              <dd className={`text-right ${scoreTone}`}>{signed(score, 1)}</dd>
              <dt className="text-dim">Mean return</dt>
              <dd className="text-right">{signed(mean, 1)}</dd>
              <dt className="text-dim">Best return</dt>
              <dd className="text-right">{best === null ? "—" : signed(best, 1)}</dd>
              <dt className="text-dim">Steps</dt>
              <dd className="text-right">{totalSteps}</dd>
              <dt className="text-dim">Fuel cost</dt>
              <dd className="text-right">{fuelBurn.toFixed(1)}</dd>
            </dl>
            <div className="mt-5 flex flex-col gap-2 sm:flex-row">
              <button
                type="button"
                onClick={() => {
                  unlockAudio();
                  flyAgain();
                }}
                className="inline-flex h-12 flex-1 items-center justify-center gap-2 rounded-full bg-gold font-display text-sm font-semibold text-ink"
              >
                <RotateCcw className="size-4" />
                Fly again
              </button>
              <button
                type="button"
                onClick={movePad}
                className="inline-flex h-12 flex-1 items-center justify-center gap-2 rounded-full border border-line font-display text-sm text-mist"
              >
                <MapPin className="size-4" />
                Move the pad
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}