import { useEffect, useRef, useState } from "react";
import * as d3 from "d3";
import { useWidth, AxisBottom, AxisLeft } from "./common.jsx";

/** Waveform on a FIXED amplitude axis (so a quieter or buried drone visibly shrinks). */
export function Waveform({ x, fs = 16000, height = 130, yMax = 0.5, color = "var(--accent)", overlay = null, overlayColor = "var(--amber)", label }) {
  const [ref, width] = useWidth();
  const cv = useRef(null);
  const m = { l: 44, r: 10, t: 6, b: 26 };
  const iw = width - m.l - m.r;
  const ih = height - m.t - m.b;
  const dur = x.length / fs;
  useEffect(() => {
    const c = cv.current;
    if (!c) return;
    const dpr = window.devicePixelRatio || 1;
    c.width = iw * dpr;
    c.height = ih * dpr;
    const ctx = c.getContext("2d");
    ctx.scale(dpr, dpr);
    ctx.clearRect(0, 0, iw, ih);
    const css = getComputedStyle(document.documentElement);
    const resolve = (v) => (v.startsWith("var(") ? css.getPropertyValue(v.slice(4, -1)).trim() : v);
    const draw = (sig, col, alpha) => {
      ctx.fillStyle = resolve(col);
      ctx.globalAlpha = alpha;
      const per = sig.length / iw;
      for (let px = 0; px < iw; px++) {
        let lo = Infinity, hi = -Infinity;
        const a = Math.floor(px * per), b = Math.max(a + 1, Math.floor((px + 1) * per));
        for (let i = a; i < b && i < sig.length; i++) {
          if (sig[i] < lo) lo = sig[i];
          if (sig[i] > hi) hi = sig[i];
        }
        const y0 = ih / 2 - (Math.min(yMax, hi) / yMax) * (ih / 2);
        const y1 = ih / 2 - (Math.max(-yMax, lo) / yMax) * (ih / 2);
        ctx.fillRect(px, y0, 1, Math.max(1, y1 - y0));
      }
    };
    draw(x, color, 0.95);
    if (overlay) draw(overlay, overlayColor, 0.9);
    ctx.globalAlpha = 1;
  }, [x, overlay, iw, ih, yMax, color, overlayColor]);
  const ys = d3.scaleLinear().domain([-yMax, yMax]).range([ih, 0]);
  const xs = d3.scaleLinear().domain([0, dur]).range([0, iw]);
  return (
    <div ref={ref} style={{ position: "relative", height }} role="img" aria-label={label || "Waveform on a fixed amplitude axis"}>
      <canvas ref={cv} style={{ position: "absolute", left: m.l, top: m.t, width: iw, height: ih }} />
      <svg className="chart" width={width} height={height} style={{ position: "absolute", inset: 0, pointerEvents: "none" }}>
        <g transform={`translate(0,${m.t})`}>
          <AxisLeft scale={ys} x={m.l} ticks={3} format={(d) => d.toFixed(2)} />
          <line x1={m.l} x2={m.l + iw} y1={ys(0)} y2={ys(0)} stroke="var(--line)" />
        </g>
        <g transform={`translate(${m.l},0)`}>
          <AxisBottom scale={xs} y={m.t + ih} ticks={6} format={(d) => `${d}s`} />
        </g>
      </svg>
    </div>
  );
}

/**
 * Spectrum line (dB vs Hz) with optional harmonic markers at k*f0.
 * data: [{f, db}] ; markers: { f0, K, color }
 */
export function SpectrumLine({ data, height = 150, maxHz = 2000, yDomain = [-80, 0], markers = null, color = "var(--accent)", yTitle = "dB (relative)" }) {
  const [ref, width] = useWidth();
  const [hover, setHover] = useState(null);
  const m = { l: 44, r: 10, t: 8, b: 30 };
  const iw = width - m.l - m.r;
  const ih = height - m.t - m.b;
  const x = d3.scaleLinear().domain([0, maxHz]).range([0, iw]);
  const y = d3.scaleLinear().domain(yDomain).range([ih, 0]).clamp(true);
  const line = d3.line().x((d) => x(d.f)).y((d) => y(d.db));
  const area = d3.area().x((d) => x(d.f)).y0(ih).y1((d) => y(d.db));
  const pts = data.filter((d) => d.f <= maxHz);
  return (
    <div ref={ref} style={{ position: "relative" }}>
      <svg className="chart" width={width} height={height}
        onMouseMove={(e) => {
          const r = e.currentTarget.getBoundingClientRect();
          const f = x.invert(e.clientX - r.left - m.l);
          const d = pts.reduce((a, b) => (Math.abs(b.f - f) < Math.abs(a.f - f) ? b : a), pts[0]);
          if (d) setHover({ d, px: e.clientX - r.left, py: e.clientY - r.top });
        }}
        onMouseLeave={() => setHover(null)}
      >
        <g transform={`translate(${m.l},${m.t})`}>
          <AxisLeft scale={y} x={0} ticks={4} grid={iw} />
          <AxisBottom scale={x} y={ih} ticks={5} format={(d) => (d >= 1000 ? `${d / 1000}k` : d)} />
          <text className="axis-title" x={iw / 2} y={ih + 28} textAnchor="middle">frequency (Hz)</text>
          <text className="axis-title" transform={`translate(-34,${ih / 2}) rotate(-90)`} textAnchor="middle">{yTitle}</text>
          {markers && markers.f0 > 0 &&
            d3.range(1, (markers.K || 10) + 1).map((k) =>
              k * markers.f0 <= maxHz ? (
                <line key={k} x1={x(k * markers.f0)} x2={x(k * markers.f0)} y1={0} y2={ih} stroke={markers.color || "var(--amber)"} strokeDasharray="3 3" opacity={0.8} />
              ) : null
            )}
          <path d={area(pts)} fill={color} opacity={0.12} />
          <path d={line(pts)} fill="none" stroke={color} strokeWidth={1.5} />
          {hover && <circle cx={x(hover.d.f)} cy={y(hover.d.db)} r={4} fill={color} stroke="var(--surface)" strokeWidth={2} />}
        </g>
      </svg>
      {hover && (
        <div className="tooltip" style={{ left: Math.min(hover.px + 12, width - 140), top: hover.py + 8 }}>
          <span className="mono">{hover.d.f.toFixed(1)} Hz · {hover.d.db.toFixed(1)} dB</span>
        </div>
      )}
    </div>
  );
}

