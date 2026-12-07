import { useEffect, useMemo, useRef, useState } from "react";
import ViewLayout from "../components/ViewLayout.jsx";
import { Slider, Seg, Section, PlayButton, ResetButton, Formula, Readout, Status, Toggle, Badge, useReducedMotion } from "../components/ui.jsx";
import { snrBadge, bladePassFreq } from "../model/physics.js";
import { spectrumDb } from "../model/dsp.js";
import { referenceTone } from "../audio/player.js";
import { Waveform, SpectrumLine, Legend } from "../charts/basic.jsx";
import { useNoisyScene, NOISE_TYPES } from "./useNoisyScene.js";
import { useWidth } from "../charts/common.jsx";

const KEYS = ["noiseType", "snrRef", "u", "droneOn"];

/** Illustrative wind particles: their speed and number follow u. */
function WindField({ u, active, paused }) {
  const [ref, width] = useWidth();
  const cv = useRef(null);
  const height = 120;
  useEffect(() => {
    const c = cv.current;
    if (!c) return;
    const dpr = window.devicePixelRatio || 1;
    c.width = width * dpr;
    c.height = height * dpr;
    const ctx = c.getContext("2d");
    ctx.scale(dpr, dpr);
    const n = Math.round(20 + u * 9);
    const parts = Array.from({ length: n }, () => ({ x: Math.random() * width, y: Math.random() * height, l: 6 + Math.random() * 14, s: 0.6 + Math.random() * 0.8 }));
    let raf;
    let last = performance.now();
    const draw = (now) => {
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      ctx.clearRect(0, 0, width, height);
      ctx.strokeStyle = active ? "rgba(152,135,239,0.85)" : "rgba(116,134,159,0.35)";
      ctx.lineWidth = 1.5;
      for (const p of parts) {
        if (!paused) p.x += u * 14 * p.s * dt;
        if (p.x > width + 20) {
          p.x = -20;
          p.y = Math.random() * height;
        }
        const len = p.l * (0.4 + u / 8);
        ctx.beginPath();
        ctx.moveTo(p.x, p.y);
        ctx.lineTo(p.x - len, p.y + Math.sin(p.x / 40) * 2);
        ctx.stroke();
      }
      raf = requestAnimationFrame(draw);
    };
    raf = requestAnimationFrame(draw);
    return () => cancelAnimationFrame(raf);
  }, [u, width, active, paused]);
  return (
    <div ref={ref} style={{ position: "relative", height, background: "rgba(10,17,32,0.6)", borderRadius: 9, overflow: "hidden" }}>
      <canvas ref={cv} style={{ width: "100%", height }} aria-label={`Wind particles moving at a speed set by u = ${u} m/s`} role="img" />
      <div style={{ position: "absolute", left: 10, bottom: 8 }} className="chip">u = <b>{u} m/s</b> · particle speed ∝ u</div>
    </div>
  );
}

