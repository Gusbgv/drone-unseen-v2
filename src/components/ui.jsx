import { useEffect, useMemo, useState } from "react";
import katex from "katex";
import { playSamples, stopAudio, usePlaying } from "../audio/player.js";
import { useStore } from "../store.js";

const BADGES = {
  sim: { cls: "sim", text: "◇ Simulation" },
  real: { cls: "real", text: "● Real recording" },
  realbg: { cls: "realbg", text: "○ Real background" },
  illus: { cls: "illus", text: "≈ Illustrative" },
};
export function Badge({ kind }) {
  const b = BADGES[kind];
  return <span className={`badge ${b.cls}`}>{b.text}</span>;
}

/** Slider with a typed-value box. Out-of-range typed values are clamped and flagged. */
export function Slider({ label, sym, unit = "", min, max, step = 1, value, onChange, fmt, help, log = false }) {
  const [text, setText] = useState(null);
  const [flag, setFlag] = useState(null);
  const show = fmt ? fmt(value) : String(value);
  const toPos = (v) => (log ? Math.log(v) : v);
  const fromPos = (p) => (log ? Math.exp(p) : p);
  const commit = () => {
    if (text === null) return;
    const v = parseFloat(text);
    if (!isFinite(v)) setFlag("Not a number, kept the previous value");
    else if (v < min || v > max) {
      setFlag(`Clamped to the valid range ${min} to ${max}`);
      onChange(Math.min(max, Math.max(min, v)));
    } else {
      setFlag(null);
      onChange(v);
    }
    setText(null);
  };
  return (
    <div className="ctrl">
      <div className="ctrl-top">
        <label className="ctrl-label">
          {label}
          {sym && <span className="sym">{sym}</span>}
        </label>
        <input
          className="ctrl-value"
          aria-label={`${label} value${unit ? ` in ${unit}` : ""}`}
          value={text ?? `${show}${unit ? " " + unit : ""}`}
          onFocus={() => setText(String(value))}
          onChange={(e) => setText(e.target.value)}
          onBlur={commit}
          onKeyDown={(e) => e.key === "Enter" && e.currentTarget.blur()}
        />
      </div>
      <input
        type="range"
        aria-label={label}
        min={toPos(min)}
        max={toPos(max)}
        step={log ? (toPos(max) - toPos(min)) / 200 : step}
        value={toPos(value)}
        onChange={(e) => {
          let v = fromPos(parseFloat(e.target.value));
          if (log) v = Math.round(v / step) * step;
          setFlag(null);
          onChange(v);
        }}
      />
      {help && <div className="ctrl-help">{help}</div>}
      {flag && <div className="ctrl-flag">{flag}</div>}
    </div>
  );
}

export function Seg({ label, options, value, onChange }) {
  return (
    <div className="ctrl">
      {label && (
        <div className="ctrl-top">
          <span className="ctrl-label">{label}</span>
        </div>
      )}
      <div className="seg" role="group" aria-label={label}>
        {options.map((o) => (
          <button key={String(o.value)} aria-pressed={value === o.value} onClick={() => onChange(o.value)} title={o.title}>
            {o.label}
          </button>
        ))}
      </div>
    </div>
  );
}

export function Toggle({ label, checked, onChange, help }) {
  return (
    <div className="ctrl">
      <label className="toggle">
        <input type="checkbox" checked={checked} onChange={(e) => onChange(e.target.checked)} />
        {label}
      </label>
      {help && <div className="ctrl-help">{help}</div>}
    </div>
  );
}

export function Section({ title, children }) {
  return (
    <div className="panel-section">
      {title && <h3>{title}</h3>}
      {children}
    </div>
  );
}

/** Play / stop button for a sample buffer created on demand. */
export function PlayButton({ id, getSamples, label = "Play", loop = false, className = "btn primary", onGuard }) {
  const playing = usePlaying() === id;
  return (
    <button
      className={className}
      onClick={() => {
        if (playing) return stopAudio();
        const s = getSamples();
        if (!s) return;
        const r = playSamples(id, s.x, s.fs ?? 16000, { loop });
        onGuard && onGuard(r.guarded);
      }}
      aria-pressed={playing}
    >
      {playing ? "■ Stop" : `▶ ${label}`}
    </button>
  );
}

export function ResetButton({ keys, label = "Reset view" }) {
  const resetKeys = useStore((s) => s.resetKeys);
  return (
    <button className="btn ghost" onClick={() => { stopAudio(); resetKeys(keys); }}>
      ↺ {label}
    </button>
  );
}

/** Formula strip: governing equations with the current values substituted. */
export function Formula({ items }) {
  return (
    <div className="formula" aria-label="Formula strip">
      <span className="lbl">Formula</span>
      <div className="items">
        {items.map((tex, i) => (
          <Tex key={i} tex={tex} />
        ))}
      </div>
    </div>
  );
}

export function Tex({ tex, display = false }) {
  const html = useMemo(() => {
    try {
      return katex.renderToString(tex, { throwOnError: false, displayMode: display });
    } catch {
      return tex;
    }
  }, [tex, display]);
  return <span dangerouslySetInnerHTML={{ __html: html }} />;
}

export function Readout({ k, v, u }) {
  return (
    <div className="readout">
      <div className="k">{k}</div>
      <div className="v">
        {v}
        {u && <span className="u">{u}</span>}
      </div>
    </div>
  );
}

export function Status({ badge, value }) {
  return (
    <span className={`status ${badge.key}`} role="status">
      {badge.key === "loud" ? "▲" : badge.key === "clear" ? "●" : badge.key === "faint" ? "◐" : "○"} {badge.text}
      {value && <span className="mono" style={{ fontWeight: 500 }}>{value}</span>}
      <span className="note">{badge.note}</span>
    </span>
  );
}

/** True when animations should be still frames (OS setting or the nav toggle). */
export function useReducedMotion() {
  const toggle = useStore((s) => s.reduceMotion);
  const [os, setOs] = useState(() => typeof window !== "undefined" && window.matchMedia?.("(prefers-reduced-motion: reduce)").matches);
  useEffect(() => {
    const m = window.matchMedia?.("(prefers-reduced-motion: reduce)");
    if (!m) return;
    const h = (e) => setOs(e.matches);
    m.addEventListener("change", h);
    return () => m.removeEventListener("change", h);
  }, []);
  return toggle || os;
}

export const fmt = {
  hz: (v) => (v >= 1000 ? `${(v / 1000).toFixed(2)} k` : v.toFixed(1)),
  db: (v) => (isFinite(v) ? v.toFixed(1) : "−∞"),
  pct: (v) => `${(v * 100).toFixed(1)}%`,
};
