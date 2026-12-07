import { lazy, Suspense, useMemo, useState } from "react";
import ViewLayout from "../components/ViewLayout.jsx";
import { Seg, Section, ResetButton, Formula, Readout, PlayButton } from "../components/ui.jsx";
import { stft } from "../model/dsp.js";
import { bladePassFreq } from "../model/physics.js";
import { passBy } from "../model/synth.js";
import { simParams } from "../store.js";
import Spectrogram from "../charts/Spectrogram.jsx";
import { useNoisyScene } from "./useNoisyScene.js";

const Surface3D = lazy(() => import("../three/Surface3D.jsx"));
const KEYS = ["nShort", "nLong", "hopFrac", "winType"];
const NS = [128, 256, 512, 1024, 2048, 4096, 8192];

export function dbRangeOf(spec, span = 70) {
  let mx = -Infinity;
  for (let i = 0; i < spec.data.length; i++) if (spec.data[i] > mx) mx = spec.data[i];
  return [Math.round(mx - span), Math.round(mx)];
}

/** Down-sample a spectrogram into a rows (frequency) x cols (time) grid in [0, 1] for the 3D surface. */
export function toGrid(spec, maxHz, range, rows = 90, cols = 110) {
  const bins = Math.min(spec.bins, Math.floor(maxHz / spec.df) + 1);
  const R = Math.min(rows, bins);
  const C = Math.min(cols, spec.frames);
  const out = new Float32Array(R * C);
  for (let r = 0; r < R; r++) {
    const b0 = Math.floor((r * bins) / R), b1 = Math.max(b0 + 1, Math.floor(((r + 1) * bins) / R));
    for (let c = 0; c < C; c++) {
      const f0 = Math.floor((c * spec.frames) / C), f1 = Math.max(f0 + 1, Math.floor(((c + 1) * spec.frames) / C));
      let m = -Infinity;
      for (let f = f0; f < f1; f++) for (let b = b0; b < b1; b++) m = Math.max(m, spec.data[f * spec.bins + b]);
      out[r * C + c] = (m - range[0]) / (range[1] - range[0]);
    }
  }
  return { values: out, rows: R, cols: C };
}

