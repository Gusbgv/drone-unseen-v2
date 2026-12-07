import { useState } from "react";
import { Link } from "react-router-dom";
import ViewLayout from "../components/ViewLayout.jsx";
import { Section, Toggle, Formula, Slider, Badge, PlayButton } from "../components/ui.jsx";
import ClipCard, { CLIP_SETS } from "../components/ClipCard.jsx";
import { useRealData } from "../data/realData.js";
import { useStore } from "../store.js";
import { referenceTone } from "../audio/player.js";

function GuessBox({ id }) {
  const guesses = useStore((s) => s.guesses);
  const set = useStore((s) => s.set);
  const g = guesses[id] || { guess: null, conf: 60 };
  const update = (patch) => set({ guesses: { ...guesses, [id]: { ...g, ...patch } } });
  return (
    <div onClick={(e) => e.stopPropagation()}>
      <div className="small" style={{ marginBottom: 6 }}>Your guess</div>
      <div className="seg" role="group" aria-label="Your guess">
        <button aria-pressed={g.guess === "drone"} onClick={() => update({ guess: "drone" })}>Drone</button>
        <button aria-pressed={g.guess === "not"} onClick={() => update({ guess: "not" })}>Not a drone</button>
      </div>
      <div style={{ marginTop: 8 }}>
        <Slider label="How sure are you?" unit="%" min={50} max={100} step={5} value={g.conf} onChange={(v) => update({ conf: v })} help="50 % = a coin flip, 100 % = certain." />
      </div>
    </div>
  );
}

export default function View1() {
  const { data, error } = useRealData();
  const s = useStore();
  const set = s.set;
  const [compare, setCompare] = useState(false);
  const [pair, setPair] = useState([0, 1]);
  const ids = CLIP_SETS[s.view1Set % CLIP_SETS.length];
  const rows = data ? ids.map((id) => data.rows.find((r) => r.id === id)) : [];
  const answered = ids.filter((id) => s.guesses[id]?.guess).length;

  const stage = !data ? (
    <div className="card loading">{error ? "Could not load the real clips." : "Loading real recordings…"}</div>
  ) : compare ? (
    <div className="card">
      <div className="card-title">Compare two clips side by side (identical axes)</div>
      <div className="card-sub">Pick two clips. Waveforms share a ±0.5 axis; spectra share 0 to 2 kHz and −80 to 0 dB.</div>
      <div className="btn-row" style={{ marginBottom: 10 }}>
        {[0, 1].map((slot) => (
          <div key={slot} className="seg">
            {rows.map((r, i) => (
              <button key={r.id} aria-pressed={pair[slot] === i} onClick={() => setPair(slot ? [pair[0], i] : [i, pair[1]])}>Clip {i + 1}</button>
            ))}
          </div>
        ))}
      </div>
      <div className="grid-2">
        {pair.map((i, k) => (
          <ClipCard key={k + "-" + i} row={rows[i]} data={data} title={`Clip ${i + 1}`} reveal={false} />
        ))}
      </div>
    </div>
  ) : (
    <div className="grid-3">
      {rows.map((r, i) => (
        <ClipCard key={r.id} row={r} data={data} title={`Clip ${i + 1}`} reveal={false}>
          <GuessBox id={r.id} />
        </ClipCard>
      ))}
    </div>
  );

  const controls = (
    <>
      <Section title="How to play">
        <ol className="small" style={{ paddingLeft: 18, margin: 0, color: "var(--text-2)" }}>
          <li>Play the reference tone and set a comfortable volume.</li>
          <li>Listen to each one-second clip.</li>
          <li>Guess: drone or not? Say how sure you are.</li>
        </ol>
        <div style={{ marginTop: 10 }}>
          <PlayButton id="v1-ref" label="Reference tone (1 kHz)" className="btn" getSamples={() => ({ x: referenceTone() })} />
        </div>
      </Section>
      <Section title="Your progress">
        <div className="readouts">
          <div className="readout"><div className="k">Guesses made</div><div className="v">{answered} / 3</div></div>
        </div>
        <p className="small muted" style={{ marginTop: 8 }}>Your answers are saved for this visit. View 10 reveals the truth and compares you with the detector.</p>
        {answered === 3 && <Link className="btn primary" to="/spin-to-sing">Next: why drones hum →</Link>}
      </Section>
      <Section title="Options">
        <Toggle label="Compare mode (2 clips side by side)" checked={compare} onChange={setCompare} />
        <button className="btn" onClick={() => set({ view1Set: s.view1Set + 1 })}>↻ Try another set of 3</button>
        <div style={{ marginTop: 10 }}><Badge kind="real" /></div>
      </Section>
    </>
  );

  return (
    <ViewLayout
      n={1}
      lead={<>Small drones are often <strong>heard before they are seen</strong>. Below are three real one-second recordings. Some are drones, some are everyday sounds. Before any explanation, <strong>make your guess</strong>. We will come back to your answers at the end.</>}
      stage={stage}
      controls={controls}
      formula={<Formula items={[`\\text{clip} = x[n],\\; n = 0, 1, \\dots, 15999 \\quad (f_s = 16000\\ \\text{samples/s})`, `\\text{A recording is just an array of 16{,}000 numbers per second.}`]} />}
      data={
        <>
          <p><strong>Real recordings</strong> from the DroneAudioDataset (Al-Emadi et al.): one-second clips at 16 kHz.</p>
          <ul>
            <li>Drone clips: Parrot Bebop and Parrot Mambo, recorded indoors.</li>
            <li>Other clips: ESC-50 environmental sounds (helicopter, airplane, engine, train, wind…).</li>
            <li>All clips shown here come from the <strong>test split</strong>, so they never influenced the detector's settings.</li>
          </ul>
        </>
      }
      params={[
        { name: "Clip set", sym: "—", value: `${(s.view1Set % CLIP_SETS.length) + 1} of ${CLIP_SETS.length}`, effect: "Which three recordings you hear." },
        { name: "Your guess", sym: "—", value: `${answered} made`, effect: "Saved and revealed in View 10." },
        { name: "Confidence", sym: "%", value: "50–100", effect: "Compared with the detector's score at the end." },
        { name: "Compare mode", sym: "—", value: compare ? "on" : "off", effect: "Puts two clips on identical axes." },
      ]}
      howTo={
        <ul>
          <li><strong>Waveform</strong> (top): air pressure over one second, on a fixed ±0.5 axis so loudness is comparable.</li>
          <li><strong>Spectrum</strong> (bottom): how much of each pitch, 0 to 2,000 Hz. Peaks are strong pitches.</li>
          <li>Real recordings are not calibrated, so levels are relative to each clip's own peak.</li>
        </ul>
      }
      remember={<>To a computer, a sound is just a list of numbers. The question for the rest of the story: what pattern in those numbers says "drone"?</>}
    />
  );
}
