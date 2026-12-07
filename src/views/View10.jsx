import { lazy, Suspense, useEffect, useMemo, useRef, useState } from "react";
import { Link } from "react-router-dom";
import * as d3 from "d3";
import ViewLayout from "../components/ViewLayout.jsx";
import { Section, ResetButton, Formula, Readout, Seg } from "../components/ui.jsx";
import { useRealData, catLabel } from "../data/realData.js";
import { useStore, simParams } from "../store.js";
import { wilson, auc } from "../model/metrics.js";
import { slantDistance } from "../model/physics.js";
import { useWidth, AxisBottom, AxisLeft } from "../charts/common.jsx";
import { CLIP_SETS } from "../components/ClipCard.jsx";
import { useBackground } from "./useNoisyScene.js";

const Surface3D = lazy(() => import("../three/Surface3D.jsx"));
const DS = [2, 5, 10, 20, 35, 50, 75, 100, 150, 200, 300, 500];
const SNRS = [-20, -15, -10, -5, 0, 5, 10, 15, 20, 25, 30];
const ramp = d3.interpolateRgb("#122036", "#7dd3fc");

function Heatmap({ grid, runs, current, onPick }) {
  const [ref, width] = useWidth();
  const [hover, setHover] = useState(null);
  const m = { l: 56, r: 12, t: 10, b: 44 };
  const height = 360;
  const iw = width - m.l - m.r;
  const ih = height - m.t - m.b;
  const x = d3.scaleBand().domain(DS).range([0, iw]).padding(0.04);
  const y = d3.scaleBand().domain([...SNRS].reverse()).range([0, ih]).padding(0.04);
  const ci = (p) => wilson(Math.round(p * runs), runs);
  const cur = { d: DS.reduce((a, b) => (Math.abs(Math.log(b) - Math.log(current.d)) < Math.abs(Math.log(a) - Math.log(current.d)) ? b : a)), snr: SNRS.reduce((a, b) => (Math.abs(b - current.snr) < Math.abs(a - current.snr) ? b : a)) };
  return (
    <div ref={ref} style={{ position: "relative" }}>
      <svg className="chart" width={width} height={height}>
        <g transform={`translate(${m.l},${m.t})`}>
          {SNRS.map((snr, j) =>
            DS.map((d, i) => {
              const p = grid[j * DS.length + i];
              return (
                <rect key={`${i}-${j}`} x={x(d)} y={y(snr)} width={x.bandwidth()} height={y.bandwidth()} rx={3} fill={Number.isFinite(p) ? ramp(p) : "var(--surface-2)"}
                  stroke={hover && hover.i === i && hover.j === j ? "#fff" : "none"} strokeWidth={2} style={{ cursor: "pointer" }}
                  onMouseEnter={() => Number.isFinite(p) && setHover({ i, j, d, snr, p, px: x(d) + m.l, py: y(snr) + m.t })} onMouseLeave={() => setHover(null)}
                  onClick={() => onPick(d, snr)} />
              );
            })
          )}
          <rect x={x(cur.d) - 2} y={y(cur.snr) - 2} width={x.bandwidth() + 4} height={y.bandwidth() + 4} rx={4} fill="none" stroke="var(--amber)" strokeWidth={3} pointerEvents="none" />
          <text x={x(cur.d) + x.bandwidth() / 2} y={y(cur.snr) + y.bandwidth() / 2} dy="0.35em" textAnchor="middle" style={{ fill: "var(--amber)", fontWeight: 800 }} pointerEvents="none">◆</text>
          {SNRS.map((snr) => (
            <text key={snr} x={-8} y={y(snr) + y.bandwidth() / 2} dy="0.32em" textAnchor="end">{snr}</text>
          ))}
          {DS.map((d) => (
            <text key={d} x={x(d) + x.bandwidth() / 2} y={ih + 16} textAnchor="middle">{d}</text>
          ))}
          <text className="axis-title" x={iw / 2} y={ih + 36} textAnchor="middle">ground distance d (m), uneven steps</text>
          <text className="axis-title" transform={`translate(-42,${ih / 2}) rotate(-90)`} textAnchor="middle">noise level as SNR at 10 m (dB)</text>
        </g>
      </svg>
      {hover && (
        <div className="tooltip" style={{ left: Math.min(hover.px + 20, width - 220), top: hover.py }}>
          <div className="mono">d = {hover.d} m · SNR₁₀ = {hover.snr} dB</div>
          <div className="mono"><b>P(detect) = {(hover.p * 100).toFixed(0)}%</b></div>
          <div className="muted mono">95% CI [{(ci(hover.p)[0] * 100).toFixed(0)}, {(ci(hover.p)[1] * 100).toFixed(0)}]% · {runs} runs</div>
          <div className="muted">click to set Views 3 and 5 here</div>
        </div>
      )}
      <div className="legend" style={{ alignItems: "center", marginLeft: m.l }}>
        <span className="mono small">0%</span>
        <span style={{ width: 160, height: 10, borderRadius: 3, background: `linear-gradient(90deg, ${d3.range(0, 1.01, 0.1).map(ramp).join(",")})` }} />
        <span className="mono small">100%</span>
        <span className="muted small">P(detect): share of runs flagged “drone”</span>
        <span><span style={{ color: "var(--amber)" }}>◆</span> your current settings</span>
      </div>
    </div>
  );
}

