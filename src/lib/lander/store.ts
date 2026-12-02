import { create } from "zustand";
import { clampPad, type ActionName, type Outcome, type Pad } from "@/lib/lander/sim";

export interface Sample {
  score: number;
  frame: number;
  closer: number;
  slower: number;
  upright: number;
  legs: number;
  fuel: number;
  terminal: number;
  action: ActionName;
  step: number;
  /** dx, alt, dz, vx, vy, vz, tilt, spin */
  obs: number[];
  legL: 0 | 1;
  legR: 0 | 1;
  outcome: Outcome;
  throttle: number;
}

export interface LanderState {
  phase: "place" | "arm" | "fly" | "between" | "done";
  pad: Pad | null;
  ghost: Pad | null;
  episode: number;
  sample: Sample;
  returns: number[];
  mean: number;
  best: number | null;
  crashes: number;
  landings: number;
  totalSteps: number;
  fuelBurn: number;
  muted: boolean;
  setGhost: (pad: Pad) => void;
  placePad: (pad: Pad) => void;
  start: () => void;
  pushSample: (sample: Sample) => void;
  endEpisode: (payload: {
    score: number;
    steps: number;
    fuel: number;
    outcome: Outcome;
    success: boolean;
  }) => void;
  advance: () => void;
  flyAgain: () => void;
  movePad: () => void;
  toggleMute: () => void;
}

export const ATTEMPTS = 4;

const freshSample = (): Sample => ({
  score: 0,
  frame: 0,
  closer: 0,
  slower: 0,
  upright: 0,
  legs: 0,
  fuel: 0,
  terminal: 0,
  action: "IDLE",
  step: 0,
  obs: [0, 0, 0, 0, 0, 0, 0, 0],
  legL: 0,
  legR: 0,
  outcome: "flying",
  throttle: 0,
});

const cleared = {
  episode: 0,
  sample: freshSample(),
  returns: [] as number[],
  mean: 0,
  best: null as number | null,
  crashes: 0,
  landings: 0,
  totalSteps: 0,
  fuelBurn: 0,
};

export const useLander = create<LanderState>((set, get) => ({
  phase: "place",
  pad: null,
  ghost: { x: 0, z: 0 },
  muted: false,
  ...cleared,
  setGhost: (ghost) => {
    if (get().phase !== "place") return;
    set({ ghost: clampPad(ghost.x, ghost.z) });
  },
  placePad: (pad) => {
    if (get().phase !== "place") return;
    const next = clampPad(pad.x, pad.z);
    set({ pad: next, ghost: next });
  },
  start: () => {
    if (!get().pad) return;
    if (get().phase === "fly" || get().phase === "arm" || get().phase === "between") return;
    set({ phase: "arm", ...cleared });
  },
  pushSample: (sample) => set({ sample }),
  endEpisode: ({ score, steps, fuel, outcome, success }) =>
    set((s) => {
      const returns = [...s.returns, score];
      const mean = returns.reduce((a, b) => a + b, 0) / returns.length;
      return {
        phase: "between",
        returns,
        mean,
        best: s.best === null ? score : Math.max(s.best, score),
        crashes: s.crashes + (success ? 0 : 1),
        landings: s.landings + (success ? 1 : 0),
        totalSteps: s.totalSteps + steps,
        fuelBurn: s.fuelBurn + fuel,
        sample: { ...s.sample, score, outcome },
      };
    }),
  advance: () => {
    const s = get();
    if (s.phase !== "between") return;
    if (s.episode >= ATTEMPTS - 1) set({ phase: "done" });
    else set({ phase: "fly", episode: s.episode + 1 });
  },
  flyAgain: () => {
    if (!get().pad) return;
    set({ phase: "arm", ...cleared });
  },
  movePad: () => set({ phase: "place", ...cleared }),
  toggleMute: () => set({ muted: !get().muted }),
}));

export function bindLanderDebug() {
  if (typeof window === "undefined") return;
  const w = window as Window & {
    __lander?: {
      place: (x: number, z: number) => void;
      start: () => void;
      state: () => {
        phase: LanderState["phase"];
        episode: number;
        score: number;
        outcome: Outcome;
        returns: number[];
        pad: Pad | null;
      };
    };
  };
  w.__lander = {
    place: (x, z) => useLander.getState().placePad({ x, z }),
    start: () => useLander.getState().start(),
    state: () => {
      const s = useLander.getState();
      return {
        phase: s.phase,
        episode: s.episode,
        score: s.sample.score,
        outcome: s.sample.outcome,
        returns: s.returns,
        pad: s.pad,
      };
    },
  };
}
