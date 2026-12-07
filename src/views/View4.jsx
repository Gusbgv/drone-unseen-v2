import { useEffect, useMemo, useRef, useState } from "react";
import { Canvas } from "@react-three/fiber";
import { OrbitControls, Html, Line } from "@react-three/drei";
import ViewLayout from "../components/ViewLayout.jsx";
import { Slider, Section, ResetButton, Formula, Readout, Toggle, Badge, useReducedMotion } from "../components/ui.jsx";
import Quadcopter from "../three/Quadcopter.jsx";
import { useStore, simParams } from "../store.js";
import { passBy } from "../model/synth.js";
import { stft } from "../model/dsp.js";
import { bladePassFreq, speedOfSound } from "../model/physics.js";
import { playSamples, stopAudio } from "../audio/player.js";
import Spectrogram from "../charts/Spectrogram.jsx";
import { LineChart, Legend } from "../charts/basic.jsx";

const KEYS = ["v", "closest", "exaggerate", "timeCursor"];
const SECONDS = 6;
const T0 = -SECONDS / 2;

function Rings({ t, v, closest, c, E, s }) {
  const extent = Math.max(3 * v, closest, 10) * 1.5;
  const N = 14;
  const dtE = (extent * E) / (N * c);
  const rings = [];
  for (let k = 0; k < N; k++) {
    const te = t - k * dtE;
    if (te < T0) break;
    rings.push({ k, x: v * te * s, r: Math.max(0.001, (c / E) * k * dtE * s) });
  }
  return rings.map((rg) => (
    <mesh key={rg.k} position={[rg.x, 0.03, -closest * s]} rotation={[-Math.PI / 2, 0, 0]} scale={[rg.r, rg.r, 1]}>
      <ringGeometry args={[0.985, 1, 128]} />
      <meshBasicMaterial color="#38bdf8" transparent opacity={0.85 * (1 - rg.k / N)} depthWrite={false} />
    </mesh>
  ));
}

function Scene({ t, v, closest, c, E, rpm, blades, paused }) {
  const s = 10 / Math.max(3 * v, closest, 10);
  const x = v * t * s;
  const z = -closest * s;
  const lab = { color: "#e8eef8", fontSize: 12, fontFamily: "JetBrains Mono, monospace", whiteSpace: "nowrap", background: "rgba(10,17,32,0.85)", padding: "2px 6px", borderRadius: 6, border: "1px solid #2b3e60" };
  return (
    <>
      <color attach="background" args={["#08101e"]} />
      <ambientLight intensity={0.6} />
      <directionalLight position={[3, 10, 6]} intensity={1.2} />
      <gridHelper args={[40, 40, "#1f3355", "#132139"]} />
      <Line points={[[v * T0 * s, 0.02, z], [-v * T0 * s, 0.02, z]]} color="#9887ef" lineWidth={1.5} dashed dashSize={0.3} gapSize={0.2} />
      <Line points={[[0, 0.02, 0], [0, 0.02, z]]} color="#74869f" lineWidth={1} dashed dashSize={0.15} gapSize={0.15} />
      <Html position={[0.2, 0.05, z / 2]} style={lab}>closest {closest.toFixed(0)} m</Html>
      <mesh position={[0, 0.35, 0]}>
        <capsuleGeometry args={[0.15, 0.35, 6, 12]} />
        <meshStandardMaterial color="#e8eef8" />
      </mesh>
      <mesh position={[0, 0.78, 0]}>
        <sphereGeometry args={[0.13, 16, 12]} />
        <meshStandardMaterial color="#f5b942" emissive="#f5b942" emissiveIntensity={0.4} />
      </mesh>
      <Html position={[0, 1.2, 0]} center style={{ ...lab, color: "#f5b942" }}>you</Html>
      <Rings t={t} v={v} closest={closest} c={c} E={E} s={s} />
      <group position={[x, 0.7, z]} rotation={[0, -Math.PI / 2, 0]}>
        <Quadcopter rpms={[rpm, rpm, rpm, rpm]} blades={blades} paused={paused} scale={0.9} />
      </group>
      <Html position={[x, 2.0, z]} center style={lab}>{t < 0 ? "approaching →" : "→ receding"}</Html>
      <OrbitControls target={[0, 0, z / 2]} enablePan={false} minDistance={5} maxDistance={30} maxPolarAngle={Math.PI / 2.1} />
    </>
  );
}

