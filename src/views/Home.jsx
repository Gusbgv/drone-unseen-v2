import { Link } from "react-router-dom";
import { Canvas, useFrame } from "@react-three/fiber";
import { OrbitControls, Float, ContactShadows } from "@react-three/drei";
import { useRef } from "react";
import Quadcopter, { SoundRings } from "../three/Quadcopter.jsx";
import { ACTS, VIEWS, QUESTION } from "./registry.js";
import { Badge, useReducedMotion } from "../components/ui.jsx";

function Drift({ children, paused }) {
  const g = useRef();
  useFrame(({ clock }) => {
    if (!paused && g.current) g.current.rotation.y = Math.sin(clock.elapsedTime * 0.25) * 0.6;
  });
  return <group ref={g}>{children}</group>;
}

export default function Home() {
  const reduce = useReducedMotion();
  return (
    <div className="page">
      <section className="hero">
        <div>
          <div className="eyebrow">CPS 5745 · Final project · Version 2.0</div>
          <h1>
            Drone, <span className="accent">Unseen</span>
          </h1>
          <p className="q">{QUESTION}</p>
          <p className="lead">
            A ten-step interactive story for computer science students with no signal-processing background. You will build a drone's hum from its
            rotors, carry it through the air, bury it in noise, recover it, and then test a detector on <strong>more than 10,000 real recordings</strong> to
            see where it fails.
          </p>
          <div className="btn-row" style={{ marginTop: 18 }}>
            <Link className="btn primary" to={VIEWS[0].path}>▶ Start with View 1: listen and guess</Link>
            <Link className="btn" to="/methods">Data &amp; methods</Link>
          </div>
          <div className="small muted" style={{ marginTop: 12 }}>About 15 minutes. Headphones help. Your settings carry from page to page.</div>
        </div>
        <div className="card flush">
          <div className="scene">
            <div className="scene-overlay">
              <span className="chip">f₀ = B · RPM / 60</span>
            </div>
            <Canvas camera={{ position: [3.5, 2.4, 4], fov: 40 }} dpr={[1, 2]}>
              <color attach="background" args={["#08101e"]} />
              <ambientLight intensity={0.6} />
              <directionalLight position={[4, 6, 3]} intensity={1.4} />
              <pointLight position={[-3, 1, -2]} intensity={0.8} color="#38bdf8" />
              <Float speed={reduce ? 0 : 1.6} rotationIntensity={0.15} floatIntensity={reduce ? 0 : 0.6}>
                <Drift paused={reduce}>
                  <Quadcopter rpms={[6000, 6060, 6000, 6060]} blades={2} paused={reduce} slow={100} />
                </Drift>
                <SoundRings rate={2} maxR={4.2} speed={1.4} paused={reduce} y={0.2} />
              </Float>
              <ContactShadows position={[0, -0.9, 0]} opacity={0.45} scale={10} blur={2.6} far={3} />
              <OrbitControls enablePan={false} enableZoom={false} autoRotate={!reduce} autoRotateSpeed={0.6} />
            </Canvas>
          </div>
        </div>
      </section>

      <section className="acts">
        {ACTS.map((act, i) => (
          <div className="act-card" key={act.key}>
            <div className="k">Act {i + 1}</div>
            <h3>{act.label}</h3>
            <div className="small muted">{act.blurb}</div>
            <ol>
              {VIEWS.filter((v) => v.act === act.key).map((v) => (
                <li key={v.n}>
                  <Link to={v.path}>
                    <span className="n">{v.n}</span>
                    <span>{v.short}</span>
                  </Link>
                </li>
              ))}
            </ol>
          </div>
        ))}
      </section>

      <section style={{ marginTop: 30 }}>
        <div className="explain-head">
          <h2 style={{ fontSize: 20 }}>Every page reads the same way</h2>
          <div className="line" />
        </div>
        <div className="key-grid">
          <div className="key-item">
            <div><Badge kind="sim" /> <Badge kind="real" /></div>
            <div className="t">What kind of data</div>
            Simulations are dashed; real recordings are solid amber. Illustrative effects say so.
          </div>
          <div className="key-item">
            <div className="mono" style={{ color: "var(--accent)" }}>visual ▸ controls</div>
            <div className="t">Picture left, knobs right</div>
            Every chart sits beside the sliders that change it, so you never hunt across the screen.
          </div>
          <div className="key-item">
            <div className="mono" style={{ color: "var(--accent)" }}>FORMULA</div>
            <div className="t">The math, live</div>
            The formula strip shows the governing equation with your current numbers plugged in.
          </div>
          <div className="key-item">
            <div className="mono" style={{ color: "var(--amber)" }}>REMEMBER</div>
            <div className="t">Data, parameters, takeaway</div>
            "Behind this view" lists the data used, every parameter that shapes the graph, and one idea to keep.
          </div>
        </div>
      </section>

      <section style={{ marginTop: 30 }} className="card">
        <div className="card-title">What changed since version 1</div>
        <div className="grid-3" style={{ marginTop: 10 }}>
          <div className="small" style={{ color: "var(--text-2)" }}><b style={{ color: "var(--text)" }}>Six views became ten</b>, each on its own page: altitude, air absorption and hearing (3), Doppler (4), a spectrogram lab (6), a harmonic comb (7) and a failure map (10).</div>
          <div className="small" style={{ color: "var(--text-2)" }}><b style={{ color: "var(--text)" }}>40 real clips became 10,502</b>, split by parent recording, with confidence intervals, false alarms per hour, per-category rates and baselines.</div>
          <div className="small" style={{ color: "var(--text-2)" }}><b style={{ color: "var(--text)" }}>The unexplained failure is explained</b>: the old pitch search started above the drones' 50 Hz hum. Fixing it lifts the real-data AUC from 0.27 to 0.71.</div>
        </div>
      </section>
    </div>
  );
}