/** Generic multi-line XY chart with hover crosshair. series: [{name, color, points:[{x,y}], dashed}] */
export function LineChart({ series, height = 220, xDomain, yDomain, xTitle, yTitle, xFormat = (d) => d, yFormat = (d) => d, xLog = false, hLines = [], vLines = [], markers = [] }) {
  const [ref, width] = useWidth();
  const [hx, setHx] = useState(null);
  const m = { l: 52, r: 14, t: 10, b: 38 };
  const iw = width - m.l - m.r;
  const ih = height - m.t - m.b;
  const x = (xLog ? d3.scaleLog() : d3.scaleLinear()).domain(xDomain).range([0, iw]);
  const y = d3.scaleLinear().domain(yDomain).range([ih, 0]).clamp(true);
  const line = d3.line().defined((p) => isFinite(p.y)).x((p) => x(p.x)).y((p) => y(p.y));
  const near = (pts, xv) => pts.reduce((a, b) => (Math.abs(b.x - xv) < Math.abs(a.x - xv) ? b : a), pts[0]);
  return (
    <div ref={ref} style={{ position: "relative" }}>
      <svg className="chart" width={width} height={height}
        onMouseMove={(e) => { const r = e.currentTarget.getBoundingClientRect(); const px = e.clientX - r.left - m.l; if (px >= 0 && px <= iw) setHx({ xv: x.invert(px), px: e.clientX - r.left, py: e.clientY - r.top }); }}
        onMouseLeave={() => setHx(null)}
      >
        <g transform={`translate(${m.l},${m.t})`}>
          <AxisLeft scale={y} x={0} ticks={5} grid={iw} format={yFormat} title={yTitle} />
          <AxisBottom scale={x} y={ih} ticks={6} format={xFormat} title={xTitle} />
          {hLines.map((h, i) => (
            <g key={i}>
              <line x1={0} x2={iw} y1={y(h.y)} y2={y(h.y)} stroke={h.color || "var(--text-3)"} strokeDasharray="5 4" />
              <text x={iw - 4} y={y(h.y) - 5} textAnchor="end" style={{ fill: h.color || "var(--text-3)" }}>{h.label}</text>
            </g>
          ))}
          {vLines.map((v, i) => (
            <g key={i}>
              <line x1={x(v.x)} x2={x(v.x)} y1={0} y2={ih} stroke={v.color || "var(--text-3)"} strokeDasharray="4 4" />
              <text x={x(v.x) + 5} y={12} style={{ fill: v.color || "var(--text-3)" }}>{v.label}</text>
            </g>
          ))}
          {series.map((s) => (
            <path key={s.name} d={line(s.points)} fill="none" stroke={s.color} strokeWidth={2} strokeDasharray={s.dashed ? "6 4" : null} />
          ))}
          {markers.map((mk, i) => (
            <circle key={i} cx={x(mk.x)} cy={y(mk.y)} r={6} fill={mk.color || "var(--amber)"} stroke="var(--surface)" strokeWidth={2} />
          ))}
          {hx && <line x1={x(hx.xv)} x2={x(hx.xv)} y1={0} y2={ih} stroke="var(--text-3)" />}
          {hx && series.map((s) => { const p = near(s.points, hx.xv); return p && isFinite(p.y) ? <circle key={s.name} cx={x(p.x)} cy={y(p.y)} r={4} fill={s.color} stroke="var(--surface)" strokeWidth={2} /> : null; })}
        </g>
      </svg>
      {hx && (
        <div className="tooltip" style={{ left: Math.min(hx.px + 12, width - 200), top: hx.py + 8 }}>
          <div className="muted">{xTitle}: <span className="mono">{xFormat(near(series[0].points, hx.xv).x)}</span></div>
          {series.map((s) => { const p = near(s.points, hx.xv); return <div key={s.name}><span className="ln" style={{ borderColor: s.color, display: "inline-block", width: 12, borderTop: `2px solid`, marginRight: 6, verticalAlign: 3 }} />{s.name}: <span className="mono">{p && isFinite(p.y) ? yFormat(p.y) : "n/a"}</span></div>; })}
        </div>
      )}
    </div>
  );
}

export function Legend({ items }) {
  return (
    <div className="legend">
      {items.map((it) => (
        <span key={it.label}>
          {it.line ? <span className="ln" style={{ borderColor: it.color, borderTopStyle: it.dashed ? "dashed" : "solid" }} /> : <span className="sw" style={{ background: it.color }} />}
          {it.label}
        </span>
      ))}
    </div>
  );
}
