import { useMemo, useRef } from "react";
import { Canvas, useFrame } from "@react-three/fiber";
import { OrbitControls, Html, Line } from "@react-three/drei";
import * as d3 from "d3";
import ViewLayout from "../components/ViewLayout.jsx";
import { Slider, Section, PlayButton, ResetButton, Formula, Readout, Status, Badge, Toggle, useReducedMotion } from "../components/ui.jsx";
import Quadcopter from "../three/Quadcopter.jsx";
import { useStore, simParams } from "../store.js";
import { receivedLevels, slantDistance, isoAbsorption, aWeight, audibilityBadge, FAMILIAR_LADDER, speedOfSound } from "../model/physics.js";
import { droneSignal } from "../model/synth.js";
import { useWidth } from "../charts/common.jsx";
import { LineChart, Legend } from "../charts/basic.jsx";
import { AxisBottom, AxisLeft } from "../charts/common.jsx";

const KEYS = ["d", "h", "tC", "rh", "Lsrc", "ambient"];

function Listener() {
  return (
    <group>
      <mesh position={[0, 0.45, 0]}>
        <capsuleGeometry args={[0.16, 0.5, 6, 12]} />
        <meshStandardMaterial color="#e8eef8" />
      </mesh>
      <mesh position={[0, 0.98, 0]}>
        <sphereGeometry args={[0.15, 16, 12]} />
        <meshStandardMaterial color="#e8eef8" />
      </mesh>
      {/* ears / microphone */}
      <mesh position={[0.17, 0.98, 0]}>
        <sphereGeometry args={[0.05, 8, 8]} />
        <meshStandardMaterial color="#f5b942" emissive="#f5b942" emissiveIntensity={0.8} />
      </mesh>
    </group>
  );
}

/** Expanding wavefronts from the drone. Brightness follows the simulated level at each radius. */
function Wavefronts({ origin, rMaxUnits, levelAt, ambient, paused }) {
  const g = useRef();
  const t = useRef(0);
  const N = 9;
  const period = 1.8; // seconds for a front to travel rMax (display time)
  useFrame((_, dt) => {
    if (!paused) t.current += Math.min(dt, 0.05);
    if (!g.current) return;
    g.current.children.forEach((m, i) => {
      const phase = ((t.current / period + i / N) % 1 + 1) % 1;
      const rad = 0.05 + phase * rMaxUnits;
      m.scale.setScalar(rad);
      const L = levelAt(phase);
      m.material.opacity = Math.max(0.02, Math.min(0.9, ((L - (ambient - 20)) / 70) * 0.9));
    });
  });
  return (
    <group ref={g} position={origin}>
      {Array.from({ length: N }).map((_, i) => (
        <mesh key={i}>
          <ringGeometry args={[0.985, 1, 160]} />
          <meshBasicMaterial color="#38bdf8" transparent opacity={0.2} depthWrite={false} side={2} />
        </mesh>
      ))}
    </group>
  );
}

function Scene({ d, h, r, levelAtR, ambient, paused, rpm, blades }) {
  const s = 9 / Math.max(d, h, 10);
  const D = [d * s, Math.max(h * s, 0.6), 0];
  const lab = { color: "#e8eef8", fontSize: 12, fontFamily: "JetBrains Mono, monospace", whiteSpace: "nowrap", background: "rgba(10,17,32,0.85)", padding: "2px 6px", borderRadius: 6, border: "1px solid #2b3e60" };
  return (
    <>
      <color attach="background" args={["#08101e"]} />
      <fog attach="fog" args={["#08101e", 18, 40]} />
      <ambientLight intensity={0.6} />
      <directionalLight position={[5, 10, 6]} intensity={1.2} />
      <gridHelper args={[40, 40, "#1f3355", "#132139"]} position={[4.5, 0, 0]} />
      <Listener />
      <group position={D}>
        <Quadcopter rpms={[rpm, rpm, rpm, rpm]} blades={blades} paused={paused} scale={0.6} />
      </group>
      <Wavefronts origin={D} rMaxUnits={r * s * 1.15} ambient={ambient} paused={paused} levelAt={(phase) => levelAtR(Math.max(1, (phase * r * s * 1.15) / s))} />
      <Line points={[[0, 0.02, 0], [D[0], 0.02, 0]]} color="#38bdf8" lineWidth={2} />
      <Line points={[[D[0], 0.02, 0], D]} color="#9887ef" lineWidth={2} dashed dashSize={0.2} gapSize={0.15} />
      <Line points={[[0, 0.98, 0], D]} color="#f5b942" lineWidth={2.5} />
      <Html position={[D[0] / 2, 0.05, 0.6]} center style={lab}>d = {d.toFixed(0)} m</Html>
      <Html position={[D[0] + 0.5, D[1] / 2, 0]} center style={{ ...lab, color: "#c9bfff" }}>h = {h.toFixed(0)} m</Html>
      <Html position={[D[0] / 2 - 0.6, D[1] / 2 + 0.9, 0]} center style={{ ...lab, color: "#f5b942" }}>r = {r.toFixed(1)} m</Html>
      <Html position={[0, 1.5, 0]} center style={{ ...lab, color: "#f5b942" }}>you</Html>
      <OrbitControls target={[D[0] / 2, D[1] / 2, 0]} enablePan={false} minDistance={4} maxDistance={30} maxPolarAngle={Math.PI / 2.02} />
    </>
  );
}

