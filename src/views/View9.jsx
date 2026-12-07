import { useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import * as d3 from "d3";
import ViewLayout from "../components/ViewLayout.jsx";
import { Slider, Section, ResetButton, Formula, Readout, Toggle } from "../components/ui.jsx";
import { useRealData, catLabel } from "../data/realData.js";
import { useStore } from "../store.js";
import { rocCurve, auc, confusion, wilson, falseAlarmsPerHour } from "../model/metrics.js";
import { useWidth, AxisBottom, AxisLeft } from "../charts/common.jsx";
import { Legend } from "../charts/basic.jsx";

const KEYS = ["tau", "baselines"];
const SERIES = {
  detector: { label: "harmonic detector (40–800 Hz)", color: "var(--drone)" },
  p1range: { label: "Project 1 search range (100–800 Hz)", color: "var(--text-2)", dashed: true },
  loudness: { label: "baseline: loudness only", color: "var(--notdrone)" },
  lowband: { label: "baseline: low-band energy only", color: "var(--third)" },
};

function RocChart({ curves, op, onPick }) {
  const [ref, width] = useWidth(420);
  const [hover, setHover] = useState(null);
  const size = Math.min(width, 460);
  const m = { l: 52, r: 14, t: 12, b: 42 };
  const iw = size - m.l - m.r;
  const x = d3.scaleLinear().domain([0, 1]).range([0, iw]);
  const y = d3.scaleLinear().domain([0, 1]).range([iw, 0]);
  const line = d3.line().x((p) => x(p.fpr)).y((p) => y(p.tpr)).curve(d3.curveStepAfter);
  const det = curves.find((c) => c.key === "detector");
  return (
    <div ref={ref} style={{ position: "relative" }}>
      <svg className="chart" width={size} height={iw + m.t + m.b}
        onMouseMove={(e) => {
          const b = e.currentTarget.getBoundingClientRect();
          const fx = x.invert(e.clientX - b.left - m.l);
          const p = det.pts.reduce((a, q) => (Math.abs(q.fpr - fx) < Math.abs(a.fpr - fx) ? q : a), det.pts[0]);
          if (fx >= 0 && fx <= 1) setHover({ p, px: e.clientX - b.left, py: e.clientY - b.top });
        }}
        onMouseLeave={() => setHover(null)}
        onClick={() => hover && isFinite(hover.p.tau) && onPick(hover.p.tau)}
        style={{ cursor: "crosshair" }}>
        <g transform={`translate(${m.l},${m.t})`}>
          <AxisLeft scale={y} x={0} ticks={5} grid={iw} format={(d) => d.toFixed(1)} title="detection rate (TPR)" />
          <AxisBottom scale={x} y={iw} ticks={5} format={(d) => d.toFixed(1)} title="false alarm rate (FPR)" />
          <line x1={0} y1={iw} x2={iw} y2={0} stroke="var(--line-2)" strokeDasharray="4 4" />
          <text x={iw * 0.62} y={iw * 0.44} transform={`rotate(-45 ${iw * 0.62} ${iw * 0.44})`} style={{ fill: "var(--text-3)" }}>coin flip (AUC 0.5)</text>
          {curves.map((c) => (
            <path key={c.key} d={line(c.pts)} fill="none" stroke={SERIES[c.key].color} strokeWidth={c.key === "detector" ? 2.5 : 2} strokeDasharray={SERIES[c.key].dashed ? "6 4" : null} />
          ))}
          {op && (
            <g>
              <line x1={x(op.fCI[0])} x2={x(op.fCI[1])} y1={y(op.tpr)} y2={y(op.tpr)} stroke="#fff" strokeWidth={2} />
              <line x1={x(op.fpr)} x2={x(op.fpr)} y1={y(op.tCI[0])} y2={y(op.tCI[1])} stroke="#fff" strokeWidth={2} />
              <circle cx={x(op.fpr)} cy={y(op.tpr)} r={7} fill="var(--amber)" stroke="var(--surface)" strokeWidth={2} />
              <text x={x(op.fpr) + 10} y={y(op.tpr) + 16} style={{ fill: "var(--amber)", fontWeight: 600 }}>τ = {op.tau.toFixed(2)}</text>
            </g>
          )}
          {hover && <circle cx={x(hover.p.fpr)} cy={y(hover.p.tpr)} r={4} fill="var(--drone)" stroke="#fff" />}
        </g>
      </svg>
      {hover && (
        <div className="tooltip" style={{ left: Math.min(hover.px + 12, size - 170), top: hover.py + 8 }}>
          <div className="mono">τ = {isFinite(hover.p.tau) ? hover.p.tau.toFixed(3) : "∞"}</div>
          <div className="mono">TPR {(hover.p.tpr * 100).toFixed(1)}% · FPR {(hover.p.fpr * 100).toFixed(1)}%</div>
          <div className="muted">click to use this threshold</div>
        </div>
      )}
    </div>
  );
}

function CategoryBars({ items, onClick, showAll }) {
  const [ref, width] = useWidth();
  const list = showAll ? items : items.slice(0, 16);
  const rowH = 22;
  const m = { l: 140, r: 60, t: 8, b: 34 };
  const height = m.t + m.b + list.length * rowH;
  const x = d3.scaleLinear().domain([0, 1]).range([0, width - m.l - m.r]);
  return (
    <div ref={ref}>
      <svg className="chart" width={width} height={height}>
        <g transform={`translate(${m.l},${m.t})`}>
          {list.map((it, i) => (
            <g key={it.cat} transform={`translate(0,${i * rowH})`} style={{ cursor: "pointer" }} onClick={() => onClick(it.cat)}>
              <rect x={-m.l} width={width} height={rowH} fill="transparent" />
              <text x={-8} y={rowH / 2} dy="0.32em" textAnchor="end" style={{ fill: it.drone ? "var(--drone)" : "var(--text-2)", fontWeight: it.drone ? 600 : 400 }}>{catLabel(it.cat)}</text>
              <rect x={0} y={4} height={rowH - 8} width={Math.max(2, x(it.rate))} rx={3} fill={it.drone ? "var(--drone)" : "var(--notdrone)"} opacity={0.85} />
              <line x1={x(it.ci[0])} x2={x(it.ci[1])} y1={rowH / 2} y2={rowH / 2} stroke="#fff" strokeWidth={1.5} />
              <line x1={x(it.ci[0])} x2={x(it.ci[0])} y1={rowH / 2 - 4} y2={rowH / 2 + 4} stroke="#fff" />
              <line x1={x(it.ci[1])} x2={x(it.ci[1])} y1={rowH / 2 - 4} y2={rowH / 2 + 4} stroke="#fff" />
              <text x={x(Math.max(it.ci[1], it.rate)) + 6} y={rowH / 2} dy="0.32em" className="mono" style={{ fontSize: 11 }}>{(it.rate * 100).toFixed(0)}% <tspan style={{ fill: "var(--text-3)" }}>({it.k}/{it.n})</tspan></text>
              <title>{`${catLabel(it.cat)}: ${it.k} of ${it.n} flagged as drone, 95% CI ${(it.ci[0] * 100).toFixed(1)}–${(it.ci[1] * 100).toFixed(1)}%. Click to open these clips in View 8.`}</title>
            </g>
          ))}
          <AxisBottom scale={x} y={list.length * rowH + 4} ticks={5} format={(d) => `${d * 100}%`} title="share flagged as “drone”, with 95% Wilson interval" />
        </g>
      </svg>
    </div>
  );
}

export default function View9() {
  const { data } = useRealData();
  const s = useStore();
  const set = s.set;
  const nav = useNavigate();
  const [showAll, setShowAll] = useState(false);
  const test = useMemo(() => (data ? data.rows.filter((r) => r.test) : []), [data]);
  const labels = useMemo(() => test.map((r) => r.label), [test]);
  const curves = useMemo(() => {
    if (!test.length) return [];
    const mk = (key, scores) => ({ key, pts: rocCurve(scores, labels), auc: auc(scores, labels) });
    const out = [mk("detector", test.map((r) => r.R))];
    if (s.baselines.p1range) out.push(mk("p1range", test.map((r) => r.R100)));
    if (s.baselines.loudness) out.push(mk("loudness", test.map((r) => r.rms)));
    if (s.baselines.lowband) out.push(mk("lowband", test.map((r) => r.low)));
    return out;
  }, [test, labels, s.baselines]);
  const allAuc = useMemo(() => (test.length ? { detector: auc(test.map((r) => r.R), labels), p1range: auc(test.map((r) => r.R100), labels), loudness: auc(test.map((r) => r.rms), labels), lowband: auc(test.map((r) => r.low), labels) } : null), [test, labels]);

  const c = test.length ? confusion(test.map((r) => r.R), labels, s.tau) : { tp: 0, fp: 0, tn: 0, fn: 0 };
  const P = c.tp + c.fn, N = c.fp + c.tn;
  const tpr = P ? c.tp / P : NaN, fpr = N ? c.fp / N : NaN;
  const tCI = wilson(c.tp, P), fCI = wilson(c.fp, N);
  const fah = falseAlarmsPerHour(c.fp, N);
  const cats = useMemo(() => {
    const m = new Map();
    test.forEach((r) => {
      const e = m.get(r.category) || { cat: r.category, k: 0, n: 0, drone: !!r.label };
      e.n++;
      if (r.R > s.tau) e.k++;
      m.set(r.category, e);
    });
    const arr = [...m.values()].map((e) => ({ ...e, rate: e.k / e.n, ci: wilson(e.k, e.n) }));
    const drones = arr.filter((e) => e.drone).sort((a, b) => b.rate - a.rate);
    const others = arr.filter((e) => !e.drone).sort((a, b) => b.rate - a.rate);
    return { drones, others };
  }, [test, s.tau]);
  const openCat = (cat) => {
    set({ source: "real", category: cat, selectedClip: null });
    nav("/making-the-call");
  };
  const fmtp = (v) => (isFinite(v) ? (v * 100).toFixed(1) : "n/a");

  const stage = !data ? (
    <div className="card loading">Loading 10,000+ real clips…</div>
  ) : (
    <>
      <div className="grid-2" style={{ gridTemplateColumns: "minmax(0,1.05fr) minmax(0,1fr)" }}>
        <div className="card">
          <div className="card-title">ROC curve: every threshold at once</div>
          <div className="card-sub">Each point is one τ. Up-and-left is better. The amber dot is your τ, with 95% intervals as white whiskers. Click the curve to pick a τ.</div>
          <RocChart curves={curves} op={{ tpr, fpr, tCI, fCI, tau: s.tau }} onPick={(t) => set({ tau: +t.toFixed(3) })} />
          <Legend items={curves.map((cv) => ({ label: `${SERIES[cv.key].label}: AUC ${cv.auc.toFixed(3)}`, color: SERIES[cv.key].color, line: true, dashed: SERIES[cv.key].dashed }))} />
        </div>
        <div className="card">
          <div className="card-title">At τ = {s.tau.toFixed(2)} on {test.length.toLocaleString()} test clips</div>
          <div className="card-sub">Rates pool counts across clips; brackets are 95% Wilson intervals.</div>
          <div className="readouts">
            <Readout k={`Detection rate (${c.tp}/${P})`} v={`${fmtp(tpr)}%`} />
            <Readout k={`False alarm rate (${c.fp}/${N})`} v={`${fmtp(fpr)}%`} />
          </div>
          <div className="small mono" style={{ margin: "8px 0 12px", color: "var(--text-2)" }}>TPR 95% CI [{fmtp(tCI[0])}, {fmtp(tCI[1])}] · FPR 95% CI [{fmtp(fCI[0])}, {fmtp(fCI[1])}]</div>
          <div className="readouts">
            <Readout k="False alarms per hour" v={isFinite(fah) ? Math.round(fah).toLocaleString() : "n/a"} u="/h" />
            <Readout k="ROC area (AUC)" v={allAuc.detector.toFixed(3)} />
          </div>
          <div className="notice" style={{ marginTop: 12 }}>
            A {fmtp(fpr)}% false alarm rate on one-second clips means about <b>{isFinite(fah) ? Math.round(fah).toLocaleString() : "n/a"}</b> false alarms in an hour of everyday sound. Small percentages become large counts.
          </div>
          <div className="card-title" style={{ marginTop: 16 }}>Testing our three hypotheses</div>
          <table className="ptable">
            <tbody>
              <tr><td><b>H1</b> search range</td><td>AUC {allAuc.p1range.toFixed(2)} (100–800 Hz) → <b style={{ color: "var(--drone)" }}>{allAuc.detector.toFixed(2)}</b> (40–800 Hz)</td></tr>
              <tr><td><b>H2</b> harmonic confusers</td><td>Top false alarm: {cats.others[0] && <b>{catLabel(cats.others[0].cat)} {(cats.others[0].rate * 100).toFixed(0)}%</b>}; helicopter {fmtp(cats.others.find((e) => e.cat === "helicopter")?.rate)}%, engine {fmtp(cats.others.find((e) => e.cat === "engine")?.rate)}%</td></tr>
              <tr><td><b>H3</b> recording conditions</td><td>Loudness-only AUC {allAuc.loudness.toFixed(2)}, low-band-only AUC {allAuc.lowband.toFixed(2)}</td></tr>
            </tbody>
          </table>
        </div>
      </div>
      <div className="card">
        <div className="card-title">
          <span>Which sounds fool it? Share flagged as "drone" by category at τ = {s.tau.toFixed(2)}</span>
          <span className="small muted">click a bar to open those clips in View 8</span>
        </div>
        <div className="card-sub">Blue rows are drones (higher is better). Orange rows are false alarms (lower is better). Sorted from worst.</div>
        <CategoryBars items={[...cats.drones, ...cats.others]} onClick={openCat} showAll={showAll} />
        <button className="btn ghost" onClick={() => setShowAll(!showAll)}>{showAll ? "Show top 16 only" : `Show all ${cats.drones.length + cats.others.length} categories`}</button>
      </div>
    </>
  );

  const controls = (
    <>
      <Section title="Operating point">
        <Slider label="Threshold" sym="τ" min={0} max={1} step={0.005} value={+s.tau.toFixed(3)} onChange={(v) => set({ tau: v })} help="Shared with View 8. Click the ROC to set it." />
        <button className="btn ghost" onClick={() => set({ tau: data?.summary.default_tau ?? 0.55 })}>Use the tuned τ</button>
        <div className="ctrl-help">Tuned on the separate tune split: the τ that allows a 10% false alarm rate there.</div>
      </Section>
      <Section title="Compare against">
        <Toggle label="Project 1 search range (100–800 Hz)" checked={s.baselines.p1range} onChange={(v) => set({ baselines: { ...s.baselines, p1range: v } })} help="Tests H1." />
        <Toggle label="Loudness-only baseline" checked={s.baselines.loudness} onChange={(v) => set({ baselines: { ...s.baselines, loudness: v } })} help="A 'cheating' score: just how loud the clip is." />
        <Toggle label="Low-band-only baseline" checked={s.baselines.lowband} onChange={(v) => set({ baselines: { ...s.baselines, lowband: v } })} help="Share of energy below 500 Hz. Tests H3." />
        <ResetButton keys={KEYS} />
      </Section>
    </>
  );

  return (
    <ViewLayout
      n={9}
      lead={<>One threshold on one clip proves little. Here the detector faces <strong>every real test clip</strong>, and we ask three questions: how often is it right, <strong>how sure are we</strong> of those rates, and <strong>which familiar sounds fool it</strong>?</>}
      stage={stage}
      controls={controls}
      formula={
        <Formula
          items={[
            `\\text{TPR} = \\frac{TP}{TP+FN} = \\frac{${c.tp}}{${P}}`,
            `\\text{FPR} = \\frac{FP}{FP+TN} = \\frac{${c.fp}}{${N}}`,
            `\\text{FA/h} = \\frac{FP}{N_{\\text{neg}} \\cdot 1\\,\\text{s} / 3600} = ${isFinite(fah) ? Math.round(fah) : 0}`,
            `\\text{Wilson: } \\frac{\\hat p + \\frac{z^2}{2n} \\pm z\\sqrt{\\frac{\\hat p(1-\\hat p)}{n} + \\frac{z^2}{4n^2}}}{1 + \\frac{z^2}{n}}`,
          ]}
        />
      }
      data={
        <>
          <p><strong>Real recordings</strong>: test split of the DroneAudioDataset{data && <> ({data.summary.n_test.toLocaleString()} clips: {test.filter((r) => r.label).length} drone, {test.filter((r) => !r.label).length} not)</>}.</p>
          <ul>
            <li>{data?.summary.excluded.length.toLocaleString()} clips excluded before scoring (all-zero or shorter than 0.9 s); listed on the Methods page.</li>
            <li>Rates pool counts; we never average per-category percentages (categories differ in size).</li>
            <li>Baselines: RMS level (dBFS) and fraction of energy below 500 Hz.</li>
          </ul>
        </>
      }
      params={[
        { name: "Threshold", sym: "τ", value: s.tau.toFixed(3), effect: "Moves the amber dot along the ROC; updates every rate and bar." },
        { name: "Search range", sym: "f₀ min", value: "40 Hz", effect: "Compare with Project 1's 100 Hz using the toggle." },
        { name: "Baselines", sym: "—", value: Object.entries(s.baselines).filter(([, v]) => v).map(([k]) => k).join(", ") || "off", effect: "Extra ROC curves for comparison." },
        { name: "Confidence level", sym: "z", value: "1.96", effect: "95% Wilson intervals on every rate." },
      ]}
      howTo={
        <ul>
          <li><strong>ROC:</strong> the diagonal is guessing. AUC is the chance a random drone clip scores higher than a random non-drone clip.</li>
          <li><strong>Whiskers:</strong> the range the true rate plausibly lies in. Narrow whiskers need many clips.</li>
          <li><strong>Bars:</strong> each category's own rate with its own interval; small categories have wide whiskers.</li>
        </ul>
      }
      remember={<>Always report error rates with their uncertainty and against simple baselines. Widening the pitch search to 40 Hz is what turned a worse-than-chance detector into a better-than-chance one on real data (AUC 0.27 to 0.71), though it still misses most Bebop clips.</>}
    />
  );
}
