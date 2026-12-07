// Loads the REAL RECORDING data produced by data-pipeline/prepare_data.py.
import { useEffect, useState } from "react";

let promise = null;

export function loadRealData() {
  if (!promise) {
    promise = Promise.all([
      fetch("/data/clips.json").then((r) => r.json()),
      fetch("/data/spectra.bin").then((r) => r.arrayBuffer()),
      fetch("/data/summary.json").then((r) => r.json()),
    ]).then(([clips, spec, summary]) => {
      const F = clips.fields;
      const at = Object.fromEntries(F.map((f, i) => [f, i]));
      const bytes = new Uint8Array(spec);
      const bins = summary.spectrum.bins;
      const rows = clips.rows.map((r, i) => ({
        index: i,
        id: r[at.clip_id],
        parent: r[at.parent_id],
        label: r[at.label],
        category: clips.categories[r[at.category]],
        dur: r[at.dur_s],
        rms: r[at.rms_dbfs],
        peak: r[at.peak_hz],
        low: r[at.low_frac],
        R: r[at.R],
        f0: r[at.f0_hat],
        R100: r[at.R100],
        f0_100: r[at.f0_hat100],
        test: r[at.split] === 1,
        audio: r[at.audio] ? `/audio/${r[at.audio]}` : null,
      }));
      const spectrum = (row) => {
        const out = new Float32Array(bins);
        for (let b = 0; b < bins; b++) out[b] = (bytes[row.index * bins + b] / 255) * summary.spectrum.range_db - summary.spectrum.range_db;
        return out;
      };
      return { rows, categories: clips.categories, summary, spectrum, hzPerBin: summary.spectrum.hz_per_bin };
    });
  }
  return promise;
}

export function useRealData() {
  const [state, setState] = useState({ data: null, error: null });
  useEffect(() => {
    let alive = true;
    loadRealData()
      .then((data) => alive && setState({ data, error: null }))
      .catch((error) => alive && setState({ data: null, error }));
    return () => {
      alive = false;
    };
  }, []);
  return state;
}

/** Friendly label for a category. */
export const catLabel = (c) => c.charAt(0).toUpperCase() + c.slice(1);
