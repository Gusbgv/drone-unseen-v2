import { useEffect, useRef, useState } from "react";
import * as d3 from "d3";
import { useWidth } from "./common.jsx";

/**
 * Canvas spectrogram with a shared, perceptually uniform viridis scale (dB) and a legend.
 * overlays: [{ f, label, color, dashed }] horizontal guide lines (Hz)
 * tracks: [{ points: [{t, f}], color }] curved guides (e.g. Doppler-bent harmonics)
 * cursor: time in seconds (vertical line), onCursor: click/drag sets it
 */
export default function Spectrogram({
  spec,
  height = 240,
  maxHz = 2000,
  dbRange = [-90, -10],
  t0 = 0,
  overlays = [],
  tracks = [],
  cursor = null,
  onCursor,
  title,
  showLegend = true,
}) {
  const [wrapRef, width] = useWidth(600);
  const canvasRef = useRef(null);
  const [hover, setHover] = useState(null);
  const m = { l: 52, r: 14, t: 8, b: 34 };
  const iw = Math.max(50, width - m.l - m.r);
  const ih = height - m.t - m.b;
  const tEnd = t0 + spec.centre0 + (spec.frames - 1) * spec.hopS + spec.dt / 2;
  const x = d3.scaleLinear().domain([t0, tEnd]).range([0, iw]);
  const y = d3.scaleLinear().domain([0, maxHz]).range([ih, 0]);
  const color = d3.scaleSequential(d3.interpolateViridis).domain(dbRange).clamp(true);

  useEffect(() => {
    const c = canvasRef.current;
    if (!c) return;
    const dpr = window.devicePixelRatio || 1;
    c.width = Math.round(iw * dpr);
    c.height = Math.round(ih * dpr);
    const ctx = c.getContext("2d");
    const img = ctx.createImageData(c.width, c.height);
    const binsShown = Math.min(spec.bins, Math.floor(maxHz / spec.df) + 1);
    for (let px = 0; px < c.width; px++) {
      const t = x.invert(px / dpr);
      let fr = Math.round((t - t0 - spec.centre0) / spec.hopS);
      fr = Math.max(0, Math.min(spec.frames - 1, fr));
      for (let py = 0; py < c.height; py++) {
        const f = y.invert(py / dpr);
        const b = Math.max(0, Math.min(binsShown - 1, Math.round(f / spec.df)));
        const v = spec.data[fr * spec.bins + b];
        const col = d3.rgb(color(v));
        const o = (py * c.width + px) * 4;
        img.data[o] = col.r;
        img.data[o + 1] = col.g;
        img.data[o + 2] = col.b;
        img.data[o + 3] = 255;
      }
    }
    ctx.putImageData(img, 0, 0);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [spec, iw, ih, maxHz, dbRange[0], dbRange[1], t0]);

  const pick = (e) => {
    const r = e.currentTarget.getBoundingClientRect();
    const px = e.clientX - r.left;
    const py = e.clientY - r.top;
    const t = x.invert(px);
    const f = y.invert(py);
    let fr = Math.round((t - t0 - spec.centre0) / spec.hopS);
    fr = Math.max(0, Math.min(spec.frames - 1, fr));
    const b = Math.max(0, Math.min(spec.bins - 1, Math.round(f / spec.df)));
    return { px, py, t, f: b * spec.df, db: spec.data[fr * spec.bins + b] };
  };

  return (
    <div ref={wrapRef} style={{ position: "relative" }}>
      {title && <div className="card-sub" style={{ marginBottom: 4 }}>{title}</div>}
      <div style={{ position: "relative", height }}>
        <canvas
          ref={canvasRef}
          style={{ position: "absolute", left: m.l, top: m.t, width: iw, height: ih, borderRadius: 4, cursor: onCursor ? "crosshair" : "default" }}
          onMouseMove={(e) => {
            const p = pick(e);
            setHover(p);
            if (onCursor && e.buttons === 1) onCursor(p.t);
          }}
          onMouseLeave={() => setHover(null)}
          onMouseDown={(e) => onCursor && onCursor(pick(e).t)}
          role="img"
          aria-label={`Spectrogram from 0 to ${maxHz} Hz. Brighter colour means more power.`}
        />
        <svg className="chart" width={width} height={height} style={{ position: "absolute", left: 0, top: 0, pointerEvents: "none" }}>
          <g transform={`translate(${m.l},${m.t})`}>
            {overlays.map((o, i) =>
              o.f <= maxHz ? (
                <g key={i}>
                  <line x1={0} x2={iw} y1={y(o.f)} y2={y(o.f)} stroke="#000" strokeOpacity={0.7} strokeWidth={(o.width || 1.5) + 2.5} strokeDasharray={o.dashed ? "5 4" : null} />
                  <line x1={0} x2={iw} y1={y(o.f)} y2={y(o.f)} stroke={o.color || "var(--amber)"} strokeWidth={o.width || 1.5} strokeDasharray={o.dashed ? "5 4" : null} opacity={0.95} />
                  {o.label && (
                    <text x={iw - 4} y={y(o.f) - 4} textAnchor="end" style={{ fill: o.color || "var(--amber)", fontWeight: 600 }}>{o.label}</text>
                  )}
                </g>
              ) : null
            )}
            {tracks.map((tr, i) => {
              const d = d3.line().x((p) => x(p.t)).y((p) => y(Math.min(maxHz, p.f)))(tr.points.filter((p) => p.t >= t0 && p.t <= tEnd));
              return (
                <g key={i}>
                  <path d={d} fill="none" stroke="#000" strokeOpacity={0.75} strokeWidth={4} strokeDasharray="7 5" />
                  <path d={d} fill="none" stroke={tr.color || "var(--amber)"} strokeWidth={2} strokeDasharray="7 5" />
                </g>
              );
            })}
            {cursor !== null && cursor >= t0 && cursor <= tEnd && (
              <line x1={x(cursor)} x2={x(cursor)} y1={0} y2={ih} stroke="#fff" strokeWidth={1.5} strokeDasharray="3 3" />
            )}
          </g>
          <g transform={`translate(${m.l},0)`}>
            <g transform={`translate(0,${m.t + ih})`}>
              {x.ticks(6).map((t) => (
                <g key={t} transform={`translate(${x(t)},0)`}>
                  <line y2={4} stroke="var(--line-2)" />
                  <text y={16} textAnchor="middle">{t.toFixed(t % 1 ? 1 : 0)}</text>
                </g>
              ))}
              <text className="axis-title" x={iw / 2} y={30} textAnchor="middle">time (s)</text>
            </g>
          </g>
          <g transform={`translate(${m.l},${m.t})`}>
            {y.ticks(5).map((f) => (
              <g key={f} transform={`translate(0,${y(f)})`}>
                <line x2={-4} stroke="var(--line-2)" />
                <text x={-7} dy="0.32em" textAnchor="end">{f >= 1000 ? `${f / 1000}k` : f}</text>
              </g>
            ))}
            <text className="axis-title" transform={`translate(-40,${ih / 2}) rotate(-90)`} textAnchor="middle">frequency (Hz)</text>
          </g>
        </svg>
        {hover && (
          <div className="tooltip" style={{ left: Math.min(hover.px + m.l + 12, width - 170), top: hover.py + m.t + 10 }}>
            <div className="mono">t = {hover.t.toFixed(3)} s</div>
            <div className="mono">f = {hover.f.toFixed(1)} Hz</div>
            <div className="mono">power = {hover.db.toFixed(1)} dB</div>
          </div>
        )}
      </div>
      {showLegend && <ColorLegend domain={dbRange} />}
    </div>
  );
}

export function ColorLegend({ domain, label = "power (dB, relative)", interp = d3.interpolateViridis }) {
  const stops = d3.range(0, 1.0001, 0.1).map((t) => interp(t));
  return (
    <div className="legend" style={{ alignItems: "center", marginTop: 4, marginLeft: 52 }}>
      <span className="mono small">{domain[0]}</span>
      <span style={{ width: 160, height: 10, borderRadius: 3, background: `linear-gradient(90deg, ${stops.join(",")})` }} />
      <span className="mono small">{domain[1]}</span>
      <span className="muted small">{label}</span>
    </div>
  );
}