export default function View4() {
  const s = useStore();
  const set = s.set;
  const reduce = useReducedMotion();
  const [t, setT] = useState(s.timeCursor ?? 0);
  const [playing, setPlaying] = useState(false);
  const raf = useRef();
  const c = speedOfSound(s.tC);
  const E = s.exaggerate ? 6 : 1;
  const f0 = bladePassFreq(s.rpm, s.blades);
  const sel = Math.min(s.selectedK, s.K);

  const pb = useMemo(() => passBy({ ...simParams(s), v: s.v, closest: s.closest, seconds: SECONDS }), [s.rpm, s.blades, s.K, s.delta, s.beta, s.v, s.closest, s.tC]);
  const spec = useMemo(() => stft(pb.x, { n: 1024, hop: 256, maxHz: 2000 }), [pb]);

  useEffect(() => {
    if (!playing) return;
    let last = performance.now();
    const loop = (now) => {
      const dt = (now - last) / 1000;
      last = now;
      setT((old) => {
        const nt = old + dt;
        if (nt >= -T0) {
          setPlaying(false);
          return -T0;
        }
        return nt;
      });
      raf.current = requestAnimationFrame(loop);
    };
    raf.current = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf.current);
  }, [playing]);
  useEffect(() => {
    if (!playing) set({ timeCursor: t });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [playing]);

  const xNow = s.v * t;
  const rNow = Math.max(1, Math.hypot(xNow, s.closest));
  const vr = Math.max(-30, Math.min(30, (-s.v * xNow) / rNow));
  const fNow = (sel * f0 * c) / (c - vr);
  const fApproach = (sel * f0 * c) / (c - s.v);
  const fRecede = (sel * f0 * c) / (c + s.v);
  const tracks = [];
  for (let k = 1; k <= s.K; k++) if (k * f0 <= 2100) tracks.push({ color: k === sel ? "var(--amber)" : "rgba(255,255,255,0.8)", points: pb.track.map((p) => ({ t: p.t, f: k * p.f })) });

  const play = () => {
    if (playing) {
      stopAudio();
      setPlaying(false);
      return;
    }
    setT(T0);
    playSamples("v4", pb.x);
    setPlaying(true);
  };

  const stage = (
    <>
      <div className="card flush">
        <div className="scene">
          <div className="scene-overlay">
            <span className="chip">t = <b>{t.toFixed(2)} s</b></span>
            <span className="chip">radial speed v<sub>r</sub> = <b>{vr.toFixed(1)} m/s</b></span>
            <span className="chip">harmonic {sel} heard at <b>{fNow.toFixed(1)} Hz</b></span>
            {s.exaggerate && <Badge kind="illus" />}
          </div>
          <Canvas camera={{ position: [0, 11, 9], fov: 45 }} dpr={[1, 2]}>
            <Scene t={t} v={s.v} closest={s.closest} c={c} E={E} rpm={s.rpm} blades={s.blades} paused={reduce} />
          </Canvas>
          <div className="scene-hint">{s.exaggerate ? "speed vs. sound exaggerated 6× so the bunching is visible" : "true speed ratio v/c (bunching is subtle)"} · drag to orbit</div>
        </div>
      </div>
      <div className="card">
        <div className="card-title">
          <span>Spectrogram of the pass-by (same time axis as the scene)</span>
          <span className="small muted">click or drag to move the time cursor</span>
        </div>
        <div className="card-sub">Each harmonic is a bright stripe. Before the drone passes, it is high; after, it is low. The dashed curves are the model's prediction; amber is your selected harmonic.</div>
        <Spectrogram spec={spec} t0={T0} maxHz={2000} height={260} tracks={tracks} cursor={t} onCursor={(tt) => { setPlaying(false); stopAudio(); setT(Math.max(T0, Math.min(-T0, tt))); }} dbRange={[-100, -20]} />
      </div>
      <div className="card">
        <div className="card-title">Pitch of harmonic {sel} over time</div>
        <div className="card-sub">The slide is fastest when the drone is closest. A closer flight path makes a sharper drop.</div>
        <LineChart
          height={200}
          xDomain={[T0, -T0]}
          yDomain={[fRecede - Math.max(2, (fApproach - fRecede) * 0.3), fApproach + Math.max(2, (fApproach - fRecede) * 0.3)]}
          xTitle="time (s)"
          yTitle="heard frequency (Hz)"
          xFormat={(v) => v.toFixed(1)}
          yFormat={(v) => v.toFixed(1)}
          series={[{ name: `harmonic ${sel}`, color: "var(--amber)", points: pb.track.map((p) => ({ x: p.t, y: sel * p.f })) }]}
          hLines={[{ y: sel * f0, label: `emitted ${(sel * f0).toFixed(1)} Hz`, color: "var(--text-2)" }]}
          vLines={[{ x: t, label: "cursor", color: "#ffffff" }]}
        />
        <Legend items={[{ label: `heard pitch of harmonic ${sel}`, color: "var(--amber)", line: true }, { label: "pitch the drone actually emits", color: "var(--text-2)", line: true, dashed: true }]} />
      </div>
    </>
  );

  const controls = (
    <>
      <Section title="Flight">
        <Slider label="Drone speed" sym="v" unit="m/s" min={0} max={30} step={0.5} value={s.v} onChange={(v) => set({ v })} help="30 m/s is about 108 km/h, fast for a small drone." />
        <Slider label="Closest approach" unit="m" min={1} max={100} step={1} value={s.closest} onChange={(v) => set({ closest: v })} />
        <Toggle label="Exaggerate speed in the scene (×6)" checked={s.exaggerate} onChange={(v) => set({ exaggerate: v })} help="Only the 3D picture changes. Audio, spectrogram and numbers stay true." />
      </Section>
      <Section title="Time">
        <Slider label="Time cursor" sym="t" unit="s" min={T0} max={-T0} step={0.01} value={+t.toFixed(2)} onChange={(v) => { setPlaying(false); stopAudio(); setT(v); }} />
        <div className="btn-row">
          <button className="btn primary" onClick={play}>{playing ? "■ Stop" : "▶ Play pass-by (sound)"}</button>
          <button className="btn" onClick={() => setT((x) => Math.max(T0, x - 0.1))}>⏮ −0.1 s</button>
          <button className="btn" onClick={() => setT((x) => Math.min(-T0, x + 0.1))}>+0.1 s ⏭</button>
        </div>
      </Section>
      <Section title="Readouts">
        <div className="readouts">
          <Readout k="Approaching" v={fApproach.toFixed(1)} u="Hz" />
          <Readout k="Receding" v={fRecede.toFixed(1)} u="Hz" />
          <Readout k="Total slide" v={(fApproach - fRecede).toFixed(1)} u="Hz" />
          <Readout k="Distance now" v={rNow.toFixed(1)} u="m" />
        </div>
      </Section>
      <Section title="Carry forward">
        <Toggle label="Drone is moving in Views 7 and 8" checked={s.dopplerOn} onChange={(v) => set({ dopplerOn: v })} help="Turn on to see a fixed comb filter miss the sliding stripes." />
        <ResetButton keys={KEYS} />
      </Section>
    </>
  );

  return (
    <ViewLayout
      n={4}
      lead={<>When a drone flies past, its pitch <strong>slides down</strong>, just like a passing car. Waves ahead of it are bunched together (higher pitch), waves behind are stretched (lower pitch). A detector that expects one fixed pitch can miss this.</>}
      stage={stage}
      controls={controls}
      formula={
        <Formula
          items={[
            `f' = f\\,\\frac{c}{c - v_r} = ${(sel * f0).toFixed(1)}\\cdot\\frac{${c.toFixed(1)}}{${c.toFixed(1)} - (${vr.toFixed(1)})} = ${fNow.toFixed(1)}\\,\\text{Hz}`,
            `c = 331.3 + 0.606\\,T = ${c.toFixed(1)}\\,\\text{m/s}`,
            `v_r = -v\\,\\frac{x}{r},\\; |v_r| \\le 30\\,\\text{m/s}`,
          ]}
        />
      }
      data={
        <>
          <p><strong>Simulated</strong> 6-second pass-by built from the View 2 rotor model.</p>
          <ul>
            <li>The drone flies a straight line at constant speed; the closest point is at t = 0.</li>
            <li>Each harmonic's phase advances at the Doppler-shifted rate f·c/(c − v<sub>r</sub>); loudness falls as 1/r.</li>
            <li>Simplification: the travel delay of the sound is ignored, so the pitch change is centred exactly at t = 0.</li>
            <li>Spectrogram: Hann window, N = 1,024 samples (64 ms), hop 256.</li>
          </ul>
        </>
      }
      params={[
        { name: "Drone speed", sym: "v", value: `${s.v} m/s`, effect: "Bigger gap between approach and recede pitch." },
        { name: "Closest approach", sym: "—", value: `${s.closest} m`, effect: "Closer path, sharper (faster) slide in the middle." },
        { name: "Temperature (View 3)", sym: "T", value: `${s.tC} °C`, effect: "Changes c, so slightly changes the shift." },
        { name: "Selected harmonic (View 2)", sym: "k", value: sel, effect: "Higher harmonics slide by more hertz." },
        { name: "Time cursor", sym: "t", value: `${t.toFixed(2)} s`, effect: "Moves the drone in 3D and the white line on the charts." },
      ]}
      howTo={
        <ul>
          <li><strong>3D scene:</strong> each ring was sent out at an earlier moment. Rings in front of the drone are packed tighter.</li>
          <li><strong>Spectrogram:</strong> time runs left to right, pitch bottom to top, brightness is power. The stripes bend at the moment of closest approach.</li>
          <li><strong>Line chart:</strong> exact heard pitch of one harmonic; hover for values.</li>
        </ul>
      }
      remember={<>Motion shifts every harmonic: up while approaching, down while leaving. At 10 m/s a 200 Hz tone is heard at about 206 Hz, then 194 Hz.</>}
    />
  );
}
