let ctx: AudioContext | null = null;
let engineGain: GainNode | null = null;
let filter: BiquadFilterNode | null = null;

export function unlockAudio() {
  if (typeof window === "undefined") return;
  if (!ctx) {
    const Ctx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    ctx = new Ctx();
    engineGain = ctx.createGain();
    engineGain.gain.value = 0;
    filter = ctx.createBiquadFilter();
    filter.type = "lowpass";
    filter.frequency.value = 280;
    const osc = ctx.createOscillator();
    osc.type = "sawtooth";
    osc.frequency.value = 58;
    const osc2 = ctx.createOscillator();
    osc2.type = "triangle";
    osc2.frequency.value = 31;
    osc.connect(filter);
    osc2.connect(filter);
    filter.connect(engineGain);
    engineGain.connect(ctx.destination);
    osc.start();
    osc2.start();
  }
  if (ctx.state === "suspended") void ctx.resume();
}

export function setEngine(amount: number, muted: boolean) {
  if (!ctx || !engineGain || !filter) return;
  const target = muted ? 0 : Math.max(0, Math.min(1, amount)) * 0.035;
  engineGain.gain.setTargetAtTime(target, ctx.currentTime, 0.08);
  filter.frequency.setTargetAtTime(180 + amount * 420, ctx.currentTime, 0.08);
}

function tone(freq: number, dur: number, type: OscillatorType, gainValue: number) {
  if (!ctx) return;
  const osc = ctx.createOscillator();
  const g = ctx.createGain();
  osc.type = type;
  osc.frequency.value = freq;
  g.gain.setValueAtTime(gainValue, ctx.currentTime);
  g.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + dur);
  osc.connect(g);
  g.connect(ctx.destination);
  osc.start();
  osc.stop(ctx.currentTime + dur + 0.02);
}

export function playImpact(success: boolean, muted: boolean) {
  if (!ctx || muted) return;
  if (success) {
    tone(523, 0.18, "sine", 0.05);
    tone(784, 0.28, "sine", 0.04);
    return;
  }
  tone(90, 0.22, "square", 0.03);
  tone(48, 0.35, "sawtooth", 0.02);
}