export default function View6() {
  const sc = useNoisyScene({ seconds: 2 });
  const { s } = sc;
  const set = s.set;
  const [source, setSource] = useState("noisy");
  const [mode3d, setMode3d] = useState(false);
  const [which3d, setWhich3d] = useState("long");
  const f0 = bladePassFreq(s.rpm, s.blades);
  const sel = Math.min(s.selectedK, s.K);
  const maxHz = Math.max(500, Math.min(8000, Math.ceil((s.K * f0 * 1.15) / 250) * 250));

  const pass = useMemo(() => (source === "passby" ? passBy({ ...simParams(s), v: s.v, closest: s.closest, seconds: 4 }).x : null), [source, s.rpm, s.blades, s.K, s.delta, s.beta, s.v, s.closest]); // eslint-disable-line react-hooks/exhaustive-deps
  const x = source === "clean" ? sc.signal : source === "passby" ? pass : sc.mix;
  const t0 = source === "passby" ? -2 : 0;

  const hopS = Math.max(16, Math.round(s.nShort * s.hopFrac));
  const hopL = Math.max(16, Math.round(s.nLong * s.hopFrac));
  const specS = useMemo(() => (x ? stft(x, { n: s.nShort, hop: hopS, type: s.winType, maxHz }) : null), [x, s.nShort, hopS, s.winType, maxHz]);
  const specL = useMemo(() => (x ? stft(x, { n: s.nLong, hop: hopL, type: s.winType, maxHz }) : null), [x, s.nLong, hopL, s.winType, maxHz]);
  const range = specL ? dbRangeOf(specL) : [-90, -20];
  const grid = useMemo(() => {
    const sp = which3d === "long" ? specL : specS;
    return sp && mode3d ? toGrid(sp, maxHz, dbRangeOf(sp, 40)) : null;
  }, [mode3d, which3d, specL, specS, maxHz]);

  const overlays = [{ f: sel * f0, label: `${sel}·f₀ = ${(sel * f0).toFixed(0)} Hz`, color: "var(--amber)", dashed: true }];
  const dfS = 16000 / s.nShort, dtS = (s.nShort / 16000) * 1000;
  const dfL = 16000 / s.nLong, dtL = (s.nLong / 16000) * 1000;

  const stage = (
    <>
      <div className="card">
        <div className="card-title">
          <span>Same sound, two window lengths</span>
          <div className="seg" style={{ width: 230 }}>
            <button aria-pressed={!mode3d} onClick={() => setMode3d(false)}>2D (exact reading)</button>
            <button aria-pressed={mode3d} onClick={() => setMode3d(true)}>3D terrain</button>
          </div>
        </div>
        <div className="card-sub">Identical axes and one shared colour scale. Only the window length differs, so any difference you see comes from that choice.</div>
        {!specS ? (
          <div className="loading">Loading…</div>
        ) : !mode3d ? (
          <div className="grid-2">
            <div>
              <div className="small" style={{ marginBottom: 4 }}><b style={{ color: "var(--accent)" }}>Short window</b> N = {s.nShort} · sharp in time, blurry in pitch</div>
              <Spectrogram spec={specS} maxHz={maxHz} height={300} overlays={overlays} dbRange={range} t0={t0} showLegend={false} />
            </div>
            <div>
              <div className="small" style={{ marginBottom: 4 }}><b style={{ color: "var(--accent)" }}>Long window</b> N = {s.nLong} · sharp in pitch, blurry in time</div>
              <Spectrogram spec={specL} maxHz={maxHz} height={300} overlays={overlays} dbRange={range} t0={t0} showLegend={false} />
            </div>
          </div>
        ) : (
          <>
            <div className="btn-row" style={{ marginBottom: 8 }}>
              <div className="seg" style={{ width: 280 }}>
                <button aria-pressed={which3d === "short"} onClick={() => setWhich3d("short")}>Short window</button>
                <button aria-pressed={which3d === "long"} onClick={() => setWhich3d("long")}>Long window</button>
              </div>
            </div>
            <Suspense fallback={<div className="loading">Loading 3D…</div>}>
              {grid && (
                <Surface3D values={grid.values} rows={grid.rows} cols={grid.cols} xLabel="time" yLabel="frequency" zLabel="power"
                  xTicks={[{ pos: 0, label: `${t0}s` }, { pos: 1, label: `${t0 + x.length / 16000}s` }]}
                  yTicks={[{ pos: (sel * f0) / maxHz, label: `${sel}f₀ = ${(sel * f0).toFixed(0)} Hz` }, { pos: 1, label: `${maxHz} Hz` }]} />
              )}
            </Suspense>
            <div className="small muted" style={{ marginTop: 6 }}>Height and colour both show power (top 40 dB only, so the noise floor stays flat). Harmonics become ridges running along time. Use the 2D view to read exact values.</div>
          </>
        )}
        <div style={{ marginTop: 6 }}>
          <span className="legend"><span><span className="ln" style={{ borderColor: "var(--amber)", borderTopStyle: "dashed" }} />selected harmonic from View 2</span></span>
        </div>
        <div className="legend" style={{ marginTop: 6, alignItems: "center" }}>
          <span className="mono small">{range[0]}</span>
          <span style={{ width: 160, height: 10, borderRadius: 3, background: "linear-gradient(90deg,#440154,#482878,#3e4989,#31688e,#26828e,#1f9e89,#35b779,#6ece58,#b5de2b,#fde725)" }} />
          <span className="mono small">{range[1]}</span>
          <span className="muted small">power (dB), viridis, shared by both panels</span>
        </div>
      </div>
      <div className="card">
        <div className="card-title">The trade-off, in numbers</div>
        <div className="card-sub">A window of N samples lasts N/f<sub>s</sub> seconds and splits frequency into steps of f<sub>s</sub>/N. You cannot shrink both at once: their product is always 1.</div>
        <TradeOff nS={s.nShort} nL={s.nLong} f0={f0} beat={f0 * s.delta * sel} />
      </div>
    </>
  );

  const controls = (
    <>
      <Section title="Sound to analyse">
        <Seg value={source} onChange={setSource} options={[{ value: "noisy", label: "Drone + noise" }, { value: "clean", label: "Drone only" }, { value: "passby", label: "Pass-by" }]} />
        <div className="ctrl-help" style={{ marginTop: -6 }}>Noise and distance come from Views 3 and 5; the pass-by from View 4.</div>
        <div style={{ marginTop: 10 }}>
          <PlayButton id="v6" label="Play this sound" getSamples={() => x && { x }} />
        </div>
      </Section>
      <Section title="Window">
        <Seg label="Short window N (samples)" value={s.nShort} onChange={(v) => set({ nShort: Math.min(v, s.nLong) })} options={NS.slice(0, 5).map((n) => ({ value: n, label: String(n) }))} />
        <Seg label="Long window N (samples)" value={s.nLong} onChange={(v) => set({ nLong: Math.max(v, s.nShort) })} options={NS.slice(3).map((n) => ({ value: n, label: String(n) }))} />
        <Seg label="Hop H (fraction of N)" value={s.hopFrac} onChange={(v) => set({ hopFrac: v })} options={[{ value: 0.125, label: "1/8" }, { value: 0.25, label: "1/4" }, { value: 0.5, label: "1/2" }, { value: 1, label: "1" }]} />
        <Seg label="Window shape" value={s.winType} onChange={(v) => set({ winType: v })} options={[{ value: "hann", label: "Hann" }, { value: "rect", label: "Rectangular" }]} />
        <div className="ctrl-help">Rectangular leaks energy into neighbouring frequencies: watch the stripes smear sideways.</div>
      </Section>
      <Section title="Resolution">
        <div className="readouts">
          <Readout k="Short Δf" v={dfS.toFixed(1)} u="Hz" />
          <Readout k="Short Δt" v={dtS.toFixed(0)} u="ms" />
          <Readout k="Long Δf" v={dfL.toFixed(1)} u="Hz" />
          <Readout k="Long Δt" v={dtL.toFixed(0)} u="ms" />
        </div>
        <div style={{ marginTop: 10 }}><ResetButton keys={KEYS} /></div>
      </Section>
    </>
  );

  return (
    <ViewLayout
      n={6}
      lead={<>A <strong>spectrogram</strong> slices the sound into short windows and measures how much of each pitch is in each slice. The drone's harmonics appear as <strong>horizontal stripes</strong> that the waveform hid. But every spectrogram is a <strong>choice of settings</strong>.</>}
      stage={stage}
      controls={controls}
      formula={
        <Formula
          items={[
            `\\Delta f = \\frac{f_s}{N} = \\frac{16000}{${s.nLong}} = ${dfL.toFixed(2)}\\,\\text{Hz}`,
            `\\Delta t = \\frac{N}{f_s} = \\frac{${s.nShort}}{16000} = ${dtS.toFixed(0)}\\,\\text{ms}`,
            `\\Delta f \\cdot \\Delta t = 1`,
          ]}
        />
      }
      data={
        <>
          <p><strong>Simulated</strong> sound from earlier views (choose above): the drone at your View 3 distance, mixed with your View 5 noise, or the View 4 pass-by.</p>
          <ul>
            <li>Short-time Fourier transform computed in the browser (our tested <code>model</code> module, not Web Audio).</li>
            <li>Power in dB, coloured with the perceptually uniform viridis scale.</li>
          </ul>
        </>
      }
      params={[
        { name: "Short window", sym: "N", value: `${s.nShort}`, effect: "Left panel: smaller N, thinner time slices, fatter pitch blocks." },
        { name: "Long window", sym: "N", value: `${s.nLong}`, effect: "Right panel: larger N separates close pitches (even two rotors)." },
        { name: "Hop", sym: "H", value: `${hopS} / ${hopL}`, effect: "How far each window moves; smaller hop, smoother picture, same resolution." },
        { name: "Window shape", sym: "w[n]", value: s.winType, effect: "Hann tapers the edges; rectangular leaks energy sideways." },
        { name: "Selected harmonic", sym: "k", value: `${sel}`, effect: "Amber guide line at k·f₀." },
      ]}
      howTo={
        <ul>
          <li>Time runs <strong>left to right</strong>, pitch <strong>bottom to top</strong>, colour is power (yellow strongest).</li>
          <li>A steady drone draws <strong>evenly spaced horizontal stripes</strong> at f₀, 2f₀, 3f₀…</li>
          <li>Noise fills the picture with speckle; stripes that survive above it are what a detector can find.</li>
          <li>Hover any pixel for its exact time, frequency and power.</li>
        </ul>
      }
      remember={<>A longer window gives sharper pitch but blurrier time. There is no free lunch: Δf × Δt = 1.</>}
    />
  );
}

function TradeOff({ nS, nL, f0, beat }) {
  const rows = [128, 256, 512, 1024, 2048, 4096, 8192];
  return (
    <table className="ptable">
      <thead>
        <tr><th>N</th><th>Δt (ms)</th><th>Δf (Hz)</th><th>Separates two rotors ({beat.toFixed(1)} Hz apart)?</th><th>Bins between harmonics</th></tr>
      </thead>
      <tbody>
        {rows.map((n) => {
          const df = 16000 / n;
          const used = n === nS ? "short" : n === nL ? "long" : null;
          return (
            <tr key={n} style={used ? { background: "var(--accent-dim)" } : null}>
              <td className="val">{n}{used && <span className="muted"> ({used})</span>}</td>
              <td className="val">{((n / 16000) * 1000).toFixed(0)}</td>
              <td className="val">{df.toFixed(1)}</td>
              <td>{beat > 2 * df ? "yes" : "no, they blur together"}</td>
              <td className="val">{(f0 / df).toFixed(1)}</td>
            </tr>
          );
        })}
      </tbody>
    </table>
  );
}
