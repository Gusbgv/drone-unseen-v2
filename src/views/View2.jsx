import { useMemo, useState } from "react";
import { Canvas } from "@react-three/fiber";
import { OrbitControls, ContactShadows } from "@react-three/drei";
import * as d3 from "d3";
import ViewLayout from "../components/ViewLayout.jsx";
import { Slider, Seg, Section, PlayButton, ResetButton, Formula, Readout, useReducedMotion } from "../components/ui.jsx";
import Quadcopter, { SoundRings } from "../three/Quadcopter.jsx";
import { useStore } from "../store.js";
import { bladePassFreq, harmonicAmps } from "../model/physics.js";
import { droneSignal, rotorFactors } from "../model/synth.js";
import { useWidth, AxisBottom, AxisLeft } from "../charts/common.jsx";
import { Waveform } from "../charts/basic.jsx";

const KEYS = ["rpm", "blades", "K", "delta", "beta", "selectedK"];

/** Stem spectrum: one stem per harmonic, click to select. Rotor pair A (1, 3) and pair B (2, 4). */
function StemSpectrum({ f0A, f0B, K, beta, selectedK, onSelect }) {
  const [ref, width] = useWidth();
  const [hover, setHover] = useState(null);
  const height = 220;
  const m = { l: 52, r: 14, t: 14, b: 40 };
  const iw = width - m.l - m.r;
  const ih = height - m.t - m.b;
  const fmax = Math.max(K * f0B * 1.08, 100);
  const x = d3.scaleLinear().domain([0, fmax]).range([0, iw]);
  const y = d3.scaleLinear().domain([-30, 0]).range([ih, 0]).clamp(true);
  const amps = harmonicAmps(K, beta);
  const stems = amps.map((a, i) => ({ k: i + 1, fA: (i + 1) * f0A, fB: (i + 1) * f0B, db: 20 * Math.log10(a / amps[0]) }));
  return (
    <div ref={ref} style={{ position: "relative" }}>
      <svg className="chart" width={width} height={height}>
        <g transform={`translate(${m.l},${m.t})`}>
          <AxisLeft scale={y} x={0} ticks={4} grid={iw} format={(d) => `${d}`} title="level vs. 1st harmonic (dB)" />
          <AxisBottom scale={x} y={ih} ticks={6} format={(d) => (d >= 1000 ? `${d / 1000}k` : d)} title="frequency (Hz)" />
          {fmax >= 8000 && <line x1={x(8000)} x2={x(8000)} y1={0} y2={ih} stroke="var(--alarm)" strokeDasharray="4 4" />}
          {stems.map((s) => {
            const sel = s.k === selectedK;
            const over = s.fA >= 8000;
            const col = over ? "var(--alarm)" : sel ? "var(--amber)" : "var(--accent)";
            return (
              <g key={s.k} style={{ cursor: "pointer" }} onClick={() => onSelect(s.k)}
                onMouseEnter={(e) => setHover({ s, px: x(s.fA) + m.l, py: y(s.db) + m.t })} onMouseLeave={() => setHover(null)}
                role="button" aria-label={`Harmonic ${s.k} at ${s.fA.toFixed(0)} Hz`} tabIndex={0}
                onKeyDown={(e) => e.key === "Enter" && onSelect(s.k)}>
                <rect x={x(s.fA) - 12} y={0} width={24} height={ih} fill="transparent" />
                <line x1={x(s.fA)} x2={x(s.fA)} y1={ih} y2={y(s.db)} stroke={col} strokeWidth={sel ? 3.5 : 2.5} strokeDasharray={over ? "3 3" : null} />
                <circle cx={x(s.fA)} cy={y(s.db)} r={sel ? 7 : 5} fill={col} stroke="var(--surface)" strokeWidth={2} />
                <text x={x(s.fA)} y={y(s.db) - 12} textAnchor="middle" style={{ fill: sel ? "var(--amber)" : "var(--text-2)", fontWeight: sel ? 700 : 400 }}>
                  {s.k === 1 ? "f₀" : `${s.k}f₀`}
                </text>
              </g>
            );
          })}
        </g>
      </svg>
      {hover && (
        <div className="tooltip" style={{ left: Math.min(hover.px + 10, width - 220), top: hover.py }}>
          <div><b>Harmonic {hover.s.k}</b> {hover.s.fA >= 8000 && <span style={{ color: "var(--alarm)" }}>(above 8 kHz Nyquist, not synthesised)</span>}</div>
          <div className="mono">rotors 1, 3: {hover.s.fA.toFixed(1)} Hz</div>
          <div className="mono">rotors 2, 4: {hover.s.fB.toFixed(1)} Hz</div>
          <div className="mono">level: {hover.s.db.toFixed(1)} dB</div>
          <div className="muted">click to follow this harmonic in Views 4, 6, 7</div>
        </div>
      )}
    </div>
  );
}

