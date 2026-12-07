import { useEffect, useRef, useState } from "react";

/** Measure an element's width (responsive charts). */
export function useWidth(initial = 600) {
  const ref = useRef(null);
  const [w, setW] = useState(initial);
  useEffect(() => {
    if (!ref.current) return;
    const ro = new ResizeObserver((e) => setW(Math.max(200, Math.floor(e[0].contentRect.width))));
    ro.observe(ref.current);
    return () => ro.disconnect();
  }, []);
  return [ref, w];
}

export function AxisBottom({ scale, y, ticks = 6, format = (d) => d, title, width }) {
  const t = scale.ticks ? scale.ticks(ticks) : scale.domain();
  const [r0, r1] = scale.range();
  return (
    <g transform={`translate(0,${y})`}>
      <line x1={r0} x2={r1} stroke="var(--line-2)" />
      {t.map((d) => (
        <g key={String(d)} transform={`translate(${scale(d)},0)`}>
          <line y2={4} stroke="var(--line-2)" />
          <text y={16} textAnchor="middle">{format(d)}</text>
        </g>
      ))}
      {title && (
        <text className="axis-title" x={(r0 + r1) / 2} y={32} textAnchor="middle">{title}</text>
      )}
    </g>
  );
}

export function AxisLeft({ scale, x, ticks = 5, format = (d) => d, title, grid = 0 }) {
  const t = scale.ticks ? scale.ticks(ticks) : scale.domain();
  const [r0, r1] = scale.range();
  return (
    <g transform={`translate(${x},0)`}>
      <line y1={r0} y2={r1} stroke="var(--line-2)" />
      {t.map((d) => (
        <g key={String(d)} transform={`translate(0,${scale(d)})`}>
          {grid > 0 && <line x2={grid} stroke="var(--line)" />}
          <line x2={-4} stroke="var(--line-2)" />
          <text x={-7} dy="0.32em" textAnchor="end">{format(d)}</text>
        </g>
      ))}
      {title && (
        <text className="axis-title" transform={`translate(${-38},${(r0 + r1) / 2}) rotate(-90)`} textAnchor="middle">{title}</text>
      )}
    </g>
  );
}

/** Small hover tooltip state helper. */
export function useTip() {
  const [tip, setTip] = useState(null);
  const el = tip ? (
    <div className="tooltip" style={{ left: tip.x + 14, top: tip.y + 10 }}>
      {tip.content}
    </div>
  ) : null;
  return [setTip, el];
}

export const viridisStops = ["#440154", "#482878", "#3e4989", "#31688e", "#26828e", "#1f9e89", "#35b779", "#6ece58", "#b5de2b", "#fde725"];