/** Familiar-sound ladder with the simulated drone level placed on it. */
function Ladder({ LA, ambient }) {
  const [ref, width] = useWidth(300);
  const height = 330;
  const m = { l: 44, r: 10, t: 12, b: 12 };
  const y = d3.scaleLinear().domain([0, 115]).range([height - m.b, m.t]);
  const lx = m.l + 16;
  const dl = Math.max(0, Math.min(115, LA));
  return (
    <div ref={ref}>
      <svg className="chart" width={width} height={height} role="img" aria-label={`Drone at ${LA.toFixed(0)} dB(A) on a ladder of familiar sounds`}>
        <AxisLeft scale={y} x={m.l} ticks={6} format={(d) => `${d}`} />
        <text className="axis-title" transform={`translate(12,${height / 2}) rotate(-90)`} textAnchor="middle">sound level (dB)</text>
        <rect x={m.l + 2} y={y(ambient)} width={width - m.l - m.r - 2} height={y(0) - y(ambient)} fill="rgba(116,134,159,0.10)" />
        <text x={width - m.r - 4} y={y(ambient) + 14} textAnchor="end" style={{ fill: "var(--text-3)" }}>below your background ({ambient} dB)</text>
        {FAMILIAR_LADDER.map((f) => (
          <g key={f.db} transform={`translate(0,${y(f.db)})`}>
            <line x1={m.l} x2={lx} stroke="var(--line-2)" />
            <circle cx={lx} cy={0} r={3} fill="var(--text-3)" />
            <text x={lx + 8} dy="0.32em">{f.label} · {f.db}</text>
          </g>
        ))}
        <g transform={`translate(0,${y(dl)})`}>
          <line x1={m.l} x2={width - m.r} stroke="var(--amber)" strokeWidth={2} />
          <polygon points={`${m.l},0 ${m.l - 9},-6 ${m.l - 9},6`} fill="var(--amber)" />
          <rect x={width - m.r - 132} y={-22} width={130} height={18} rx={5} fill="var(--amber)" />
          <text x={width - m.r - 67} y={-9} textAnchor="middle" style={{ fill: "#1a1204", fontWeight: 700 }}>drone: {isFinite(LA) ? LA.toFixed(0) : "−∞"} dB(A)</text>
        </g>
      </svg>
    </div>
  );
}