/** Zoom on the selected harmonic: two rotor pairs, split by the beat frequency. */
function BeatZoom({ fA, fB }) {
  const [ref, width] = useWidth();
  const height = 110;
  const m = { l: 14, r: 14, t: 18, b: 30 };
  const iw = width - m.l - m.r;
  const span = Math.max(6, Math.abs(fB - fA) * 3);
  const c = (fA + fB) / 2;
  const x = d3.scaleLinear().domain([c - span, c + span]).range([0, iw]);
  return (
    <div ref={ref}>
      <svg className="chart" width={width} height={height}>
        <g transform={`translate(${m.l},${m.t})`}>
          <AxisBottom scale={x} y={height - m.t - m.b} ticks={5} format={(d) => d.toFixed(1)} title="frequency (Hz), zoomed" />
          {[{ f: fA, col: "var(--drone)", lab: "rotors 1, 3" }, { f: fB, col: "var(--third)", lab: "rotors 2, 4" }].map((s, i) => (
            <g key={i}>
              <line x1={x(s.f)} x2={x(s.f)} y1={height - m.t - m.b} y2={8} stroke={s.col} strokeWidth={3} />
              <text x={x(s.f) + (i ? 6 : -6)} y={6} textAnchor={i ? "start" : "end"} style={{ fill: s.col, fontWeight: 600 }}>{s.lab}</text>
            </g>
          ))}
          {Math.abs(fB - fA) > 0.01 && (
            <g>
              <line x1={x(fA)} x2={x(fB)} y1={44} y2={44} stroke="var(--amber)" strokeWidth={2} />
              <text x={Math.max(x(fB), x(fA)) + 10} y={48} textAnchor="start" style={{ fill: "var(--amber)" }}>{Math.abs(fB - fA).toFixed(2)} Hz apart = beat</text>
            </g>
          )}
        </g>
      </svg>
    </div>
  );
}

