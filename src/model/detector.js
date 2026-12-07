// Harmonic-sum detector. Must stay in step with data-pipeline/detector.py.
// R = max over f0 of (power in K harmonic teeth) / (power in 40..4000 Hz).
import { welchPower, FS } from "./dsp.js";

export const DETECTOR = { N: 2048, HOP: 1024, BAND_LO: 40, BAND_HI: 4000, F0_MAX: 800, K: 10 };

const tables = new Map();
function toothTable(f0Min, fs = FS, n = DETECTOR.N) {
  const key = `${f0Min}:${fs}:${n}`;
  if (tables.has(key)) return tables.get(key);
  const { BAND_LO, BAND_HI, F0_MAX, K } = DETECTOR;
  const bandLo = Math.ceil((BAND_LO * n) / fs);
  const bandHi = Math.floor((BAND_HI * n) / fs);
  const rows = [];
  for (let f0 = f0Min; f0 <= F0_MAX; f0++) {
    const teeth = [];
    for (let k = 1; k <= K; k++) {
      if (k * f0 > BAND_HI) break;
      const c = k * f0 * n;
      const lo = Math.max(Math.ceil((c - fs) / fs), bandLo);
      const hi = Math.min(Math.floor((c + fs) / fs), bandHi);
      if (hi >= lo) teeth.push([lo, hi]);
    }
    rows.push({ f0, teeth });
  }
  const t = { rows, bandLo, bandHi };
  tables.set(key, t);
  return t;
}

/** Detector on a signal segment. Returns { R, f0Hat, scores? }. */
export function detect(x, { f0Min = 40, fs = FS, withCurve = false } = {}) {
  const p = welchPower(x, DETECTOR.N, DETECTOR.HOP);
  const cs = new Float64Array(p.length + 1);
  for (let i = 0; i < p.length; i++) cs[i + 1] = cs[i] + p[i];
  const { rows, bandLo, bandHi } = toothTable(f0Min, fs);
  const eBand = cs[bandHi + 1] - cs[bandLo] + 1e-20;
  let best = -1;
  let bestF0 = f0Min;
  const curve = withCurve ? [] : null;
  for (const { f0, teeth } of rows) {
    let s = 0;
    for (const [lo, hi] of teeth) s += cs[hi + 1] - cs[lo];
    if (curve) curve.push({ f0, r: s / eBand });
    if (s > best) {
      best = s;
      bestF0 = f0;
    }
  }
  return { R: best / eBand, f0Hat: bestF0, curve };
}

/** Run the detector frame by frame. */
export function detectFrames(x, frameLen = 4000, hop = 4000, opts = {}) {
  const out = [];
  for (let s = 0; s + frameLen <= x.length; s += hop) {
    const r = detect(x.subarray(s, s + frameLen), opts);
    out.push({ t0: s / FS, t1: (s + frameLen) / FS, ...r });
  }
  return out;
}