export default function View10() {
  const s = useStore();
  const set = s.set;
  const { data } = useRealData();
  const bg = useBackground(s.noiseType);
  const [runs, setRuns] = useState(40);
  const [state, setState] = useState({ grid: null, fa: null, faN: 0, progress: 0, running: false });
  const [seed, setSeed] = useState(1);
  const [mode3d, setMode3d] = useState(false);
  const worker = useRef(null);
  const needsBg = ["engine", "rain", "realwind"].includes(s.noiseType);

  useEffect(() => {
    if (needsBg && !bg) return;
    worker.current?.terminate();
    const w = new Worker(new URL("../workers/montecarlo.worker.js", import.meta.url), { type: "module" });
    worker.current = w;
    setState((o) => ({ ...o, running: true, progress: 0 }));
    w.onmessage = (e) => {
      if (e.data.type === "progress") setState((o) => ({ ...o, grid: e.data.grid, progress: e.data.done / e.data.total }));
      else setState({ grid: e.data.grid, fa: e.data.fa, faN: e.data.faN, progress: 1, running: false });
    };
    w.postMessage({ params: simParams(s), ds: DS, snrs: SNRS, runs, tau: s.tau, h: s.h, noiseType: s.noiseType, u: s.u, bg: needsBg ? bg : null, seed: seed * 100000 });
    return () => w.terminate();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [s.rpm, s.blades, s.K, s.delta, s.beta, s.tC, s.rh, s.h, s.tau, s.noiseType, s.u, bg, runs, seed]);

  // ---- View 1 guesses vs detector vs truth ----
  const guessRows = useMemo(() => {
    if (!data) return [];
    return CLIP_SETS.flat()
      .filter((id) => s.guesses[id]?.guess)
      .map((id) => {
        const r = data.rows.find((q) => q.id === id);
        const g = s.guesses[id];
        return { r, g, you: (g.guess === "drone") === !!r.label, det: r.R > s.tau === !!r.label };
      });
  }, [data, s.guesses, s.tau]);
  const youRight = guessRows.filter((q) => q.you).length;
  const detRight = guessRows.filter((q) => q.det).length;
  const confRight = d3.mean(guessRows.filter((q) => q.you), (q) => q.g.conf);
  const confWrong = d3.mean(guessRows.filter((q) => !q.you), (q) => q.g.conf);

  // ---- real-data findings ----
  const findings = useMemo(() => {
    if (!data) return null;
    const t = data.rows.filter((r) => r.test);
    const y = t.map((r) => r.label);
    const per = (cat) => {
      const rows = t.filter((r) => r.category === cat);
      return rows.filter((r) => r.R > s.tau).length / rows.length;
    };
    return {
      a40: auc(t.map((r) => r.R), y), a100: auc(t.map((r) => r.R100), y), aL: auc(t.map((r) => r.rms), y), aB: auc(t.map((r) => r.low), y),
      bebop: per("Bebop drone"), mambo: per("Mambo drone"), heli: per("helicopter"), engine: per("engine"),
    };
  }, [data, s.tau]);

  const r = slantDistance(s.d, s.h);
  const grid3 = useMemo(() => (state.grid ? { values: state.grid, rows: SNRS.length, cols: DS.length } : null), [state.grid]);

  const stage = (
    <>
      <div className="card">
        <div className="card-title">
          <span>Failure map: where does the detector still hear the drone?</span>
          <div className="seg" style={{ width: 160 }}>
            <button aria-pressed={!mode3d} onClick={() => setMode3d(false)}>2D</button>
            <button aria-pressed={mode3d} onClick={() => setMode3d(true)}>3D</button>
          </div>
        </div>
        <div className="card-sub">
          Each cell: {runs} simulated 0.25 s frames with fresh {s.noiseType} noise, drone at altitude {s.h} m, threshold τ = {s.tau.toFixed(2)}.
          Bright = usually detected; dark = usually missed. {state.running && <b>Computing… {(state.progress * 100).toFixed(0)}%</b>}
        </div>
        {!state.grid ? (
          <div className="loading">Running Monte Carlo… {(state.progress * 100).toFixed(0)}%</div>
        ) : mode3d && !state.running ? (
          <Suspense fallback={<div className="loading">Loading 3D…</div>}>
            <Surface3D values={grid3.values} rows={grid3.rows} cols={grid3.cols} xLabel="distance" yLabel="SNR at 10 m" zLabel="P(detect)" interp={ramp}
              xTicks={[{ pos: 0, label: "2 m" }, { pos: 0.5, label: "75 m" }, { pos: 1, label: "500 m" }]} yTicks={[{ pos: 0, label: "−20 dB" }, { pos: 1, label: "+30 dB" }]} />
          </Suspense>
        ) : (
          <Heatmap grid={state.grid} runs={runs} current={{ d: s.d, snr: s.snrRef }} onPick={(d, snr) => set({ d, snrRef: snr })} />
        )}
        {state.fa !== null && (
          <div className="notice" style={{ marginTop: 10 }}>
            With <b>no drone at all</b>, the same noise is flagged in <b>{(state.fa * 100).toFixed(1)}%</b> of {state.faN} runs
            (95% CI {(wilson(Math.round(state.fa * state.faN), state.faN)[0] * 100).toFixed(1)} to {(wilson(Math.round(state.fa * state.faN), state.faN)[1] * 100).toFixed(1)}%).
            The score is a ratio, so turning the noise up or down does not change this false alarm rate.
          </div>
        )}
      </div>

      <div className="grid-2">
        <div className="card">
          <div className="card-title">Closing the loop: your View 1 guesses</div>
          {!guessRows.length ? (
            <div className="notice">You have not made any guesses yet. <Link to="/drone-or-not">Go to View 1</Link>, then come back.</div>
          ) : (
            <>
              <table className="ptable">
                <thead><tr><th>Clip (revealed)</th><th>You</th><th>Detector</th><th>Truth</th></tr></thead>
                <tbody>
                  {guessRows.map(({ r: row, g, you, det }) => (
                    <tr key={row.id}>
                      <td>{catLabel(row.category)}</td>
                      <td style={{ color: you ? "var(--good)" : "var(--alarm)" }}>{you ? "✓" : "✗"} {g.guess === "drone" ? "drone" : "not"} ({g.conf}%)</td>
                      <td style={{ color: det ? "var(--good)" : "var(--alarm)" }}>{det ? "✓" : "✗"} R = {row.R.toFixed(2)}</td>
                      <td>{row.label ? "drone" : "not drone"}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
              <div className="readouts" style={{ marginTop: 10 }}>
                <Readout k="You" v={`${youRight}/${guessRows.length}`} />
                <Readout k={`Detector (τ ${s.tau.toFixed(2)})`} v={`${detRight}/${guessRows.length}`} />
              </div>
              <p className="small muted" style={{ marginTop: 8 }}>
                Your average confidence when right: {confRight ? `${confRight.toFixed(0)}%` : "n/a"}; when wrong: {confWrong ? `${confWrong.toFixed(0)}%` : "n/a"}. Three clips cannot rank you against the detector: its rates on thousands of clips are in View 9.
              </p>
            </>
          )}
        </div>
        <div className="card">
          <div className="card-title">What the real data told us</div>
          {findings ? (
            <table className="ptable">
              <tbody>
                <tr><td><b>H1</b> search range</td><td>Supported. Searching from 40 Hz instead of 100 Hz lifts the test AUC from {findings.a100.toFixed(2)} to {findings.a40.toFixed(2)}. Drone hum in these clips is strongest near 50 Hz.</td></tr>
                <tr><td><b>H2</b> harmonic confusers</td><td>Partly. At τ = {s.tau.toFixed(2)}, {(findings.engine * 100).toFixed(0)}% of engines and {(findings.heli * 100).toFixed(0)}% of helicopters are flagged. Harmonic sounds look like drones to a harmonic score.</td></tr>
                <tr><td><b>H3</b> recording conditions</td><td>Not the main driver here: loudness-only AUC {findings.aL.toFixed(2)}, low-band-only {findings.aB.toFixed(2)}. But only two drone models, both indoors, so we cannot rule it out.</td></tr>
                <tr><td><b>Models differ</b></td><td>Detection rate: Mambo {(findings.mambo * 100).toFixed(0)}%, Bebop {(findings.bebop * 100).toFixed(0)}%. One threshold does not fit every drone.</td></tr>
              </tbody>
            </table>
          ) : (
            <div className="loading">Loading…</div>
          )}
        </div>
      </div>

      <div className="card">
        <div className="card-title">What this story does not show</div>
        <div className="grid-3" style={{ marginTop: 8 }}>
          {[
            ["Echoes and terrain", "The simulation is a point source in open air: no ground reflection, buildings or hills."],
            ["Multiple drones", "Two drones with similar f₀ would merge into one comb."],
            ["Microphone arrays", "One microphone cannot tell direction; arrays can, and reject noise better."],
            ["Indoor vs. outdoor", "All real drone clips were recorded indoors; other clips came from elsewhere."],
            ["Only two drone models", "Parrot Bebop and Mambo. Larger drones hum lower and louder."],
            ["Calibrated loudness", "Real clips are in dBFS, not sound pressure; they never appear on the View 3 ladder."],
          ].map(([t, d]) => (
            <div key={t} className="key-item">
              <div className="t" style={{ marginTop: 0 }}>{t}</div>
              {d}
            </div>
          ))}
        </div>
      </div>
    </>
  );

  const controls = (
    <>
      <Section title="Monte Carlo">
        <Seg label="Runs per cell" value={runs} onChange={setRuns} options={[{ value: 20, label: "20" }, { value: 40, label: "40" }, { value: 100, label: "100" }, { value: 200, label: "200" }]} />
        <div className="ctrl-help" style={{ marginTop: -6 }}>More runs, narrower intervals, slower (200 takes a while).</div>
        <button className="btn" onClick={() => setSeed(seed + 1)} disabled={state.running}>↻ Rerun with new random noise</button>
        <div className="ctrl-help">The map wobbles a little each rerun: that wobble is the uncertainty.</div>
      </Section>
      <Section title="Current scenario">
        <div className="readouts">
          <Readout k="Distance d" v={s.d} u="m" />
          <Readout k="Slant r" v={r.toFixed(0)} u="m" />
          <Readout k="SNR at 10 m" v={s.snrRef} u="dB" />
          <Readout k="Threshold τ" v={s.tau.toFixed(2)} />
        </div>
        <div className="ctrl-help" style={{ marginTop: 8 }}>Altitude, noise type, rotor and τ come from Views 2, 3, 5 and 8. Click a cell to move Views 3 and 5 there.</div>
        <div style={{ marginTop: 10 }}><ResetButton keys={["d", "snrRef"]} label="Reset d and SNR" /></div>
      </Section>
    </>
  );

  return (
    <ViewLayout
      n={10}
      lead={<>We can now answer the second half of the question: <strong>when does it fail?</strong> The map sweeps distance and noise together; the real data adds what the simulation cannot. Then we check your opening guesses and say plainly what this story leaves out.</>}
      stage={stage}
      controls={controls}
      formula={
        <Formula
          items={[
            `P(\\text{detect} \\mid d, \\text{SNR}_{10}) \\approx \\frac{\\#\\{R > \\tau\\}}{${runs}}`,
            `\\text{SNR}_{\\text{mic}} = \\text{SNR}_{10} - 20\\log_{10}\\tfrac{r}{10} - \\alpha\\tfrac{r - 10}{1000}`,
          ]}
        />
      }
      data={
        <>
          <ul>
            <li><strong>Simulation</strong> (map): the View 2 rotor at each distance with View 3 altitude and air, View 5 noise type, scored by the View 8 detector. Runs in a background worker.</li>
            <li><strong>Real recordings</strong> (findings): the test split from View 9.</li>
            <li><strong>Your guesses</strong>: saved in this browser tab from View 1.</li>
          </ul>
        </>
      }
      params={[
        { name: "Distance", sym: "d", value: "2–500 m", effect: "Columns of the map; farther, weaker drone." },
        { name: "Noise level", sym: "SNR₁₀", value: "−20 to +30 dB", effect: "Rows of the map; lower, more noise." },
        { name: "Threshold", sym: "τ", value: s.tau.toFixed(2), effect: "Higher τ shrinks the bright region and the false alarm rate." },
        { name: "Altitude / noise / rotor", sym: "h, n, f₀", value: `${s.h} m, ${s.noiseType}`, effect: "Reshape the whole map." },
        { name: "Runs per cell", sym: "n", value: runs, effect: "Sets the width of each cell's confidence interval." },
      ]}
      howTo={
        <ul>
          <li>Read the map like a weather map: <strong>bright</strong> is safe detection, <strong>dark</strong> is failure.</li>
          <li>The boundary between them is where the detector stops working. Moving down (noisier) or right (farther) crosses it.</li>
          <li>The amber diamond is where your current settings sit.</li>
        </ul>
      }
      remember={<>A microphone hears a drone through its regular harmonics, until distance, noise, motion or a harmonic look-alike gets in the way. Knowing where it fails is as important as knowing that it works.</>}
    />
  );
}
