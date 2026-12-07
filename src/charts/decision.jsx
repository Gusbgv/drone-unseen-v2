import { useMemo, useRef, useState } from "react";
import * as d3 from "d3";
import { useWidth, AxisBottom, AxisLeft } from "./common.jsx";
import { wilson } from "../model/metrics.js";

/** Confusion matrix with counts and percentages of each true class. */
export function ConfusionMatrix({ c }) {
  const P = c.tp + c.fn;
  const N = c.fp + c.tn;
  const pct = (k, n) => (n ? `${((k / n) * 100).toFixed(1)}%` : "n/a");
  return (
    <div className="confmat" role="table" aria-label="Confusion matrix">
      <span />
      <span className="h">Detector: drone</span>
      <span className="h">Detector: not drone</span>
      <span className="rh">Truly a drone<br /><span className="mono">n = {P}</span></span>
      <div className="cell good"><span className="lab">hits (TP)</span><span className="n">{c.tp}</span><span className="p">{pct(c.tp, P)} of drones</span></div>
      <div className="cell bad"><span className="lab">misses (FN)</span><span className="n">{c.fn}</span><span className="p">{pct(c.fn, P)} of drones</span></div>
      <span className="rh">Not a drone<br /><span className="mono">n = {N}</span></span>
      <div className="cell bad"><span className="lab">false alarms (FP)</span><span className="n">{c.fp}</span><span className="p">{pct(c.fp, N)} of non-drones</span></div>
      <div className="cell good"><span className="lab">correct rejections (TN)</span><span className="n">{c.tn}</span><span className="p">{pct(c.tn, N)} of non-drones</span></div>
    </div>
  );
}

/** Rates with Wilson 95% intervals. */
export function RateLine({ c }) {
  const P = c.tp + c.fn;
  const N = c.fp + c.tn;
  const t = wilson(c.tp, P);
  const f = wilson(c.fp, N);
  const fmt = (v) => (isFinite(v) ? (v * 100).toFixed(1) : "n/a");
  return (
    <div className="small mono" style={{ display: "flex", gap: 16, flexWrap: "wrap" }}>
      <span>detection rate {fmt(P ? c.tp / P : NaN)}% [{fmt(t[0])}, {fmt(t[1])}]</span>
      <span>false alarm rate {fmt(N ? c.fp / N : NaN)}% [{fmt(f[0])}, {fmt(f[1])}]</span>
    </div>
  );
}

/**
 * Score over time for the simulated stream. Drag the threshold line (or click a bar to inspect that frame).
 * frames: [{t0, t1, R, truth}]
 */
export function ScoreTimeline({ frames, tau, onTau, selected, onSelect, height = 240 }) {
  const [ref, width] = useWidth();
  const drag = useRef(false);
  const m = { l: 52, r: 14, t: 12, b: 38 };
  const iw = width - m.l - m.r;
  const ih = height - m.t - m.b;
  const T = frames.length ? frames[frames.length - 1].t1 : 1;
  const x = d3.scaleLinear().domain([0, T]).range([0, iw]);
  const y = d3.scaleLinear().domain([0, 1]).range([ih, 0]);
  const setFromEvent = (e) => {
    const r = e.currentTarget.getBoundingClientRect();
    onTau(Math.max(0, Math.min(1, +y.invert(e.clientY - r.top - m.t).toFixed(3))));
  };
  return (
    <div ref={ref}>
      <svg className="chart" width={width} height={height} style={{ touchAction: "none" }}
        onPointerMove={(e) => drag.current && setFromEvent(e)} onPointerUp={() => (drag.current = false)} onPointerLeave={() => (drag.current = false)}>
        <g transform={`translate(${m.l},${m.t})`}>
          <AxisLeft scale={y} x={0} ticks={5} grid={iw} title="score R" format={(d) => d.toFixed(1)} />
          <AxisBottom scale={x} y={ih} ticks={8} format={(d) => `${d}s`} title="time (s)" />
          {frames.map((f, i) => {
            const yes = f.R > tau;
            const wrong = yes !== f.truth;
            return (
              <g key={i} onClick={() => onSelect(i)} style={{ cursor: "pointer" }}>
                {f.truth && <rect x={x(f.t0)} width={x(f.t1) - x(f.t0)} y={0} height={ih} fill="rgba(51,140,237,0.08)" />}
                <rect x={x(f.t0) + 1} width={Math.max(1, x(f.t1) - x(f.t0) - 2)} y={y(Math.min(1, f.R))} height={ih - y(Math.min(1, f.R))} rx={3}
                  fill={f.truth ? "var(--drone)" : "var(--notdrone)"} opacity={selected === i ? 1 : 0.8} stroke={selected === i ? "#fff" : "none"} strokeWidth={2} />
                <text x={(x(f.t0) + x(f.t1)) / 2} y={y(Math.min(1, f.R)) - 5} textAnchor="middle" style={{ fill: wrong ? "var(--alarm)" : "var(--good)", fontWeight: 700, fontSize: 11 }}>
                  {wrong ? "✗" : "✓"}
                </text>
              </g>
            );
          })}
          <g style={{ cursor: "ns-resize" }} onPointerDown={(e) => { drag.current = true; e.currentTarget.ownerSVGElement.setPointerCapture?.(e.pointerId); }}>
            <rect x={0} width={iw} y={y(tau) - 8} height={16} fill="transparent" />
            <line x1={0} x2={iw} y1={y(tau)} y2={y(tau)} stroke="#fff" strokeWidth={2} strokeDasharray="6 4" />
            <rect x={iw - 86} y={y(tau) - 20} width={84} height={18} rx={5} fill="var(--surface-3)" stroke="#fff" />
            <text x={iw - 44} y={y(tau) - 7} textAnchor="middle" style={{ fill: "#fff", fontWeight: 600 }}>τ = {tau.toFixed(2)} ⇕</text>
          </g>
        </g>
      </svg>
    </div>
  );
}

