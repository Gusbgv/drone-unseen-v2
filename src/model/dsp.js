// Signal-processing helpers shared by every view and the Web Worker.
// All analysis runs here (not in Web Audio) so the numbers are testable.

export const FS = 16000;

/** In-place iterative radix-2 FFT on separate real/imag arrays (length must be a power of 2). */
export function fft(re, im) {
  const n = re.length;
  for (let i = 1, j = 0; i < n; i++) {
    let bit = n >> 1;
    for (; j & bit; bit >>= 1) j ^= bit;
    j ^= bit;
    if (i < j) {
      [re[i], re[j]] = [re[j], re[i]];
      [im[i], im[j]] = [im[j], im[i]];
    }
  }
  for (let len = 2; len <= n; len <<= 1) {
    const ang = (-2 * Math.PI) / len;
    const wr = Math.cos(ang);
    const wi = Math.sin(ang);
    for (let i = 0; i < n; i += len) {
      let cr = 1;
      let ci = 0;
      for (let j = 0; j < len / 2; j++) {
        const a = i + j;
        const b = a + len / 2;
        const tr = re[b] * cr - im[b] * ci;
        const ti = re[b] * ci + im[b] * cr;
        re[b] = re[a] - tr;
        im[b] = im[a] - ti;
        re[a] += tr;
        im[a] += ti;
        const nr = cr * wr - ci * wi;
        ci = cr * wi + ci * wr;
        cr = nr;
      }
    }
  }
}

export function nextPow2(n) {
  let p = 1;
  while (p < n) p <<= 1;
  return p;
}

const windowCache = new Map();
/** Periodic window of length n: 'hann' or 'rect'. */
export function makeWindow(n, type = "hann") {
  const key = `${type}:${n}`;
  if (windowCache.has(key)) return windowCache.get(key);
  const w = new Float64Array(n);
  for (let i = 0; i < n; i++) w[i] = type === "rect" ? 1 : 0.5 - 0.5 * Math.cos((2 * Math.PI * i) / n);
  windowCache.set(key, w);
  return w;
}

/** Power spectrum |X|^2 of one windowed frame, bins 0..n/2. */
export function framePower(x, start, n, win) {
  const re = new Float64Array(n);
  const im = new Float64Array(n);
  for (let i = 0; i < n; i++) {
    const v = start + i < x.length ? x[start + i] : 0;
    re[i] = v * win[i];
  }
  fft(re, im);
  const p = new Float64Array(n / 2 + 1);
  for (let b = 0; b <= n / 2; b++) p[b] = re[b] * re[b] + im[b] * im[b];
  return p;
}

/** Welch average power spectrum (Hann, hop n/2), identical to the Python reference. */
export function welchPower(x, n = 2048, hop = n / 2) {
  let sig = x;
  if (sig.length < n) {
    sig = new Float64Array(n);
    sig.set(x);
  }
  const win = makeWindow(n, "hann");
  const acc = new Float64Array(n / 2 + 1);
  let count = 0;
  for (let s = 0; s + n <= sig.length; s += hop) {
    const p = framePower(sig, s, n, win);
    for (let b = 0; b < acc.length; b++) acc[b] += p[b];
    count++;
  }
  for (let b = 0; b < acc.length; b++) acc[b] /= Math.max(count, 1);
  return acc;
}

/**
 * Short-time Fourier transform in dB.
 * Returns { frames, bins, data: Float32Array(frames*bins), df, dt, hopS, times }.
 * maxHz limits the stored bins.
 */
export function stft(x, { n = 1024, hop = 256, type = "hann", fs = FS, maxHz = fs / 2 } = {}) {
  const win = makeWindow(n, type);
  const df = fs / n;
  const bins = Math.min(n / 2 + 1, Math.floor(maxHz / df) + 1);
  const frames = Math.max(1, Math.floor((x.length - n) / hop) + 1);
  const data = new Float32Array(frames * bins);
  let wsum = 0;
  for (let i = 0; i < n; i++) wsum += win[i] * win[i];
  for (let f = 0; f < frames; f++) {
    const p = framePower(x, f * hop, n, win);
    for (let b = 0; b < bins; b++) data[f * bins + b] = 10 * Math.log10(p[b] / wsum + 1e-14);
  }
  return { frames, bins, data, df, dt: n / fs, hopS: hop / fs, n, hop, centre0: n / 2 / fs };
}

export function rms(x) {
  let s = 0;
  for (let i = 0; i < x.length; i++) s += x[i] * x[i];
  return Math.sqrt(s / Math.max(x.length, 1));
}

export function power(x) {
  const r = rms(x);
  return r * r;
}

/** Seeded PRNG (mulberry32) so simulations are reproducible. */
export function rng(seed = 1) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function gaussian(rand) {
  let u = 0;
  while (u === 0) u = rand();
  return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * rand());
}

/** Magnitude spectrum in dB of a whole signal (Welch), with frequencies. */
export function spectrumDb(x, n = 2048, fs = FS, maxHz = 2000) {
  const p = welchPower(x, n);
  const df = fs / n;
  const out = [];
  let max = -Infinity;
  for (let b = 0; b * df <= maxHz; b++) {
    const db = 10 * Math.log10(p[b] + 1e-20);
    if (db > max) max = db;
    out.push({ f: b * df, db });
  }
  return out.map((d) => ({ f: d.f, db: d.db - max }));
}
