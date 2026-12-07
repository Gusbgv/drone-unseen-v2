import { useEffect, useState } from "react";
import { loadWav } from "../model/wav.js";
import { playSamples, stopAudio, usePlaying } from "../audio/player.js";
import { Waveform, SpectrumLine } from "../charts/basic.jsx";
import { catLabel } from "../data/realData.js";

/** Demo clip sets for View 1 (all from the TEST split, so they never tuned the threshold). */
export const CLIP_SETS = [
  ["B_S2_D1_067-bebop_000_.wav", "1-172649-A-400.wav", "Membo_0_000-membo_000_.wav"],
  ["1-11687-A-470.wav", "Membo_0_000-membo_001_.wav", "1-18527-B-440.wav"],
  ["B_S2_D1_067-bebop_001_.wav", "1-119125-A-450.wav", "1-29532-A-160.wav"],
];

export function useClipAudio(url) {
  const [x, setX] = useState(null);
  useEffect(() => {
    let alive = true;
    setX(null);
    if (url) loadWav(url).then((w) => alive && setX(w.x));
    return () => {
      alive = false;
    };
  }, [url]);
  return x;
}

export function PlayRound({ id, x }) {
  const playing = usePlaying() === id;
  return (
    <button className={"play" + (playing ? " playing" : "")} aria-label={playing ? "Stop" : "Play clip"} disabled={!x}
      onClick={() => (playing ? stopAudio() : x && playSamples(id, x))}>
      {playing ? "■" : "▶"}
    </button>
  );
}

/**
 * A real clip: waveform (fixed ±0.5 axis), spectrum with optional harmonic markers, optional verdict.
 * reveal: show the true category; showDetector: overlay the detector's chosen harmonics.
 */
export default function ClipCard({ row, data, title, reveal = true, showDetector = false, tau, selected, onSelect, children }) {
  const x = useClipAudio(row?.audio);
  if (!row) return null;
  const spec = data.spectrum(row);
  const pts = Array.from(spec, (db, b) => ({ f: b * data.hzPerBin, db }));
  const yes = row.R > tau;
  const correct = yes === !!row.label;
  return (
    <div className={"clip-card" + (selected ? " selected" : "")} onClick={onSelect} style={onSelect ? { cursor: "pointer" } : null}>
      <div className="clip-head">
        <div>
          <div className="clip-name">{title ?? (reveal ? catLabel(row.category) : "Mystery clip")}</div>
          <div className="small muted mono">{reveal ? row.id : "1 s · 16 kHz"}</div>
        </div>
        {row.audio ? <PlayRound id={`clip-${row.id}`} x={x} /> : <span className="small muted">no audio copy</span>}
      </div>
      {row.audio && (x ? <Waveform x={x} height={90} yMax={0.5} label="Clip waveform, fixed ±0.5 axis" /> : <div className="loading" style={{ padding: 20 }}>loading audio…</div>)}
      <SpectrumLine data={pts} height={130} maxHz={2000} yDomain={[-80, 0]} markers={showDetector ? { f0: row.f0, K: 10 } : null} color={!reveal ? "var(--accent)" : row.label ? "var(--drone)" : "var(--notdrone)"} yTitle="dB (rel. peak)" />
      {tau !== undefined && showDetector && (
        <div style={{ display: "flex", gap: 8, flexWrap: "wrap", alignItems: "center" }}>
          <span className={"verdict " + (yes ? "yes" : "no")}>{yes ? "▲ DETECTOR: DRONE" : "▽ DETECTOR: NOT DRONE"}</span>
          <span className="small mono">R = {row.R.toFixed(3)} {yes ? ">" : "≤"} τ = {tau.toFixed(2)}</span>
          <span className="small mono">f̂₀ = {row.f0} Hz</span>
          {reveal && <span className={"verdict " + (correct ? "ok" : "bad")}>{correct ? "✓ correct" : row.label ? "✗ missed drone" : "✗ false alarm"}</span>}
        </div>
      )}
      {children}
    </div>
  );
}
