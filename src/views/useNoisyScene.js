// Shared by Views 5, 6, 7, 8 and 10: the drone signal at the listener mixed with the chosen noise.
import { useEffect, useMemo, useState } from "react";
import { useStore, simParams } from "../store.js";
import { droneSignal, passBy, makeNoise, fromBackground, referenceRms, windScale, snrDb } from "../model/synth.js";
import { power } from "../model/dsp.js";
import { slantDistance } from "../model/physics.js";
import { loadWav } from "../model/wav.js";

export const NOISE_TYPES = [
  { value: "white", label: "White", real: false, title: "Equal power at every frequency (synthetic)" },
  { value: "pink", label: "Pink", real: false, title: "More power at low frequencies, like many natural sounds (synthetic)" },
  { value: "wind", label: "Wind ≈", real: false, illus: true, title: "Illustrative wind model: low-passed pink noise, power ∝ u⁴" },
  { value: "engine", label: "Engine", real: true, title: "Real ESC-50 engine recording" },
  { value: "rain", label: "Rain", real: true, title: "Real ESC-50 rain recording" },
  { value: "realwind", label: "Real wind", real: true, title: "Real ESC-50 wind recording" },
];

const BG = { engine: "/audio/bg_engine.wav", rain: "/audio/bg_rain.wav", realwind: "/audio/bg_wind.wav" };

export function useBackground(type) {
  const [bg, setBg] = useState(null);
  useEffect(() => {
    let alive = true;
    if (!BG[type]) {
      setBg(null);
      return;
    }
    loadWav(BG[type]).then((w) => alive && setBg(w.x));
    return () => {
      alive = false;
    };
  }, [type]);
  return bg;
}

/** Unit-RMS noise of the requested type (null while a real background is loading). */
export function noiseOf(type, n, bg, seed = 11) {
  if (BG[type]) return bg ? fromBackground(bg, n, seed) : null;
  return makeNoise(type, n, seed);
}

/**
 * Builds { signal, noise, mix, snrMic, noiseRms, r, ready } for the current store state.
 * seconds: length; moving: use the View 4 pass-by instead of a hovering drone.
 */
export function useNoisyScene({ seconds = 2, moving = false, seed = 11 } = {}) {
  const s = useStore();
  const bg = useBackground(s.noiseType);
  const r = slantDistance(s.d, s.h);
  const sp = simParams(s);
  const signal = useMemo(() => {
    if (moving) {
      const pb = passBy({ ...sp, v: s.v, closest: Math.max(r, 1), seconds: Math.max(seconds, 2) });
      return pb.x.subarray(0, Math.round(seconds * 16000));
    }
    return droneSignal({ ...sp, r, seconds });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [s.rpm, s.blades, s.K, s.delta, s.beta, s.tC, s.rh, r, seconds, moving, s.v]);
  const refRms = useMemo(() => referenceRms(sp) || 0.05, [s.rpm, s.blades, s.K, s.delta, s.beta, s.tC, s.rh]); // eslint-disable-line react-hooks/exhaustive-deps
  const unit = useMemo(() => noiseOf(s.noiseType, signal.length, bg, seed), [s.noiseType, signal.length, bg, seed]);
  const noiseRms = (refRms / Math.pow(10, s.snrRef / 20)) * (s.noiseType === "wind" ? windScale(s.u) : 1);
  const out = useMemo(() => {
    if (!unit) return null;
    const noise = new Float64Array(signal.length);
    const mix = new Float64Array(signal.length);
    for (let i = 0; i < signal.length; i++) {
      noise[i] = unit[i] * noiseRms;
      mix[i] = (s.droneOn ? signal[i] : 0) + noise[i];
    }
    return { noise, mix };
  }, [unit, noiseRms, signal, s.droneOn]);
  const ps = power(signal);
  const pn = out ? power(out.noise) : 1;
  return { s, r, signal, noise: out?.noise, mix: out?.mix, ready: !!out, snrMic: snrDb(ps, pn), noiseRms, refRms, ps, pn };
}