/** Real clips as dots: score on x, true class on y, threshold as a draggable vertical line. */
export function ScoreStrip({ rows, tau, onTau, selectedId, onSelect, height = 230 }) {
  const [ref, width] = useWidth();
  const [hover, setHover] = useState(null);
  const drag = useRef(false);
  const m = { l: 92, r: 16, t: 12, b: 38 };
  const iw = width - m.l - m.r;
  const ih = height - m.t - m.b;
  const x = d3.scaleLinear().domain([0, 1]).range([0, iw]);
  const band = ih / 2;
  const pts = useMemo(() => {
    const rnd = d3.randomLcg(42);
    return rows.map((r) => ({ r, jy: (rnd() - 0.5) * band * 0.75 }));
  }, [rows, band]);
  const setFromEvent = (e) => {
    const b = e.currentTarget.getBoundingClientRect();
    onTau(Math.max(0, Math.min(1, +x.invert(e.clientX - b.left - m.l).toFixed(3))));
  };
  return (
    <div ref={ref} style={{ position: "relative" }}>
      <svg className="chart" width={width} height={height} style={{ touchAction: "none" }}
        onPointerMove={(e) => drag.current && setFromEvent(e)} onPointerUp={() => (drag.current = false)} onPointerLeave={() => (drag.current = false)}>
        <g transform={`translate(${m.l},${m.t})`}>
          <rect x={x(tau)} width={iw - x(tau)} y={0} height={ih} fill="rgba(51,140,237,0.07)" />
          <text x={iw - 4} y={12} textAnchor="end" style={{ fill: "var(--drone)" }}>declared "drone" →</text>
          <text x={4} y={12} style={{ fill: "var(--notdrone)" }}>← declared "not drone"</text>
          {["Drone", "Not drone"].map((lab, i) => (
            <g key={lab}>
              <line x1={0} x2={iw} y1={band * i + band / 2} y2={band * i + band / 2} stroke="var(--line)" />
              <text x={-10} y={band * i + band / 2} dy="0.32em" textAnchor="end" style={{ fill: i ? "var(--notdrone)" : "var(--drone)", fontWeight: 600 }}>{lab}</text>
            </g>
          ))}
          {pts.map(({ r, jy }) => (
            <circle key={r.id} cx={x(Math.min(1, r.R))} cy={(r.label ? 0 : band) + band / 2 + jy} r={r.id === selectedId ? 6 : r.audio ? 3.6 : 2.3}
              fill={r.label ? "var(--drone)" : "var(--notdrone)"} opacity={r.id === selectedId ? 1 : 0.55}
              stroke={r.id === selectedId ? "#fff" : r.audio ? "var(--surface)" : "none"} strokeWidth={r.id === selectedId ? 2 : 1}
              style={{ cursor: "pointer" }} onClick={() => onSelect(r.id)}
              onMouseEnter={() => setHover({ r, px: m.l + x(Math.min(1, r.R)), py: m.t + (r.label ? 0 : band) + band / 2 + jy })} onMouseLeave={() => setHover(null)} />
          ))}
          <AxisBottom scale={x} y={ih} ticks={10} format={(d) => d.toFixed(1)} title="detector score R (harmonic energy ratio)" />
          <g style={{ cursor: "ew-resize" }} onPointerDown={() => (drag.current = true)}>
            <rect x={x(tau) - 8} width={16} y={0} height={ih} fill="transparent" />
            <line x1={x(tau)} x2={x(tau)} y1={0} y2={ih} stroke="#fff" strokeWidth={2} strokeDasharray="6 4" />
            <rect x={x(tau) - 40} y={ih / 2 - 10} width={80} height={20} rx={5} fill="var(--surface-3)" stroke="#fff" />
            <text x={x(tau)} y={ih / 2 + 4} textAnchor="middle" style={{ fill: "#fff", fontWeight: 600 }}>⇔ τ = {tau.toFixed(2)}</text>
          </g>
        </g>
      </svg>
      {hover && (
        <div className="tooltip" style={{ left: Math.min(hover.px + 10, width - 220), top: hover.py + 10 }}>
          <div><b>{hover.r.category}</b> {hover.r.audio && <span className="muted">(has audio)</span>}</div>
          <div className="mono">R = {hover.r.R.toFixed(3)} · f̂₀ = {hover.r.f0} Hz</div>
          <div className="muted mono">{hover.r.id}</div>
        </div>
      )}
    </div>
  );
}
