// Filters for View 7, applied as zero-phase frequency-domain masks (the magnitude response is the formula).
import { fft, nextPow2, FS } from "./dsp.js";

/** 4th-order Butterworth band-pass magnitude: high-pass at lo, low-pass at hi. */
export function butterBandpassMag(f, lo, hi, order = 4) {
  if (f <= 0) return 0;
  const hp = 1 / Math.sqrt(1 + Math.pow(lo / f, 2 * order));
  const lp = 1 / Math.sqrt(1 + Math.pow(f / hi, 2 * order));
  return hp * lp;
}

/** Harmonic comb: passes width w (Hz) around k * f0 for k = 1..K, smooth raised-cosine edges. */
export function combMag(f, f0, w, K = 10) {
  if (f0 <= 0) return 0;
  let best = 0;
  for (let k = 1; k <= K; k++) {
    const d = Math.abs(f - k * f0);
    const half = w / 2;
    let g = 0;
    if (d <= half) g = 1;
    else if (d <= half * 1.5) g = 0.5 + 0.5 * Math.cos((Math.PI * (d - half)) / (half * 0.5));
    if (g > best) best = g;
  }
  return best;
}

/** Apply a magnitude response H(f) to a real signal (zero phase). */
export function applyMask(x, H, fs = FS) {
  const n = nextPow2(x.length);
  const re = new Float64Array(n);
  const im = new Float64Array(n);
  re.set(x);
  fft(re, im);
  for (let b = 0; b <= n / 2; b++) {
    const g = H((b * fs) / n);
    re[b] *= g;
    im[b] *= g;
    if (b > 0 && b < n / 2) {
      re[n - b] *= g;
      im[n - b] *= g;
    }
  }
  // inverse FFT via conjugation
  for (let i = 0; i < n; i++) im[i] = -im[i];
  fft(re, im);
  const out = new Float64Array(x.length);
  for (let i = 0; i < x.length; i++) out[i] = re[i] / n;
  return out;
}