/** Per-harmonic bars: physical level L vs. what the ear weights it as (L_A). */
function HarmonicBars({ harmonics }) {
  const [ref, width] = useWidth(300);
  const height = 220;
  const m = { l: 44, r: 10, t: 10, b: 40 };
  const hs = harmonics.filter((h) => !h.nyquist);
  const x = d3.scaleBand().domain(hs.map((h) => h.k)).range([m.l, width - m.r]).padding(0.25);
  const lo = Math.min(0, d3.min(hs, (h) => h.LA) ?? 0);
  const y = d3.scaleLinear().domain([Math.floor(lo / 10) * 10, Math.max(10, Math.ceil((d3.max(hs, (h) => h.L) ?? 10) / 10) * 10)]).range([height - m.b, m.t]);
  const bw = x.bandwidth() / 2 - 1;
  return (
    <div ref={ref}>
      <svg className="chart" width={width} height={height}>
        <AxisLeft scale={y} x={m.l} ticks={5} grid={width - m.l - m.r} title="dB" />
        <line x1={m.l} x2={width - m.r} y1={y(0)} y2={y(0)} stroke="var(--line-2)" />
        {hs.map((h) => (
          <g key={h.k}>
            <rect x={x(h.k)} width={bw} y={Math.min(y(h.L), y(0))} height={Math.abs(y(h.L) - y(0))} fill="var(--drone)" rx={3}><title>{`${h.f.toFixed(0)} Hz: L = ${h.L.toFixed(1)} dB SPL`}</title></rect>
            <rect x={x(h.k) + bw + 2} width={bw} y={Math.min(y(h.LA), y(0))} height={Math.abs(y(h.LA) - y(0))} fill="var(--notdrone)" rx={3}><title>{`${h.f.toFixed(0)} Hz: L_A = ${h.LA.toFixed(1)} dB(A) (A-weight ${h.A.toFixed(1)} dB)`}</title></rect>
            <text x={x(h.k) + x.bandwidth() / 2} y={height - m.b + 14} textAnchor="middle">{h.f >= 1000 ? `${(h.f / 1000).toFixed(1)}k` : h.f.toFixed(0)}</text>
          </g>
        ))}
        <text className="axis-title" x={(m.l + width) / 2} y={height - 6} textAnchor="middle">harmonic frequency (Hz)</text>
      </svg>
      <Legend items={[{ label: "physical level L (dB SPL)", color: "var(--drone)" }, { label: "as the ear weights it, L_A (dB(A))", color: "var(--notdrone)" }]} />
    </div>
  );
}

