import { useMemo } from "react";
import ViewLayout from "../components/ViewLayout.jsx";
import { Slider, Seg, Section, PlayButton, ResetButton, Formula, Readout, Toggle } from "../components/ui.jsx";
import { stft, power } from "../model/dsp.js";
import { bladePassFreq } from "../model/physics.js";
import { butterBandpassMag, combMag, applyMask } from "../model/filters.js";
import { detect } from "../model/detector.js";
import { snrDb } from "../model/synth.js";
import Spectrogram from "../charts/Spectrogram.jsx";
import { LineChart, Legend } from "../charts/basic.jsx";
import { useNoisyScene } from "./useNoisyScene.js";
import { dbRangeOf } from "./View6.jsx";

const KEYS = ["filterMode", "bandLo", "bandHi", "toothW"];

export default function View7() {
  const s0 = useNoisyScene({ seconds: 1, moving: false });
  const moving = s0.s.dopplerOn;
  const sm = useNoisyScene({ seconds: 1, moving: true });
  const sc = moving ? sm : s0;
  const { s } = sc;
  const set = s.set;
  const f0 = bladePassFreq(s.rpm, s.blades);
  const maxHz = Math.max(1000, Math.min(8000, Math.ceil((s.K * f0 * 1.2) / 250) * 250));

  const est = useMemo(() => (sc.mix ? detect(sc.mix) : { f0Hat: f0, R: 0 }), [sc.mix, f0]);
  const combF0 = est.f0Hat;
  const H = useMemo(
    () => (s.filterMode === "bandpass" ? (f) => butterBandpassMag(f, s.bandLo, s.bandHi) : (f) => combMag(f, combF0, s.toothW, 10)),
    [s.filterMode, s.bandLo, s.bandHi, s.toothW, combF0]
  );
  const res = useMemo(() => {
    if (!sc.mix) return null;
    const sig = applyMask(sc.signal, H);
    const noi = applyMask(sc.noise, H);
    const mixF = new Float64Array(sig.length);
    for (let i = 0; i < sig.length; i++) mixF[i] = (s.droneOn ? sig[i] : 0) + noi[i];
    const before = snrDb(power(sc.signal), power(sc.noise));
    const after = snrDb(power(sig), power(noi));
    const rNoiseBefore = detect(sc.noise).R;
    const rNoiseAfter = detect(noi).R;
    return { mixF, before, after, rNoiseBefore, rNoiseAfter };
  }, [sc.mix, sc.signal, sc.noise, H, s.droneOn]);

  const specB = useMemo(() => (sc.mix ? stft(sc.mix, { n: 1024, hop: 128, maxHz }) : null), [sc.mix, maxHz]);
  const specA = useMemo(() => (res ? stft(res.mixF, { n: 1024, hop: 128, maxHz }) : null), [res, maxHz]);
  const range = specB ? dbRangeOf(specB) : [-90, -20];
  const resp = useMemo(() => {
    const pts = [];
    for (let f = 1; f <= maxHz; f += maxHz / 800) pts.push({ x: f, y: 20 * Math.log10(Math.max(1e-4, H(f))) });
    return pts;
  }, [H, maxHz]);
  const harmonicLines = [];
  for (let k = 1; k <= s.K; k++) if (k * f0 <= maxHz) harmonicLines.push({ x: k * f0, label: k === 1 ? "f₀" : `${k}f₀`, color: "var(--amber)" });
  const gain = res ? res.after - res.before : 0;
  const falseAlarm = res && res.rNoiseAfter > s.tau;

  const stage = (
    <>
      <div className="card">
        <div className="card-title">Filter response: what passes, what is blocked</div>
        <div className="card-sub">
          0 dB means "kept as is", −40 dB means "100× quieter". Amber lines are the drone's true harmonics.
          {s.filterMode === "comb" && <> The comb's teeth sit at multiples of the detector's estimate f̂₀ = <b>{combF0} Hz</b> (true f₀ = {f0.toFixed(1)} Hz).</>}
        </div>
        <LineChart height={200} xDomain={[0, maxHz]} yDomain={[-60, 3]} xTitle="frequency (Hz)" yTitle="gain |H(f)| (dB)" xFormat={(v) => (v >= 1000 ? `${(v / 1000).toFixed(1)}k` : Math.round(v))} yFormat={(v) => v.toFixed(0)} series={[{ name: s.filterMode === "comb" ? "harmonic comb" : "band-pass", color: "var(--accent)", points: resp }]} vLines={harmonicLines} />
        <Legend items={[{ label: s.filterMode === "comb" ? "harmonic comb (teeth at k·f̂₀)" : "4th-order Butterworth band-pass", color: "var(--accent)", line: true }, { label: "true drone harmonics", color: "var(--amber)", line: true, dashed: true }]} />
      </div>
      <div className="card">
        <div className="card-title">Before and after (same axes, same colours)</div>
        <div className="card-sub">The only difference between the two pictures is the filter.{moving && " The drone is moving (View 4): its stripes slide, and a fixed comb can miss them."}</div>
        {specB && specA ? (
          <div className="grid-2">
            <div>
              <div className="small" style={{ marginBottom: 4 }}><b>Before</b> · SNR {res.before.toFixed(1)} dB</div>
              <Spectrogram spec={specB} maxHz={maxHz} height={260} dbRange={range} showLegend={false} overlays={[{ f: Math.min(s.selectedK, s.K) * f0, color: "var(--amber)", dashed: true }]} />
            </div>
            <div>
              <div className="small" style={{ marginBottom: 4 }}><b>After</b> · SNR {res.after.toFixed(1)} dB</div>
              <Spectrogram spec={specA} maxHz={maxHz} height={260} dbRange={range} showLegend={false} overlays={[{ f: Math.min(s.selectedK, s.K) * f0, color: "var(--amber)", dashed: true }]} />
            </div>
          </div>
        ) : (
          <div className="loading">Loading…</div>
        )}
      </div>
      {res && (
        <div className="grid-2">
          <div className="card">
            <div className="card-title">SNR gain</div>
            <div className="card-sub">Measured by filtering the drone and the noise separately, which we can do because this is a simulation.</div>
            <div className="readouts">
              <Readout k="Before" v={res.before.toFixed(1)} u="dB" />
              <Readout k="After" v={res.after.toFixed(1)} u="dB" />
              <Readout k="Gain" v={(gain >= 0 ? "+" : "") + gain.toFixed(1)} u="dB" />
            </div>
          </div>
          <div className="card" style={falseAlarm ? { borderColor: "var(--alarm)" } : null}>
            <div className="card-title">The catch: what does the filter do to noise alone?</div>
            <div className="card-sub">Detector score R (View 8) on the noise with no drone. Above the threshold τ = {s.tau.toFixed(2)} it would be a false alarm.</div>
            <div className="readouts">
              <Readout k="R, noise before" v={res.rNoiseBefore.toFixed(2)} />
              <Readout k="R, noise after" v={res.rNoiseAfter.toFixed(2)} />
            </div>
            <div className={"notice" + (falseAlarm ? " warn" : "")} style={{ marginTop: 10 }}>
              {falseAlarm
                ? "After filtering, plain noise looks harmonic: the filter itself created the pattern the detector looks for. This is exactly what happened to the band-pass filter in Project 1."
                : "The filtered noise stays below the threshold here. Try the comb with narrow teeth, or a narrow band-pass."}
            </div>
          </div>
        </div>
      )}
    </>
  );

  const controls = (
    <>
      <Section title="Filter">
        <Seg value={s.filterMode} onChange={(v) => set({ filterMode: v })} options={[{ value: "bandpass", label: "Band-pass" }, { value: "comb", label: "Harmonic comb" }]} />
        {s.filterMode === "bandpass" ? (
          <>
            <Slider label="Low edge" unit="Hz" min={20} max={1000} step={5} value={s.bandLo} onChange={(v) => set({ bandLo: Math.min(v, s.bandHi - 50) })} log />
            <Slider label="High edge" unit="Hz" min={200} max={7900} step={10} value={s.bandHi} onChange={(v) => set({ bandHi: Math.max(v, s.bandLo + 50) })} log />
          </>
        ) : (
          <Slider label="Tooth width" sym="w" unit="Hz" min={4} max={60} step={1} value={s.toothW} onChange={(v) => set({ toothW: v })} help="Narrow teeth keep less noise but miss a drifting or sliding tone." />
        )}
      </Section>
      <Section title="Scenario">
        <Toggle label="Drone is moving (Doppler, View 4)" checked={s.dopplerOn} onChange={(v) => set({ dopplerOn: v })} help={`Speed ${s.v} m/s from View 4; this 1 s window shows the approach.`} />
        <Toggle label="Drone present (A/B)" checked={s.droneOn} onChange={(v) => set({ droneOn: v })} />
        <div className="btn-row">
          <PlayButton id="v7-b" label="Before" className="btn" getSamples={() => sc.mix && { x: sc.mix }} />
          <PlayButton id="v7-a" label="After" getSamples={() => res && { x: res.mixF }} />
        </div>
      </Section>
      <Section title="Readouts">
        <div className="readouts">
          <Readout k="True f₀" v={f0.toFixed(1)} u="Hz" />
          <Readout k="Estimated f̂₀" v={combF0} u="Hz" />
          <Readout k="Distance r" v={sc.r.toFixed(0)} u="m" />
          <Readout k="Noise" v={s.noiseType} />
        </div>
        <div style={{ marginTop: 10 }}><ResetButton keys={KEYS} /></div>
      </Section>
    </>
  );

  return (
    <ViewLayout
      n={7}
      lead={<>If we know the drone sings only at f₀, 2f₀, 3f₀…, we can throw away everything else. A <strong>band-pass</strong> keeps one broad range; a <strong>harmonic comb</strong> keeps only narrow teeth at the harmonics. Filtering raises the SNR, but it has a catch.</>}
      stage={stage}
      controls={controls}
      formula={
        <Formula
          items={
            s.filterMode === "bandpass"
              ? [`|H(f)| = \\frac{1}{\\sqrt{1 + (f_L/f)^{8}}}\\cdot\\frac{1}{\\sqrt{1 + (f/f_H)^{8}}},\\; f_L = ${s.bandLo},\\, f_H = ${s.bandHi}\\,\\text{Hz}`, `\\Delta\\text{SNR} = ${gain.toFixed(1)}\\,\\text{dB}`]
              : [`|H(f)| = 1 \\text{ if } |f - k\\hat f_0| \\le \\tfrac{w}{2},\\; \\hat f_0 = ${combF0}\\,\\text{Hz},\\; w = ${s.toothW}\\,\\text{Hz}`, `\\Delta\\text{SNR} = ${gain.toFixed(1)}\\,\\text{dB}`]
          }
        />
      }
      data={
        <>
          <p><strong>Simulated</strong>: one second of the drone at your View 3 distance plus your View 5 noise (or the View 4 pass-by when "moving" is on).</p>
          <ul>
            <li>Filters are applied as zero-phase frequency-domain masks, so the drawn response is exactly what is applied.</li>
            <li>The comb uses the detector's own estimate f̂₀ (it does not peek at the true f₀).</li>
            <li>SNR is measured on the filtered drone and filtered noise separately.</li>
          </ul>
        </>
      }
      params={[
        { name: "Filter type", sym: "H(f)", value: s.filterMode, effect: "Which frequencies survive." },
        { name: "Band edges", sym: "f_L, f_H", value: `${s.bandLo}–${s.bandHi} Hz`, effect: "Band-pass only: wider keeps more drone and more noise." },
        { name: "Tooth width", sym: "w", value: `${s.toothW} Hz`, effect: "Comb only: narrower teeth, more noise removed, easier to miss." },
        { name: "Estimated pitch", sym: "f̂₀", value: `${combF0} Hz`, effect: "Where the comb's teeth go." },
        { name: "Moving drone", sym: "v", value: moving ? `${s.v} m/s` : "hovering", effect: "Shifts the stripes away from fixed teeth." },
        { name: "Threshold (View 8)", sym: "τ", value: s.tau.toFixed(2), effect: "Decides whether filtered noise counts as a false alarm." },
      ]}
      howTo={
        <ul>
          <li><strong>Top chart:</strong> the blue line is the filter. Where it is high, sound passes.</li>
          <li><strong>Spectrograms:</strong> compare left and right. Noise speckle should fade; drone stripes should stay.</li>
          <li><strong>Gain:</strong> how many dB the SNR improved.</li>
          <li><strong>The catch:</strong> watch the noise-only score. A filter can make noise <em>look</em> like a drone.</li>
        </ul>
      }
      remember={<>Knowing the physics lets a comb keep the drone and drop most noise. But any filter shaped like a drone can make plain noise look like one, so gains must be checked against false alarms.</>}
    />
  );
}
