// One shared store for every parameter. Each view reads what it needs and writes only its own controls.
// Persisted in sessionStorage so values carry across pages (each nav click loads a new page).
import { create } from "zustand";
import { persist, createJSONStorage } from "zustand/middleware";

export const DEFAULTS = {
  // View 2: rotor
  rpm: 6000,
  blades: 2,
  K: 6,
  delta: 0.01,
  beta: 1,
  selectedK: 1,
  // View 3: propagation
  d: 40,
  h: 30,
  tC: 20,
  rh: 70,
  Lsrc: 85, // assumed total source level at 1 m, dB SPL (adjustable assumption)
  ambient: 40, // background level for the audibility badge, dB(A)
  // View 4: motion
  v: 12,
  closest: 20,
  dopplerOn: false, // carry pass-by motion into Views 7 and 8
  timeCursor: 0,
  exaggerate: false,
  // View 5: noise
  noiseType: "pink",
  snrRef: 20, // SNR the drone would have at the 10 m reference, dB
  u: 5,
  droneOn: true,
  // View 6: spectrogram lab
  nShort: 256,
  nLong: 4096,
  hopFrac: 0.25,
  winType: "hann",
  // View 7: filter
  filterMode: "comb",
  bandLo: 100,
  bandHi: 2000,
  toothW: 16,
  // Views 8-10: decision
  tau: 0.55,
  source: "sim",
  category: "all",
  selectedClip: null,
  baselines: { loudness: false, lowband: false, p1range: false },
  // View 1 + View 10: guesses
  guesses: {}, // clipId -> { guess: 'drone' | 'not', conf: 50..100 }
  view1Set: 0,
  postConfidence: null,
  // global
  reduceMotion: false,
};

const clampers = {
  rpm: [0, 12000], blades: [2, 4], K: [1, 10], delta: [0, 0.05], d: [1, 500], h: [0, 120],
  tC: [0, 35], rh: [10, 100], v: [0, 30], closest: [1, 100], snrRef: [-20, 30], u: [0, 20],
  tau: [0, 1], toothW: [4, 60], bandLo: [20, 1000], bandHi: [200, 7900], Lsrc: [50, 110],
};

export const useStore = create(
  persist(
    (set) => ({
      ...DEFAULTS,
      set: (patch) =>
        set(() => {
          const out = {};
          for (const [k, v] of Object.entries(patch)) {
            const c = clampers[k];
            out[k] = c && typeof v === "number" && isFinite(v) ? Math.min(c[1], Math.max(c[0], v)) : v;
          }
          return out;
        }),
      resetKeys: (keys) => set(() => Object.fromEntries(keys.map((k) => [k, DEFAULTS[k]]))),
      resetAll: () => set(() => ({ ...DEFAULTS })),
    }),
    { name: "drone-unseen-v2", storage: createJSONStorage(() => sessionStorage), version: 2 }
  )
);

/** Common simulation parameter bundle. */
export const simParams = (s) => ({ rpm: s.rpm, blades: s.blades, K: s.K, delta: s.delta, beta: s.beta, tC: s.tC, rh: s.rh });