export default function View3() {
  const s = useStore();
  const set = s.set;
  const reduce = useReducedMotion();
  const r = slantDistance(s.d, s.h);
  const p = { ...simParams(s), Lsrc: s.Lsrc };
  const lev = receivedLevels({ ...p, r });
  const badge = audibilityBadge(lev.LA, s.ambient);
  const c = speedOfSound(s.tC);
  const sel = Math.min(s.selectedK, s.K);
  const alphaSel = isoAbsorption(sel * lev.f0, s.tC, s.rh);

  const altCurve = useMemo(() => {
    const pts = [];
    for (let h = 0; h <= 300; h += 3) {
      const L = receivedLevels({ ...p, r: slantDistance(s.d, h) });
      pts.push({ x: h, y: L.LA, yL: L.L });
    }
    return pts;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [s.d, s.rpm, s.blades, s.K, s.beta, s.tC, s.rh, s.Lsrc]);
  const belowAtGround = altCurve[0].y < s.ambient;
  const contour = belowAtGround ? null : altCurve.find((q) => q.x > 0 && q.y < s.ambient);

  const levelAtR = (rr) => receivedLevels({ ...p, r: rr }).LA;

  const stage = (
    <>
      <div className="card flush">
        <div className="scene">
          <div className="scene-overlay">
            <span className="chip">L = <b>{lev.L.toFixed(1)} dB SPL</b></span>
            <span className="chip">L<sub>A</sub> = <b>{lev.LA.toFixed(1)} dB(A)</b></span>
            <span className="chip">sound needs <b>{((r / c) * 1000).toFixed(0)} ms</b> to arrive · fronts slowed ≈{Math.max(1, Math.round(1.8 / 1.25 / (r / c)))}×</span>
            <span className="chip">figures not to scale</span>
          </div>
          <Canvas camera={{ position: [4, 5, 15], fov: 45 }} dpr={[1, 2]}>
            <Scene d={s.d} h={s.h} r={r} levelAtR={levelAtR} ambient={s.ambient} paused={reduce} rpm={s.rpm} blades={s.blades} />
          </Canvas>
          <div className="scene-hint">rings = wavefronts in the drone–listener plane; brightness = level there · drag to orbit</div>
        </div>
      </div>
      <div className="grid-2">
        <div className="card">
          <div className="card-title">Where does that land among familiar sounds?</div>
          <div className="card-sub">Simulated drone level (A-weighted) beside levels from Caltrans. Real recordings are never placed here: they are not calibrated.</div>
          <Ladder LA={lev.LA} ambient={s.ambient} />
        </div>
        <div className="card">
          <div className="card-title">Why a strong low hum can be hard to notice</div>
          <div className="card-sub">The ear is much less sensitive to low pitches. A-weighting subtracts {(-aWeight(lev.f0)).toFixed(0)} dB at {lev.f0.toFixed(0)} Hz but almost nothing near 1 kHz.</div>
          <HarmonicBars harmonics={lev.harmonics} />
        </div>
      </div>
      <div className="card">
        <div className="card-title">
          <span>How high before it fades into the background? (ground distance {s.d.toFixed(0)} m)</span>
          <Status badge={badge} value={`${lev.LA.toFixed(0)} dB(A)`} />
        </div>
        <div className="card-sub">
          A-weighted level at your ear as the drone climbs. {belowAtGround ? <>At this ground distance it is already below your {s.ambient} dB(A) background, even at ground level.</> : contour ? <>Under these assumptions it drops below your {s.ambient} dB(A) background at about <b style={{ color: "var(--amber)" }}>{contour.x} m</b> altitude.</> : <>It stays above your {s.ambient} dB(A) background up to 300 m altitude.</>}
        </div>
        <LineChart
          height={230}
          xDomain={[0, 300]}
          yDomain={[Math.min(0, d3.min(altCurve, (q) => q.y) - 5), d3.max(altCurve, (q) => q.yL) + 5]}
          xTitle="altitude h (m)"
          yTitle="level at listener (dB)"
          xFormat={(v) => `${Math.round(v)}`}
          yFormat={(v) => v.toFixed(0)}
          series={[
            { name: "L_A, A-weighted (what you notice)", color: "var(--notdrone)", points: altCurve.map((q) => ({ x: q.x, y: q.y })) },
            { name: "L, physical level", color: "var(--drone)", dashed: true, points: altCurve.map((q) => ({ x: q.x, y: q.yL })) },
          ]}
          hLines={[{ y: s.ambient, label: `your background ${s.ambient} dB(A)`, color: "var(--text-2)" }]}
          vLines={contour ? [{ x: contour.x, label: "fades out", color: "var(--amber)" }] : []}
          markers={[{ x: Math.min(300, s.h), y: lev.LA }]}
        />
        <Legend items={[{ label: "L_A, A-weighted (what you notice)", color: "var(--notdrone)", line: true }, { label: "L, physical level", color: "var(--drone)", line: true, dashed: true }, { label: "current altitude", color: "var(--amber)" }]} />
      </div>
    </>
  );

  const controls = (
    <>
      <Section title="Geometry">
        <Slider label="Ground distance" sym="d" unit="m" min={1} max={500} step={1} value={s.d} onChange={(v) => set({ d: v })} log />
        <Slider label="Altitude" sym="h" unit="m" min={0} max={120} step={1} value={s.h} onChange={(v) => set({ h: v })} help="Most small drones fly below 120 m." />
      </Section>
      <Section title="Air">
        <Slider label="Temperature" sym="T" unit="°C" min={0} max={35} step={1} value={s.tC} onChange={(v) => set({ tC: v })} />
        <Slider label="Relative humidity" sym="RH" unit="%" min={10} max={100} step={1} value={s.rh} onChange={(v) => set({ rh: v })} />
      </Section>
      <Section title="Assumptions">
        <Slider label="Source level at 1 m" sym="Lsrc" unit="dB" min={60} max={110} step={1} value={s.Lsrc} onChange={(v) => set({ Lsrc: v })} help="An assumed, adjustable value for a small quadcopter." />
        <Slider label="Your background level" unit="dB(A)" min={20} max={70} step={1} value={s.ambient} onChange={(v) => set({ ambient: v })} help="40 is a quiet room; 60 a conversation." />
        <div style={{ marginTop: 6 }}><Badge kind="sim" /></div>
      </Section>
      <Section title="Readouts">
        <div className="readouts">
          <Readout k="Slant distance r" v={r.toFixed(1)} u="m" />
          <Readout k="Spreading loss" v={lev.spreading.toFixed(1)} u="dB" />
          <Readout k={`α at ${(sel * lev.f0).toFixed(0)} Hz`} v={alphaSel.toFixed(2)} u="dB/km" />
          <Readout k="Speed of sound" v={c.toFixed(1)} u="m/s" />
        </div>
      </Section>
      <Section title="Listen & reset">
        <div className="btn-row">
          <PlayButton id="v3" label="Hear it from here" getSamples={() => ({ x: droneSignal({ ...simParams(s), r, seconds: 2 }) })} />
          <ResetButton keys={KEYS} />
        </div>
        <div className="ctrl-help" style={{ marginTop: 8 }}>Fixed gain: the same volume knob for every distance, so farther really sounds quieter.</div>
      </Section>
    </>
  );

  return (
    <ViewLayout
      n={3}
      lead={<>Between the drone and your ear, sound <strong>spreads out</strong> (it gets weaker with distance) and the air <strong>absorbs</strong> high pitches. Then your ear hears low pitches poorly. Together these decide whether you notice the drone at all.</>}
      stage={stage}
      controls={controls}
      formula={
        <Formula
          items={[
            `r = \\sqrt{d^2 + h^2} = \\sqrt{${s.d}^2 + ${s.h}^2} = ${r.toFixed(1)}\\,\\text{m}`,
            `L_k = L_{\\text{src},k} - 20\\log_{10}\\tfrac{r}{1\\,\\text{m}} - \\alpha\\tfrac{r}{1000} \\;\\Rightarrow\\; \\text{spreading} = ${lev.spreading.toFixed(1)}\\,\\text{dB}`,
            `L_A = 10\\log_{10}\\textstyle\\sum_k 10^{(L_k + A(kf_0))/10} = ${lev.LA.toFixed(1)}\\,\\text{dB(A)}`,
          ]}
        />
      }
      data={
        <>
          <p><strong>Simulated</strong> levels from the propagation model, not measured outdoors.</p>
          <ul>
            <li>Spherical spreading from a point source in open air: no ground reflection, echoes or terrain.</li>
            <li>Air absorption α from the ISO 9613-1 formula (checked against the standard's table: 4.98 dB/km at 1 kHz, 20 °C, 70 %).</li>
            <li>A-weighting from IEC 61672-1.</li>
            <li>Familiar-sound ladder: Caltrans, "Typical Noise Levels".</li>
            <li>The source level L<sub>src</sub> is an assumption you can change.</li>
          </ul>
        </>
      }
      params={[
        { name: "Ground distance", sym: "d", value: `${s.d.toFixed(0)} m`, effect: "Moves the drone away; lowers every curve." },
        { name: "Altitude", sym: "h", value: `${s.h.toFixed(0)} m`, effect: "Raises the drone; moves the amber dot on the altitude curve." },
        { name: "Temperature, humidity", sym: "T, RH", value: `${s.tC} °C, ${s.rh} %`, effect: "Change α (mostly at high pitch) and the speed of sound." },
        { name: "Source level", sym: "Lsrc", value: `${s.Lsrc} dB`, effect: "Shifts all levels up or down equally (assumed)." },
        { name: "Background", sym: "—", value: `${s.ambient} dB(A)`, effect: "Sets the grey band, the badge and where the drone fades out." },
        { name: "Rotor (View 2)", sym: "RPM, B, K", value: `${lev.f0.toFixed(0)} Hz`, effect: "Which pitches exist, so how much A-weighting removes." },
      ]}
      howTo={
        <ul>
          <li><strong>3D scene:</strong> the amber line is the straight path r the sound travels. Fainter fronts mean lower level.</li>
          <li><strong>Ladder:</strong> read the drone's level against sounds you know. Each 10 dB step is about "twice as loud" to the ear.</li>
          <li><strong>Bars:</strong> blue is the physical level, orange is how much of it the ear counts.</li>
          <li><strong>Curve:</strong> where the orange line crosses your background line, the drone fades out.</li>
        </ul>
      }
      remember={<>Doubling the distance costs 6 dB. Low hums lose the most to the ear's A-weighting, so a drone can be physically loud and still hard to notice.</>}
    />
  );
}
