// Numerical correctness and boundary checks from Section 4 of the proposal.
import { describe, it, expect } from "vitest";
import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { bladePassFreq, isoAbsorption, doppler, aWeight, receivedLevels, slantDistance } from "../src/model/physics.js";
import { droneSignal, passBy } from "../src/model/synth.js";
import { welchPower, FS } from "../src/model/dsp.js";
import { detect } from "../src/model/detector.js";
import { wilson, auc } from "../src/model/metrics.js";
import { parseWav } from "../src/model/wav.js";

const root = join(import.meta.dirname, "..");

describe("numerical checks", () => {
  it("1. blade passage frequency: 6,000 RPM, 2 blades -> 200 Hz, peak within one bin", () => {
    expect(bladePassFreq(6000, 2)).toBe(200);
    const x = droneSignal({ rpm: 6000, blades: 2, K: 1, r: 1, absorption: false });
    const p = welchPower(x, 1024);
    let best = 0;
    for (let b = 1; b < p.length; b++) if (p[b] > p[best]) best = b;
    expect(Math.abs((best * FS) / 1024 - 200)).toBeLessThanOrEqual(15.625);
  });

  it("2. spreading: doubling r lowers L by 6.02 dB", () => {
    const a = receivedLevels({ rpm: 6000, blades: 2, K: 1, Lsrc: 80, r: 10, tC: 20, rh: 70, absorption: false });
    const b = receivedLevels({ rpm: 6000, blades: 2, K: 1, Lsrc: 80, r: 20, tC: 20, rh: 70, absorption: false });
    expect(Math.abs(a.L - b.L - 6.0206)).toBeLessThan(0.05);
  });

  it("3. ISO 9613-1 absorption at 1 kHz, 20 C, 70 % RH is 4.98 dB/km (+-0.05)", () => {
    expect(Math.abs(isoAbsorption(1000, 20, 70) - 4.98)).toBeLessThan(0.05);
  });

  it("3b. ISO 9613-1 table values at other frequencies (20 C, 70 % RH)", () => {
    // ISO 9613-2 Table 2 (20 C, 70 % RH, values rounded to 0.1 dB/km):
    // 250 Hz 1.1, 500 Hz 2.8, 1 kHz 5.0, 2 kHz 9.0, 4 kHz 22.9
    const table = [[250, 1.1], [500, 2.8], [1000, 5.0], [2000, 9.0], [4000, 22.9]];
    for (const [f, v] of table) expect(Math.abs(isoAbsorption(f, 20, 70) - v) / v).toBeLessThan(0.025);
  });

  it("4. Doppler: 200 Hz, c = 343, 10 m/s -> 206.0 approaching, 194.3 receding", () => {
    expect(Math.abs(doppler(200, 10, 343) - 206.0)).toBeLessThan(0.1);
    expect(Math.abs(doppler(200, -10, 343) - 194.3)).toBeLessThan(0.1);
  });

  it("5. A-weighting: A(1000)=0.0, A(100)=-19.1, A(50)=-30.3 dB", () => {
    expect(Math.abs(aWeight(1000))).toBeLessThan(0.1);
    expect(Math.abs(aWeight(100) + 19.1)).toBeLessThan(0.1);
    expect(Math.abs(aWeight(50) + 30.3)).toBeLessThan(0.1);
  });

  it("6. metrics: Wilson interval and AUC match statsmodels / scikit-learn values", () => {
    // statsmodels proportion_confint(10, 20, method="wilson") = (0.2992980, 0.7007020)
    const [lo, hi] = wilson(10, 20);
    expect(Math.abs(lo - 0.299298)).toBeLessThan(1e-6);
    expect(Math.abs(hi - 0.700702)).toBeLessThan(1e-6);
    // roc_auc_score([0,0,1,1],[0.1,0.4,0.35,0.8]) = 0.75
    expect(auc([0.1, 0.4, 0.35, 0.8], [0, 0, 1, 1])).toBeCloseTo(0.75, 10);
  });

  it("7. cross-implementation: browser detector equals Python R on the demo clips", () => {
    const clips = JSON.parse(readFileSync(join(root, "public/data/clips.json"), "utf8"));
    const F = clips.fields;
    const rows = clips.rows.map((r) => Object.fromEntries(F.map((f, i) => [f, r[i]])));
    const withAudio = rows.filter((r) => r.audio);
    expect(withAudio.length).toBeGreaterThan(10);
    for (const r of withAudio) {
      const buf = readFileSync(join(root, "public/audio", r.audio));
      const { x } = parseWav(buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength));
      const d = detect(x);
      // audio was re-quantised to 16 bit on export, so allow 1e-3
      expect(Math.abs(d.R - r.R)).toBeLessThan(1e-3);
      expect(d.f0Hat).toBe(r.f0_hat);
    }
  });
});

describe("boundary checks", () => {
  it("1. Nyquist: 12,000 RPM, 4 blades puts harmonic 10 at 8 kHz and it is flagged", () => {
    const L = receivedLevels({ rpm: 12000, blades: 4, K: 10, Lsrc: 80, r: 10, tC: 20, rh: 70 });
    expect(L.harmonics[9].f).toBe(8000);
    expect(L.harmonics[9].nyquist).toBe(true);
  });
  it("2. no drone: RPM = 0 gives a silent signal", () => {
    const x = droneSignal({ rpm: 0, blades: 2, K: 5 });
    expect(x.every((v) => v === 0)).toBe(true);
  });
  it("4. zero distance and altitude clamp r to 1 m", () => {
    expect(slantDistance(0, 0)).toBe(1);
  });
  it("5. radial speed clamps at 30 m/s", () => {
    expect(doppler(200, 400, 343)).toBeCloseTo(doppler(200, 30, 343), 10);
  });
  it("pass-by pitch is higher while approaching than receding", () => {
    const { track } = passBy({ rpm: 6000, blades: 2, K: 1, v: 15, closest: 10, seconds: 4 });
    expect(track[0].f).toBeGreaterThan(200);
    expect(track[track.length - 1].f).toBeLessThan(200);
  });
});

describe("data checks", () => {
  it("no parent recording appears in both tune and test splits", () => {
    const s = JSON.parse(readFileSync(join(root, "public/data/summary.json"), "utf8"));
    expect(s.checks.shared_parents).toBe(0);
  });
  it("every demo audio file exists", () => {
    const files = new Set(readdirSync(join(root, "public/audio")));
    const clips = JSON.parse(readFileSync(join(root, "public/data/clips.json"), "utf8"));
    const ai = clips.fields.indexOf("audio");
    for (const r of clips.rows) if (r[ai]) expect(files.has(r[ai])).toBe(true);
  });
});
