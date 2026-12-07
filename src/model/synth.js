// Signal synthesis for the SIMULATION views (Eq. 1 of the proposal plus propagation and noise).
import { FS, rng, gaussian, rms } from "./dsp.js";
import { bladePassFreq, harmonicAmps, isoAbsorption, speedOfSound } from "./physics.js";

/** Rotor speed multipliers: rotors 1 and 3 at RPM, rotors 2 and 4 at RPM(1 + delta). */
export const rotorFactors = (delta) => [1, 1 + delta, 1, 1 + delta];

/** Reference amplitude: the clean drone signal has RMS 0.5 at 1 m (digital units, fixed gain). */
export const RMS_AT_1M = 0.5;

/**
 * Drone signal received at slant distance r (m), Eq. 1 with 1/r spreading and ISO absorption per harmonic.
 * Harmonics at or above Nyquist (8 kHz) are skipped.
 */
export function droneSignal({ rpm, blades, K, delta = 0, beta = 1, r = 1, tC = 20, rh = 70, seconds = 1, fs = FS, seed = 3, absorption = true }) {
  const n = Math.round(seconds * fs);
  const x = new Float64Array(n);
  if (rpm <= 0) return x;
  const amps = harmonicAmps(K, beta);
  const rand = rng(seed);
  const factors = rotorFactors(delta);
  // each rotor contributes 1/4 of the power -> amplitude 1/2 per rotor, sum of squares of amps = 1
  const base = RMS_AT_1M * Math.SQRT2 * 0.5;
  const g = 1 / Math.max(1, r);
  for (let m = 0; m < 4; m++) {
    const f0m = bladePassFreq(rpm * factors[m], blades);
    for (let k = 1; k <= K; k++) {
      const f = k * f0m;
      if (f >= fs / 2) continue;
      const att = absorption ? Math.pow(10, -(isoAbsorption(f, tC, rh) * r) / 1000 / 20) : 1;
      const a = base * amps[k - 1] * g * att;
      const ph = 2 * Math.PI * rand();
      const w = (2 * Math.PI * f) / fs;
      for (let i = 0; i < n; i++) x[i] += a * Math.sin(w * i + ph);
    }
  }
  return x;
}

/**
 * Pass-by: drone flies in a straight line at speed v (m/s), closest approach `closest` (m) at t = 0.
 * Returns { x, t, f0Track } with Doppler-shifted harmonics (geometry evaluated at reception time; delay ignored).
 */
export function passBy({ rpm, blades, K, delta = 0, beta = 1, v = 10, closest = 20, tC = 20, seconds = 6, fs = FS, seed = 5 }) {
  const n = Math.round(seconds * fs);
  const x = new Float64Array(n);
  const c = speedOfSound(tC);
  const amps = harmonicAmps(K, beta);
  const factors = rotorFactors(delta);
  const rand = rng(seed);
  const base = RMS_AT_1M * Math.SQRT2 * 0.5;
  const t0 = -seconds / 2;
  const geo = new Float64Array(n * 2);
  for (let i = 0; i < n; i++) {
    const t = t0 + i / fs;
    const xp = v * t;
    const r = Math.max(1, Math.hypot(xp, closest));
    const vr = Math.max(-30, Math.min(30, (-v * xp) / r));
    geo[2 * i] = r;
    geo[2 * i + 1] = c / (c - vr);
  }
  if (rpm > 0) {
    for (let m = 0; m < 4; m++) {
      const f0m = bladePassFreq(rpm * factors[m], blades);
      for (let k = 1; k <= K; k++) {
        if (k * f0m * 1.1 >= fs / 2) continue;
        let ph = 2 * Math.PI * rand();
        const a = base * amps[k - 1];
        for (let i = 0; i < n; i++) {
          const r = geo[2 * i];
          ph += (2 * Math.PI * k * f0m * geo[2 * i + 1]) / fs;
          x[i] += (a / r) * Math.sin(ph);
        }
      }
    }
  }
  const f0 = bladePassFreq(rpm, blades);
  const track = [];
  for (let i = 0; i < n; i += Math.round(fs / 50)) track.push({ t: t0 + i / fs, f: f0 * geo[2 * i + 1], r: geo[2 * i] });
  return { x, t0, c, track };
}

/** Synthetic noise of unit RMS. type: white | pink | wind (illustrative: low-passed pink with gusts). */
export function makeNoise(type, n, seed = 11, fs = FS) {
  const rand = rng(seed);
  const x = new Float64Array(n);
  if (type === "white") {
    for (let i = 0; i < n; i++) x[i] = gaussian(rand);
  } else {
    // Paul Kellet's pink filter
    let b0 = 0, b1 = 0, b2 = 0, b3 = 0, b4 = 0, b5 = 0, b6 = 0;
    for (let i = 0; i < n; i++) {
      const w = gaussian(rand);
      b0 = 0.99886 * b0 + w * 0.0555179;
      b1 = 0.99332 * b1 + w * 0.0750759;
      b2 = 0.969 * b2 + w * 0.153852;
      b3 = 0.8665 * b3 + w * 0.3104856;
      b4 = 0.55 * b4 + w * 0.5329522;
      b5 = -0.7616 * b5 - w * 0.016898;
      x[i] = b0 + b1 + b2 + b3 + b4 + b5 + b6 + w * 0.5362;
      b6 = w * 0.115926;
    }
    if (type === "wind") {
      const a = Math.exp((-2 * Math.PI * 250) / fs); // one-pole low-pass at 250 Hz
      let y = 0;
      const gustRate = 0.35 + rand() * 0.2;
      for (let i = 0; i < n; i++) {
        y = a * y + (1 - a) * x[i];
        const gust = 1 + 0.5 * Math.sin((2 * Math.PI * gustRate * i) / fs + 1.3) + 0.25 * Math.sin((2 * Math.PI * 1.7 * gustRate * i) / fs);
        x[i] = y * gust;
      }
    }
  }
  const r = rms(x) || 1;
  for (let i = 0; i < n; i++) x[i] /= r;
  return x;
}

/** Take n samples of a background loop (unit RMS) starting at a seeded offset. */
export function fromBackground(bg, n, seed = 1) {
  const x = new Float64Array(n);
  if (!bg || !bg.length) return x;
  const start = Math.floor(rng(seed)() * bg.length);
  for (let i = 0; i < n; i++) x[i] = bg[(start + i) % bg.length];
  const r = rms(x) || 1;
  for (let i = 0; i < n; i++) x[i] /= r;
  return x;
}

/** RMS of the clean drone signal at the 10 m reference, used to fix noise loudness from SNR_ref. */
export function referenceRms(params) {
  return rms(droneSignal({ ...params, r: 10, seconds: 0.5, absorption: true }));
}

/**
 * Wind noise power scales with u^4 (illustrative): amplitude scale relative to u = 5 m/s.
 */
export const windScale = (u) => Math.pow(Math.max(0, u) / 5, 2);

/** Mix signal and unit-RMS noise at amplitude noiseRms. Returns { mix, noise, signal }. */
export function mix(signal, unitNoise, noiseRms, droneOn = true) {
  const n = signal.length;
  const out = new Float64Array(n);
  const noise = new Float64Array(n);
  for (let i = 0; i < n; i++) {
    noise[i] = unitNoise[i] * noiseRms;
    out[i] = (droneOn ? signal[i] : 0) + noise[i];
  }
  return { mix: out, noise, signal };
}

export const snrDb = (ps, pn) => 10 * Math.log10((ps + 1e-30) / (pn + 1e-30));
