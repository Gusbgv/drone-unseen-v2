import { useMemo, useState } from "react";
import { useRealData } from "../data/realData.js";
import { REPO_URL, SITE_URL } from "../config.js";
import { Tex } from "../components/ui.jsx";

export default function Methods() {
  const { data } = useRealData();
  const [showEx, setShowEx] = useState(false);
  const exCounts = useMemo(() => {
    if (!data) return [];
    const m = new Map();
    data.summary.excluded.forEach((e) => m.set(e.reason, (m.get(e.reason) || 0) + 1));
    return [...m.entries()];
  }, [data]);
  const sm = data?.summary;
  return (
    <div className="page">
      <section className="view-head">
        <div className="view-num" aria-hidden="true">A</div>
        <div>
          <div className="eyebrow">Appendix</div>
          <h1 className="view-title">Data, model and methods</h1>
          <p className="lead">Everything behind the ten views: where the numbers come from, what is simulated, what is real, how we checked it, and what we assumed.</p>
        </div>
      </section>
      <div className="prose">
        <h2>Real data</h2>
        <p>
          DroneAudioDataset (Al-Emadi et al., 2019), binary partition. Drone clips are Parrot Bebop and Parrot Mambo recordings made indoors. Non-drone
          clips are one-second segments of ESC-50 environmental recordings (50 categories) and Speech Commands background noise. All audio is mono, 16 kHz.
        </p>
        {sm && (
          <table>
            <tbody>
              <tr><th>Clips scored</th><td>{sm.n_clips.toLocaleString()} ({sm.n_drone.toLocaleString()} drone, {sm.n_not_drone.toLocaleString()} not drone)</td></tr>
              <tr><th>Excluded</th><td>{sm.excluded.length.toLocaleString()}: {exCounts.map(([r, n]) => `${n.toLocaleString()} ${r}`).join(", ")}. <button className="btn ghost" style={{ padding: "2px 8px", fontSize: 12 }} onClick={() => setShowEx(!showEx)}>{showEx ? "hide list" : "show list"}</button></td></tr>
              <tr><th>Split</th><td>By parent recording (seed 7): {sm.n_tune.toLocaleString()} tune, {sm.n_test.toLocaleString()} test. Parent recordings shared between splits: {sm.checks.shared_parents}.</td></tr>
              <tr><th>Default τ</th><td>{sm.default_tau}: {sm.tau_rule}.</td></tr>
              <tr><th>Test AUC</th><td>detector (40–800 Hz) {sm.checks.auc_R40_test.toFixed(3)} · Project 1 range (100–800 Hz) {sm.checks.auc_R100_test.toFixed(3)} · loudness only {sm.checks.auc_loudness_test.toFixed(3)} · low-band only {sm.checks.auc_lowband_test.toFixed(3)}</td></tr>
            </tbody>
          </table>
        )}
        {showEx && sm && (
          <div className="card" style={{ maxHeight: 260, overflow: "auto", fontSize: 12 }}>
            {sm.excluded.map((e) => (
              <div key={e.clip_id} className="mono">{e.clip_id}: {e.reason}</div>
            ))}
          </div>
        )}
        <p>
          Deviation from the proposal: we planned to keep the "silence" clips as their own category. Many of them, and many padded ESC-50 segments, are
          exactly zero, so the detector score is undefined; they are excluded and counted above instead.
        </p>

        <h2>Detector</h2>
        <p>
          Welch power spectrum (Hann window, N = 2,048, hop 1,024). For every whole-number f₀ from 40 to 800 Hz, sum the power within one bin of each
          harmonic k·f₀ (k = 1 to 10, up to 4 kHz) and divide by the power from 40 Hz to 4 kHz:
        </p>
        <p><Tex display tex={"R = \\max_{f_0} \\frac{\\sum_{k=1}^{10} E(k f_0 \\pm w/2)}{E_{40\\text{–}4000}}, \\qquad \\text{drone if } R > \\tau"} /></p>
        <p>The browser (JavaScript) and the data pipeline (Python) implement it independently; an automated test checks they agree to within 0.001 on every demo clip.</p>

        <h2>Simulation model and valid ranges</h2>
        <table>
          <thead><tr><th>Effect</th><th>Model</th><th>Range</th></tr></thead>
          <tbody>
            <tr><td>Rotor tone</td><td>4 rotors, f₀ = B·RPM/60, harmonics a<sub>k</sub> = k<sup>−β</sup> (assumed), rotors 2 and 4 at RPM(1 + δ)</td><td>RPM 0–12,000; B 2–3; K ≤ 10</td></tr>
            <tr><td>Spreading</td><td>−20 log₁₀(r / 1 m), point source, free field</td><td>d 1–500 m, h 0–120 m, r ≥ 1 m</td></tr>
            <tr><td>Air absorption</td><td>ISO 9613-1 formula</td><td>T 0–35 °C, RH 10–100 %</td></tr>
            <tr><td>Doppler</td><td>f′ = f·c / (c − v<sub>r</sub>), c = 331.3 + 0.606 T; propagation delay ignored</td><td>|v<sub>r</sub>| ≤ 30 m/s</td></tr>
            <tr><td>Hearing</td><td>IEC 61672-1 A-weighting</td><td>—</td></tr>
            <tr><td>Wind</td><td>Low-passed pink noise, power ∝ u⁴ (illustrative)</td><td>u 0–20 m/s</td></tr>
            <tr><td>Source level</td><td>Adjustable assumption (default 85 dB at 1 m)</td><td>50–110 dB</td></tr>
            <tr><td>Sampling</td><td>16 kHz; harmonics at or above 8 kHz are flagged and not drawn</td><td>—</td></tr>
          </tbody>
        </table>

        <h2>Automated checks (Vitest)</h2>
        <ul>
          <li>Blade passage frequency: 6,000 RPM, 2 blades gives a 200 Hz peak within one bin.</li>
          <li>Spreading: doubling r lowers L by 6.02 dB.</li>
          <li>Absorption: 4.98 dB/km at 1 kHz, 20 °C, 70 % RH; ISO 9613-2 table values at 250 Hz to 4 kHz within 2.5 %.</li>
          <li>Doppler: 200 Hz at 10 m/s gives 206.0 Hz approaching and 194.3 Hz receding.</li>
          <li>A-weighting: 0.0 dB at 1 kHz, −19.1 dB at 100 Hz, −30.3 dB at 50 Hz.</li>
          <li>Wilson interval and AUC match statsmodels and scikit-learn reference values.</li>
          <li>Browser detector equals the Python detector on the real demo clips.</li>
          <li>Boundary cases: Nyquist warning, RPM = 0 is silent, r clamps at 1 m, |v<sub>r</sub>| clamps at 30 m/s, no parent recording in both splits.</li>
        </ul>

        <h2>Design practices adapted from IEEE VIS 2026</h2>
        <ul>
          <li><b>GNN101</b> (Lu et al.): a live formula strip under every view, overview-to-detail structure, browser-only delivery.</li>
          <li><b>Sounds Uncertain</b> (Dutt et al.): audio as an encoding: fixed gain, a neutral reference tone, no added effects.</li>
          <li><b>Trust inventory</b> (Wang et al.): simulations and real data are always labelled, and every rate carries its uncertainty, so trust can be calibrated rather than maximised.</li>
        </ul>

        <h2>Team</h2>
        <table>
          <tbody>
            <tr><th>Gustavo Garcia-Vargas</th><td>Views 1, 2, 6, 7, 8; shared store, detector, Python cross-check, deployment.</td></tr>
            <tr><th>Angel Bello Acatitlan</th><td>Views 3, 4, 5, 9, 10; dataset pipeline, group split, metrics and baselines.</td></tr>
          </tbody>
        </table>
        <p>
          Live site: <a href={SITE_URL}>{SITE_URL}</a>
          {REPO_URL && <> · Source code: <a href={REPO_URL}>{REPO_URL}</a></>}
        </p>

        <h2>References</h2>
        <ol className="small">
          <li>S. A. Al-Emadi, A. K. Al-Ali, A. Al-Ali, A. Mohamed. Audio Based Drone Detection and Identification using Deep Learning. IWCMC, 2019. Dataset: <a href="https://github.com/saraalemadi/DroneAudioDataset">github.com/saraalemadi/DroneAudioDataset</a> (academic and educational use licence).</li>
          <li>K. J. Piczak. ESC: Dataset for Environmental Sound Classification. ACM Multimedia, 2015.</li>
          <li>P. Warden. Speech Commands: A Dataset for Limited-Vocabulary Speech Recognition. arXiv:1804.03209, 2018.</li>
          <li>ISO 9613-1:1993. Acoustics: Attenuation of sound during propagation outdoors, Part 1.</li>
          <li>IEC 61672-1:2013. Electroacoustics: Sound level meters (A-weighting).</li>
          <li>L. E. Kinsler et al. Fundamentals of Acoustics, 4th ed. Wiley, 2000.</li>
          <li>California Department of Transportation. Typical Noise Levels. <a href="https://dot.ca.gov/programs/maintenance/pavement/noise-levels">dot.ca.gov</a></li>
          <li>T. Fawcett. An introduction to ROC analysis. Pattern Recognition Letters 27(8), 2006.</li>
          <li>E. B. Wilson. Probable inference, the law of succession, and statistical inference. JASA 22(158), 1927.</li>
          <li>Y. Lu et al. GNN101: Visual Learning of Graph Neural Networks in Your Web Browser. IEEE TVCG, 2026.</li>
          <li>M.-S. Dutt et al. Sounds Uncertain: Exploring the Affective Aspects of Sonification for Uncertainty Visualization. IEEE VIS 2026.</li>
          <li>H. W. Wang et al. Do You "Trust" This Visualization? An Inventory to Measure Trust in Visualizations. IEEE VIS 2026.</li>
          <li>B. Victor. Explorable Explanations, 2011.</li>
        </ol>
        <h2>AI assistance</h2>
        <p>We used Claude (Anthropic) to help build this site. AI-assisted code was accepted only after it passed the automated checks above and the Python cross-check. Design decisions and final content are our own.</p>
      </div>
    </div>
  );
}