export default function View2() {
  const s = useStore();
  const set = s.set;
  const reduce = useReducedMotion();
  const [playing, setPlaying] = useState(true);
  const [stepTick, setStepTick] = useState(0);
  const f0 = bladePassFreq(s.rpm, s.blades);
  const fac = rotorFactors(s.delta);
  const f0B = f0 * fac[1];
  const beat = Math.abs(f0B - f0);
  const sel = Math.min(s.selectedK, s.K);
  const nyq = s.K * f0B >= 8000;
  const paused = reduce || !playing;

  const wave = useMemo(() => droneSignal({ rpm: s.rpm, blades: s.blades, K: s.K, delta: s.delta, beta: s.beta, r: 1, seconds: 1, absorption: false }), [s.rpm, s.blades, s.K, s.delta, s.beta]);

  const stage = (
    <>
      <div className="card flush">
        <div className="scene">
          <div className="scene-overlay">
            <span className="chip">rotation shown at <b>1/100</b> speed</span>
            <span className="chip">f₀ = <b>{f0.toFixed(1)} Hz</b></span>
            <span className="chip">rings = blade passes, also slowed 100×</span>
          </div>
          <Canvas shadows camera={{ position: [3.2, 2.6, 3.6], fov: 42 }} dpr={[1, 2]}>
            <color attach="background" args={["#08101e"]} />
            <ambientLight intensity={0.55} />
            <directionalLight position={[4, 6, 3]} intensity={1.4} castShadow />
            <pointLight position={[-3, 2, -2]} intensity={0.6} color="#38bdf8" />
            <Quadcopter rpms={fac.map((f) => s.rpm * f)} blades={s.blades} paused={paused} slow={100} stepTick={stepTick} />
            <SoundRings rate={f0 / 100} speed={1.3} maxR={3.6} paused={paused} y={0.2} />
            <ContactShadows position={[0, -0.45, 0]} opacity={0.5} scale={8} blur={2.4} far={2} />
            <OrbitControls enablePan={false} minDistance={3} maxDistance={9} />
          </Canvas>
          <div className="scene-hint">drag to orbit · scroll to zoom</div>
        </div>
      </div>
      <div className="card">
        <div className="card-title">
          <span>Spectrum: a tone and its harmonics</span>
          <span className="small muted">click a stem to select it</span>
        </div>
        <div className="card-sub">Every stem is one frequency the drone emits. They sit at whole-number multiples of f₀, and each is weaker than the one before (a<sub>k</sub> = k<sup>−β</sup>, an assumption).</div>
        <StemSpectrum f0A={f0} f0B={f0B} K={s.K} beta={s.beta} selectedK={sel} onSelect={(k) => set({ selectedK: k })} />
        {nyq && <div className="notice warn">Nyquist warning: at 16 kHz sampling, nothing at or above 8 kHz can be recorded. Red dashed stems are shown but not synthesised.</div>}
      </div>
      <div className="grid-2">
        <div className="card">
          <div className="card-title">Zoom on harmonic {sel}</div>
          <div className="card-sub">Rotors 2 and 4 spin δ faster, so their copy of each harmonic sits a little higher.</div>
          <BeatZoom fA={sel * f0} fB={sel * f0B} />
        </div>
        <div className="card">
          <div className="card-title">The summed sound (1 s, fixed axis)</div>
          <div className="card-sub">Two close tones drift in and out of step, so loudness wobbles {beat.toFixed(1)} times per second.</div>
          <Waveform x={wave} height={130} yMax={1.5} />
        </div>
      </div>
    </>
  );

  const controls = (
    <>
      <Section title="Rotor">
        <Slider label="Rotor speed" sym="RPM" unit="rpm" min={0} max={12000} step={100} value={s.rpm} onChange={(v) => set({ rpm: v })} help="Faster spin, higher pitch." />
        <Seg label="Blades per rotor (B)" value={s.blades} onChange={(v) => set({ blades: v })} options={[{ value: 2, label: "2 blades" }, { value: 3, label: "3 blades" }]} />
        <Slider label="Harmonics shown" sym="K" min={1} max={10} step={1} value={s.K} onChange={(v) => set({ K: v, selectedK: Math.min(s.selectedK, v) })} />
        <Slider label="Rotor mismatch" sym="δ" unit="%" min={0} max={5} step={0.1} value={+(s.delta * 100).toFixed(1)} onChange={(v) => set({ delta: v / 100 })} help="How much faster rotors 2 and 4 spin." />
        <Slider label="Harmonic fall-off" sym="β" min={0.5} max={2} step={0.1} value={s.beta} onChange={(v) => set({ beta: v })} help="Assumed: a_k = k^-β." />
      </Section>
      <Section title="Readouts">
        <div className="readouts">
          <Readout k="Blade passage f₀" v={f0.toFixed(1)} u="Hz" />
          <Readout k="Beat" v={beat.toFixed(2)} u="Hz" />
          <Readout k={`Selected ${sel}·f₀`} v={(sel * f0).toFixed(0)} u="Hz" />
          <Readout k="Blade passes / s" v={(f0).toFixed(0)} />
        </div>
      </Section>
      <Section title="Play & animate">
        <div className="btn-row">
          <PlayButton id="v2-tone" label="Hear it (2 s)" getSamples={() => ({ x: droneSignal({ rpm: s.rpm, blades: s.blades, K: s.K, delta: s.delta, beta: s.beta, r: 3, seconds: 2, absorption: false }) })} />
          <button className="btn" onClick={() => setPlaying(!playing)} disabled={reduce}>{playing && !reduce ? "❚❚ Pause" : "▶ Spin"}</button>
          <button className="btn" onClick={() => setStepTick((t) => t + 1)} disabled={!paused}>Step ⏭</button>
          <ResetButton keys={KEYS} />
        </div>
        <div className="ctrl-help" style={{ marginTop: 8 }}>Audio uses a fixed gain (drone at 3 m). Space toggles play when a button is focused.</div>
      </Section>
    </>
  );

  return (
    <ViewLayout
      n={2}
      lead={<>A drone's hum is not random noise. Every time a blade sweeps past, it pushes the air, so a spinning rotor makes a <strong>tone at a predictable frequency</strong>, plus whole-number multiples of it. Four rotors that are slightly out of step make the sound <strong>wobble (beat)</strong>.</>}
      stage={stage}
      controls={controls}
      formula={
        <Formula
          items={[
            `f_0 = \\frac{B \\cdot \\text{RPM}}{60} = \\frac{${s.blades} \\cdot ${s.rpm}}{60} = ${f0.toFixed(1)}\\,\\text{Hz}`,
            `f_k = k f_0 \\Rightarrow f_{${sel}} = ${(sel * f0).toFixed(1)}\\,\\text{Hz}`,
            `f_{\\text{beat}} = |f_{0,1} - f_{0,2}| = f_0\\,\\delta = ${beat.toFixed(2)}\\,\\text{Hz}`,
          ]}
        />
      }
      data={
        <>
          <p><strong>Simulated</strong> with Eq. 1 of our proposal: four rotors, each a sum of K sine waves at k·f<sub>0,m</sub> with amplitude a<sub>k</sub> = k<sup>−β</sup> and a random but fixed phase.</p>
          <ul>
            <li>Sampling rate 16,000 samples per second, the same as the real recordings.</li>
            <li>Rotors 1 and 3 spin at RPM; rotors 2 and 4 at RPM·(1 + δ).</li>
            <li>No recording is used on this page.</li>
          </ul>
        </>
      }
      params={[
        { name: "Rotor speed", sym: "RPM", value: `${s.rpm} rpm`, effect: "Moves every stem right; spins the 3D rotors faster." },
        { name: "Blades", sym: "B", value: s.blades, effect: "More blades, more passes per turn, higher f₀." },
        { name: "Harmonics", sym: "K", value: s.K, effect: "How many stems (and how rich the tone sounds)." },
        { name: "Mismatch", sym: "δ", value: `${(s.delta * 100).toFixed(1)} %`, effect: "Splits each stem in two; sets the wobble rate." },
        { name: "Fall-off", sym: "β", value: s.beta.toFixed(1), effect: "How fast stems shrink. An assumption, not a measurement." },
      ]}
      howTo={
        <ul>
          <li><strong>Left to right</strong> on the spectrum is pitch, in hertz (vibrations per second).</li>
          <li><strong>Stem height</strong> is loudness relative to the first harmonic, in decibels (−6 dB is half the amplitude).</li>
          <li>The amber stem is the one you selected; it stays highlighted on later pages.</li>
          <li>The rings in the 3D scene appear once per blade pass, at 1/100 speed.</li>
        </ul>
      }
      remember={<>A drone sings at f₀ = B·RPM/60 and its multiples. That regular pattern of evenly spaced stripes is the fingerprint every later page looks for.</>}
    />
  );
}

