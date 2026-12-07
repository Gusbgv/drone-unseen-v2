import { useMemo, useState } from "react";
import { Link } from "react-router-dom";
import ViewLayout from "../components/ViewLayout.jsx";
import { Slider, Seg, Section, PlayButton, ResetButton, Formula, Toggle } from "../components/ui.jsx";
import ClipCard from "../components/ClipCard.jsx";
import { useRealData, catLabel } from "../data/realData.js";
import { useStore, simParams } from "../store.js";
import { droneSignal, passBy, referenceRms, windScale } from "../model/synth.js";
import { detect } from "../model/detector.js";
import { spectrumDb } from "../model/dsp.js";
import { confusion } from "../model/metrics.js";
import { slantDistance, bladePassFreq } from "../model/physics.js";
import { ConfusionMatrix, RateLine, ScoreTimeline, ScoreStrip } from "../charts/decision.jsx";
import { Waveform, SpectrumLine, Legend } from "../charts/basic.jsx";
import { useBackground, noiseOf } from "./useNoisyScene.js";

const KEYS = ["tau", "source", "category", "selectedClip"];
const SECONDS = 8;
const FRAME = 4000; // 0.25 s frames

/** 8 s simulated stream: noise throughout, drone present from 2 s to 6 s. */
function useSimStream() {
  const s = useStore();
  const bg = useBackground(s.noiseType);
  const r = slantDistance(s.d, s.h);
  return useMemo(() => {
    const n = SECONDS * 16000;
    const sp = simParams(s);
    const sig = s.dopplerOn ? passBy({ ...sp, v: s.v, closest: r, seconds: SECONDS }).x : droneSignal({ ...sp, r, seconds: SECONDS });
    const unit = noiseOf(s.noiseType, n, bg, 21);
    if (!unit) return null;
    const noiseRms = ((referenceRms(sp) || 0.05) / Math.pow(10, s.snrRef / 20)) * (s.noiseType === "wind" ? windScale(s.u) : 1);
    const x = new Float64Array(n);
    const fade = 800;
    for (let i = 0; i < n; i++) {
      const t = i / 16000;
      let g = t >= 2 && t < 6 ? 1 : 0;
      if (g) g = Math.min(1, (i - 2 * 16000) / fade, (6 * 16000 - i) / fade);
      x[i] = g * sig[i] + unit[i] * noiseRms;
    }
    const frames = [];
    for (let st = 0; st + FRAME <= n; st += FRAME) {
      const d = detect(x.subarray(st, st + FRAME));
      const t0 = st / 16000;
      frames.push({ t0, t1: (st + FRAME) / 16000, R: d.R, f0Hat: d.f0Hat, truth: t0 >= 2 && t0 < 6 });
    }
    return { x, frames };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [s.rpm, s.blades, s.K, s.delta, s.beta, s.tC, s.rh, r, s.noiseType, s.snrRef, s.u, bg, s.dopplerOn, s.v]);
}

export default function View8() {
  const s = useStore();
  const set = s.set;
  const { data } = useRealData();
  const stream = useSimStream();
  const [frameSel, setFrameSel] = useState(10);
  const real = s.source === "real";
  const f0 = bladePassFreq(s.rpm, s.blades);

  // ---- simulation ----
  const simC = stream ? confusion(stream.frames.map((f) => f.R), stream.frames.map((f) => f.truth), s.tau) : null;
  const fr = stream?.frames[Math.min(frameSel, (stream?.frames.length ?? 1) - 1)];
  const frameX = useMemo(() => (stream && fr ? stream.x.slice(Math.round(fr.t0 * 16000), Math.round(fr.t1 * 16000)) : null), [stream, fr]);
  const frameSpec = useMemo(() => (frameX ? spectrumDb(frameX, 2048, 16000, 2000) : []), [frameX]);

  // ---- real ----
  const testRows = useMemo(() => (data ? data.rows.filter((r) => r.test) : []), [data]);
  const catCounts = useMemo(() => {
    const m = new Map();
    testRows.forEach((r) => m.set(r.category, (m.get(r.category) || 0) + 1));
    return m;
  }, [testRows]);
  const shown = useMemo(() => {
    if (s.category === "all") return testRows;
    // a non-drone category is shown against all test drones, so both rows of the strip stay meaningful
    if (s.category.includes("drone")) return testRows.filter((r) => r.category === s.category);
    return testRows.filter((r) => r.category === s.category || r.label === 1);
  }, [testRows, s.category]);
  const realC = confusion(shown.map((r) => r.R), shown.map((r) => r.label), s.tau);
  const selRow = data ? data.rows.find((r) => r.id === s.selectedClip) || shown.find((r) => r.audio) || shown[0] : null;
  const demo = testRows.filter((r) => r.audio);

  const stage = real ? (
    !data ? (
      <div className="card loading">Loading real recordings…</div>
    ) : (
      <>
        <div className="card">
          <div className="card-title">
            <span>{shown.length.toLocaleString()} real test clips{s.category !== "all" && (s.category.includes("drone") ? ` · ${catLabel(s.category)} only` : ` · ${catLabel(s.category)} vs. all test drones`)}: score and verdict</span>
            <span className="small muted">drag τ · click a dot to inspect</span>
          </div>
          <div className="card-sub">Each dot is one clip. Blue dots should sit right of the line (hits); orange dots left of it (correct rejections). Larger dots have audio you can play.</div>
          {shown.length ? <ScoreStrip rows={shown} tau={s.tau} onTau={(t) => set({ tau: t })} selectedId={selRow?.id} onSelect={(id) => set({ selectedClip: id })} /> : <div className="notice">No clips match this filter. The last valid chart is kept below.</div>}
          <Legend items={[{ label: "drone clip", color: "var(--drone)" }, { label: "not-drone clip", color: "var(--notdrone)" }]} />
        </div>
        <div className="grid-2">
          <div className="card">
            <div className="card-title">Confusion matrix at τ = {s.tau.toFixed(2)}</div>
            <div className="card-sub">Counts, not averages. Rates carry 95% Wilson intervals.</div>
            <ConfusionMatrix c={realC} />
            <div style={{ marginTop: 10 }}><RateLine c={realC} /></div>
          </div>
          <ClipCard row={selRow} data={data} showDetector tau={s.tau} selected />
        </div>
      </>
    )
  ) : !stream ? (
    <div className="card loading">Preparing the simulation…</div>
  ) : (
    <>
      <div className="card">
        <div className="card-title">
          <span>Score R over time (8 s of simulated listening)</span>
          <span className="small muted">drag the white τ line · click a bar</span>
        </div>
        <div className="card-sub">The drone is present only from 2 s to 6 s (shaded). Every 0.25 s the detector gives a score. Above τ means "drone". ✓ correct, ✗ wrong.</div>
        <ScoreTimeline frames={stream.frames} tau={s.tau} onTau={(t) => set({ tau: t })} selected={frameSel} onSelect={setFrameSel} />
        <Legend items={[{ label: "frame with drone", color: "var(--drone)" }, { label: "frame without drone", color: "var(--notdrone)" }, { label: "threshold τ", color: "#fff", line: true, dashed: true }]} />
      </div>
      <div className="grid-2">
        <div className="card">
          <div className="card-title">Confusion matrix at τ = {s.tau.toFixed(2)}</div>
          <div className="card-sub">{stream.frames.length} frames. Few frames means wide intervals.</div>
          <ConfusionMatrix c={simC} />
          <div style={{ marginTop: 10 }}><RateLine c={simC} /></div>
        </div>
        <div className="clip-card selected">
          <div className="clip-head">
            <div>
              <div className="clip-name">Frame {frameSel + 1}: {fr.t0.toFixed(2)} to {fr.t1.toFixed(2)} s</div>
              <div className="small muted">{fr.truth ? "drone present" : "noise only"} · why did the detector decide?</div>
            </div>
            <PlayButton id="v8-frame" label="Play" className="btn" getSamples={() => frameX && { x: frameX }} />
          </div>
          <Waveform x={frameX} height={80} yMax={Math.max(0.01, 4 * (referenceRms(simParams(s)) || 0.05))} />
          <SpectrumLine data={frameSpec} height={140} markers={{ f0: fr.f0Hat, K: 10 }} color={fr.truth ? "var(--drone)" : "var(--notdrone)"} />
          <div style={{ display: "flex", gap: 8, flexWrap: "wrap", alignItems: "center" }}>
            <span className={"verdict " + (fr.R > s.tau ? "yes" : "no")}>{fr.R > s.tau ? "▲ DRONE" : "▽ NOT DRONE"}</span>
            <span className="small mono">R = {fr.R.toFixed(3)} · f̂₀ = {fr.f0Hat} Hz (true {f0.toFixed(0)} Hz)</span>
            <span className={"verdict " + ((fr.R > s.tau) === fr.truth ? "ok" : "bad")}>{(fr.R > s.tau) === fr.truth ? "✓ correct" : fr.truth ? "✗ missed" : "✗ false alarm"}</span>
          </div>
          <div className="small muted">Amber dashed lines: the harmonics the detector chose. They explain the score.</div>
        </div>
      </div>
    </>
  );

  const categories = data ? ["all", ...data.categories.filter((c) => catCounts.has(c))] : ["all"];
  const controls = (
    <>
      <Section title="Source">
        <Seg value={s.source} onChange={(v) => set({ source: v })} options={[{ value: "sim", label: "◇ Simulation" }, { value: "real", label: "● Real clips" }]} />
        <div className="ctrl-help" style={{ marginTop: -6 }}>{real ? "Test split of the DroneAudioDataset." : "Settings from Views 2 to 5 (and 4 if moving)."}</div>
      </Section>
      <Section title="Decision">
        <Slider label="Threshold" sym="τ" min={0} max={1} step={0.01} value={+s.tau.toFixed(2)} onChange={(v) => set({ tau: v })} help="Lower τ: more hits, more false alarms. Shared with Views 7, 9 and 10." />
        <button className="btn ghost" onClick={() => set({ tau: data?.summary.default_tau ?? 0.55 })}>Use the tuned τ ({data?.summary.default_tau ?? 0.549})</button>
      </Section>
      {real ? (
        <Section title="Filter clips">
          <label className="ctrl-label" htmlFor="cat">Category</label>
          <select id="cat" value={s.category} onChange={(e) => set({ category: e.target.value })} style={{ width: "100%", marginTop: 6, background: "var(--surface-2)", color: "var(--text)", border: "1px solid var(--line-2)", borderRadius: 8, padding: "7px 8px" }}>
            {categories.map((c) => (
              <option key={c} value={c}>{c === "all" ? `All test clips (${testRows.length})` : `${catLabel(c)} (${catCounts.get(c)})`}</option>
            ))}
          </select>
          <div className="small" style={{ marginTop: 10, marginBottom: 6 }}>Clips with audio:</div>
          <div className="btn-row">
            {demo.map((r) => (
              <button key={r.id} className="btn" style={{ padding: "4px 8px", fontSize: 12, borderColor: r.id === selRow?.id ? "var(--accent)" : undefined }} onClick={() => set({ selectedClip: r.id })}>
                {catLabel(r.category)}
              </button>
            ))}
          </div>
        </Section>
      ) : (
        <Section title="Scenario (from earlier views)">
          <div className="small" style={{ color: "var(--text-2)" }}>
            Drone at <b>{slantDistance(s.d, s.h).toFixed(0)} m</b> (View 3), <b>{s.noiseType}</b> noise at SNR₁₀ = <b>{s.snrRef} dB</b> (View 5){s.dopplerOn ? <>, moving at <b>{s.v} m/s</b> (View 4)</> : ""}.
          </div>
          <Toggle label="Drone is moving (View 4)" checked={s.dopplerOn} onChange={(v) => set({ dopplerOn: v })} />
          <PlayButton id="v8-all" label="Play all 8 s" className="btn" getSamples={() => stream && { x: stream.x }} />
        </Section>
      )}
      <Section>
        <ResetButton keys={KEYS} />
        {real && <div style={{ marginTop: 8 }}><Link to="/how-sure">See every threshold at once (View 9) →</Link></div>}
      </Section>
    </>
  );

  return (
    <ViewLayout
      n={8}
      lead={<>Now the computer must <strong>decide</strong>: drone or not? It measures how much of the sound's energy lines up on one evenly spaced set of harmonics (the <strong>score R</strong>), and says "drone" when R is above a <strong>threshold τ</strong>. Moving τ trades misses for false alarms.</>}
      stage={stage}
      controls={controls}
      formula={
        <Formula
          items={[
            `R = \\max_{f_0 \\in [40, 800]} \\frac{\\sum_{k=1}^{10} E(k f_0 \\pm \\tfrac{w}{2})}{E_{40\\text{–}4000\\,\\text{Hz}}}`,
            real && selRow ? `R = ${selRow.R.toFixed(3)} ${selRow.R > s.tau ? ">" : "\\le"} \\tau = ${s.tau.toFixed(2)}` : fr ? `R = ${fr.R.toFixed(3)} ${fr.R > s.tau ? ">" : "\\le"} \\tau = ${s.tau.toFixed(2)}` : "",
            `\\Rightarrow \\text{“drone” if } R > \\tau`,
          ]}
        />
      }
      data={
        real ? (
          <>
            <p><strong>Real recordings</strong>: the test half of the DroneAudioDataset ({testRows.length.toLocaleString()} one-second clips after exclusions).</p>
            <ul>
              <li>Split by <strong>parent recording</strong>, so near-identical neighbouring seconds never land on both sides.</li>
              <li>Scores computed offline by our Python pipeline with the same detector as the browser (checked to agree within 0.001).</li>
              <li>Spectra are stored per clip, relative to each clip's own peak; audio copies exist for a small demo set only.</li>
            </ul>
          </>
        ) : (
          <>
            <p><strong>Simulated</strong>: 8 seconds of your noise with the drone switched on from 2 to 6 s.</p>
            <ul>
              <li>The detector runs in your browser on each 0.25 s frame (4,000 samples).</li>
              <li>Everything upstream comes from earlier views: rotor (2), distance (3), motion (4), noise (5).</li>
            </ul>
          </>
        )
      }
      params={[
        { name: "Threshold", sym: "τ", value: s.tau.toFixed(2), effect: "Moves the white line; every verdict and the matrix update." },
        { name: "Search range", sym: "f₀", value: "40–800 Hz", effect: "Pitches the detector tries. Project 1 started at 100 Hz (see View 9)." },
        { name: "Harmonics summed", sym: "K", value: "10", effect: "Number of teeth in the detector's comb." },
        { name: "Tooth width", sym: "w", value: "15.6 Hz", effect: "Energy within ±1 bin of each harmonic counts." },
        { name: "Source / category", sym: "—", value: real ? (s.category === "all" ? "real, all" : `real, ${s.category}`) : "simulation", effect: "Which clips or frames are judged." },
      ]}
      howTo={
        <ul>
          <li><strong>White dashed line</strong> is τ: drag it.</li>
          <li><strong>Confusion matrix</strong>: green cells are right, red cells are wrong. Percentages are within each true class.</li>
          <li><strong>Clip card</strong>: the amber dashed lines are the harmonics the detector chose. If they land on real peaks, R is high.</li>
        </ul>
      }
      remember={<>A detector is a score plus a threshold. There is no τ with zero misses and zero false alarms; choosing τ is choosing which mistake you can afford.</>}
    />
  );
}