export default function View5() {
  const sc = useNoisyScene({ seconds: 2 });
  const { s } = sc;
  const set = s.set;
  const reduce = useReducedMotion();
  const [showHidden, setShowHidden] = useState(true);
  const badge = snrBadge(sc.snrMic);
  const f0 = bladePassFreq(s.rpm, s.blades);
  const nt = NOISE_TYPES.find((n) => n.value === s.noiseType);
  // Locked axis: fixed to 4x the drone's RMS at the 10 m reference, whatever the noise or distance.
  const yMax = Math.max(0.01, +(4 * sc.refRms).toPrecision(2));
  const specMix = useMemo(() => (sc.mix ? spectrumDb(sc.mix, 4096, 16000, 2000) : []), [sc.mix]);
  const specSig = useMemo(() => spectrumDb(sc.signal, 4096, 16000, 2000), [sc.signal]);

  const stage = (
    <>
      <div className="card">
        <div className="card-title">
          <span>What the microphone records (2 s, axis locked to ±4× the drone's 10 m level)</span>
          <Status badge={badge} value={`SNR ${sc.snrMic.toFixed(1)} dB`} />
        </div>
        <div className="card-sub">Blue is the noisy recording. {showHidden ? "Amber is the drone hidden inside it, drawn on the same scale." : "Turn on the amber overlay to see the drone hiding inside."}</div>
        {sc.ready ? (
          <Waveform x={sc.mix} overlay={showHidden ? sc.signal : null} height={190} yMax={yMax} />
        ) : (
          <div className="loading">Loading the real background recording…</div>
        )}
        <Legend items={[{ label: s.droneOn ? "recording = drone + noise" : "recording = noise only (drone off)", color: "var(--accent)" }, ...(showHidden ? [{ label: "drone alone (same scale)", color: "var(--amber)" }] : [])]} />
      </div>
      <div className="grid-2">
        <div className="card">
          <div className="card-title">Signal vs. noise power</div>
          <div className="card-sub">Bars in dB relative to full scale. The gap between them is the SNR.</div>
          <PowerBars ps={sc.ps} pn={sc.pn} />
        </div>
        <div className="card">
          <div className="card-title">
            <span>Wind</span>
            <Badge kind="illus" />
          </div>
          <div className="card-sub">{s.noiseType === "wind" ? "Wind noise power grows with the 4th power of wind speed: double u, 12 dB louder." : "Select the Wind ≈ noise to let u control the noise."}</div>
          <WindField u={s.u} active={s.noiseType === "wind"} paused={reduce} />
        </div>
      </div>
      <div className="card">
        <div className="card-title">The drone is still there in the spectrum</div>
        <div className="card-sub">The waveform hides the drone, but its harmonics (dashed amber) still poke above the noise when the SNR is not too low. View 6 turns this into a picture over time.</div>
        <SpectrumLine data={specMix} markers={{ f0, K: s.K }} height={170} yDomain={[-70, 0]} />
        <Legend items={[{ label: "recording spectrum", color: "var(--accent)" }, { label: "expected harmonics k·f₀", color: "var(--amber)", line: true, dashed: true }]} />
        <details style={{ marginTop: 6 }}>
          <summary className="small muted" style={{ cursor: "pointer" }}>Compare: spectrum of the drone alone</summary>
          <SpectrumLine data={specSig} markers={{ f0, K: s.K }} height={150} yDomain={[-70, 0]} color="var(--amber)" />
        </details>
      </div>
    </>
  );

  const controls = (
    <>
      <Section title="Noise">
        <Seg label="Noise source" value={s.noiseType} onChange={(v) => set({ noiseType: v })} options={NOISE_TYPES} />
        <div className="ctrl-help" style={{ marginTop: -6, marginBottom: 10 }}>{nt.title}. {nt.real ? <Badge kind="realbg" /> : nt.illus ? <Badge kind="illus" /> : <Badge kind="sim" />}</div>
        <Slider label="Noise level, as SNR at 10 m" sym="SNR₁₀" unit="dB" min={-20} max={30} step={1} value={s.snrRef} onChange={(v) => set({ snrRef: v })} help="The SNR the drone would have 10 m away. The noise stays fixed; the drone's distance comes from View 3." />
        <Slider label="Wind speed" sym="u" unit="m/s" min={0} max={20} step={0.5} value={s.u} onChange={(v) => set({ u: v })} help="Only used by the Wind ≈ noise (illustrative)." />
      </Section>
      <Section title="A / B">
        <Toggle label="Drone present (A/B)" checked={s.droneOn} onChange={(v) => set({ droneOn: v })} help="Same noise with and without the drone." />
        <Toggle label="Show the hidden drone (amber)" checked={showHidden} onChange={setShowHidden} />
        <div className="btn-row">
          <PlayButton id="v5-mix" label="Play recording" getSamples={() => sc.mix && { x: sc.mix }} />
          <PlayButton id="v5-ref" label="Reference tone" className="btn" getSamples={() => ({ x: referenceTone() })} />
        </div>
        <div className="ctrl-help" style={{ marginTop: 6 }}>Play the neutral 1 kHz reference tone first and set a comfortable volume. Gain is fixed after that.</div>
      </Section>
      <Section title="Readouts">
        <div className="readouts">
          <Readout k="SNR at your mic" v={sc.snrMic.toFixed(1)} u="dB" />
          <Readout k="Drone distance r" v={sc.r.toFixed(0)} u="m" />
          <Readout k="Drone RMS" v={Math.sqrt(sc.ps).toFixed(4)} />
          <Readout k="Noise RMS" v={Math.sqrt(sc.pn).toFixed(4)} />
        </div>
        <div style={{ marginTop: 10 }}><ResetButton keys={KEYS} /></div>
      </Section>
    </>
  );

  return (
    <ViewLayout
      n={5}
      lead={<>Out in the world, the drone is never alone. Wind, rain and engines add <strong>noise</strong>. Noise does not delete the drone's sound; it <strong>buries</strong> it. The signal-to-noise ratio (SNR) says how deep.</>}
      stage={stage}
      controls={controls}
      formula={
        <Formula
          items={[
            `x(t) = g(r)\\,s(t) + n(t)`,
            `\\text{SNR} = 10\\log_{10}\\frac{P_s}{P_n} = 10\\log_{10}\\frac{${sc.ps.toExponential(2)}}{${sc.pn.toExponential(2)}} = ${sc.snrMic.toFixed(1)}\\,\\text{dB}`,
            `P_w \\propto u^4 \\;(\\text{illustrative})`,
          ]}
        />
      }
      data={
        <>
          <ul>
            <li><strong>Drone:</strong> simulated rotor sound (View 2) at the distance and altitude from View 3.</li>
            <li><strong>White and pink noise:</strong> synthetic, seeded so every visit hears the same noise.</li>
            <li><strong>Wind ≈:</strong> an illustrative model (low-passed pink noise with slow gusts), not a measurement.</li>
            <li><strong>Engine, rain, real wind:</strong> real ESC-50 recordings from the DroneAudioDataset, five consecutive one-second segments looped and scaled to a fixed RMS.</li>
          </ul>
        </>
      }
      params={[
        { name: "Noise source", sym: "n(t)", value: nt.label, effect: "Changes the shape of the noise in the waveform and spectrum." },
        { name: "Noise level", sym: "SNR₁₀", value: `${s.snrRef} dB`, effect: "Raises or lowers the noise; the drone stays the same." },
        { name: "Distance (View 3)", sym: "r", value: `${sc.r.toFixed(0)} m`, effect: "Moves the drone; SNR at the mic falls 6 dB per doubling." },
        { name: "Wind speed", sym: "u", value: `${s.u} m/s`, effect: "Wind ≈ noise power ∝ u⁴." },
        { name: "Drone on/off", sym: "A/B", value: s.droneOn ? "on" : "off", effect: "Removes the drone so you can compare." },
      ]}
      howTo={
        <ul>
          <li>The waveform axis is <strong>locked</strong>, so a quieter drone really looks smaller.</li>
          <li><strong>SNR 0 dB</strong> means drone and noise carry equal power. Every −10 dB means the noise has 10× more power.</li>
          <li>Plain-language badge: CLEAR ≥ 10 dB, FAINT 0 to 10, BURIED −10 to 0, LOST below −10.</li>
        </ul>
      }
      remember={<>Noise hides the drone in the waveform, but the drone's energy is still there, concentrated at its harmonics. That is what we exploit next.</>}
    />
  );
}

function PowerBars({ ps, pn }) {
  const db = (p) => 10 * Math.log10(p + 1e-12);
  const items = [
    { label: "drone P_s", v: db(ps), color: "var(--amber)" },
    { label: "noise P_n", v: db(pn), color: "var(--text-3)" },
  ];
  const lo = -80;
  const hi = 0;
  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 10, marginTop: 8 }}>
      {items.map((it) => (
        <div key={it.label}>
          <div className="small" style={{ display: "flex", justifyContent: "space-between" }}>
            <span>{it.label}</span>
            <span className="mono">{it.v.toFixed(1)} dBFS</span>
          </div>
          <div style={{ height: 14, background: "var(--surface-2)", borderRadius: 4, overflow: "hidden" }}>
            <div style={{ width: `${Math.max(0, Math.min(100, ((it.v - lo) / (hi - lo)) * 100))}%`, height: "100%", background: it.color, borderRadius: 4 }} />
          </div>
        </div>
      ))}
      <div className="small muted">scale −80 to 0 dBFS (digital level, not calibrated sound pressure)</div>
    </div>
  );
}
