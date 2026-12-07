// Monte Carlo failure map for View 10, off the main thread.
// For each ground distance d and noise level SNR_10, run the detector on fresh noise `runs` times.
import { droneSignal, makeNoise, fromBackground, referenceRms, windScale } from "../model/synth.js";
import { detect } from "../model/detector.js";

const FRAME = 4000;

self.onmessage = (e) => {
  const { params, ds, snrs, runs, tau, h, noiseType, u, bg, seed } = e.data;
  const ref = referenceRms(params) || 0.05;
  const scale = noiseType === "wind" ? windScale(u) : 1;
  const synth = ["white", "pink", "wind"].includes(noiseType) ? noiseType : null;
  const out = new Float32Array(ds.length * snrs.length).fill(NaN);
  let s = seed;
  const nextNoise = () => {
    s += 1;
    return synth ? makeNoise(synth, FRAME, s) : fromBackground(bg, FRAME, s);
  };
  // noise-only false alarms (R is a ratio, so it does not depend on the noise level)
  let fa = 0;
  for (let k = 0; k < runs * 2; k++) if (detect(nextNoise()).R > tau) fa++;
  for (let i = 0; i < ds.length; i++) {
    const r = Math.max(1, Math.hypot(ds[i], h));
    const sig = droneSignal({ ...params, r, seconds: FRAME / 16000, seed: 3 + i });
    for (let j = 0; j < snrs.length; j++) {
      const nr = (ref / Math.pow(10, snrs[j] / 20)) * scale;
      let hits = 0;
      for (let k = 0; k < runs; k++) {
        const n = nextNoise();
        const x = new Float64Array(FRAME);
        for (let q = 0; q < FRAME; q++) x[q] = sig[q] + n[q] * nr;
        if (detect(x).R > tau) hits++;
      }
      out[j * ds.length + i] = hits / runs;
    }
    self.postMessage({ type: "progress", done: i + 1, total: ds.length, grid: out.slice() });
  }
  self.postMessage({ type: "done", grid: out, fa: fa / (runs * 2), faN: runs * 2 });
};
