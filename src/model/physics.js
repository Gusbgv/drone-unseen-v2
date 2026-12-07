// Acoustic physics used by the SIMULATION views. Each function states its source.

/** Blade passage frequency f0 = B * RPM / 60 (Hz). */
export const bladePassFreq = (rpm, blades) => (blades * rpm) / 60;

/** Slant distance r = sqrt(d^2 + h^2), clamped to r >= 1 m. */
export const slantDistance = (d, h) => Math.max(1, Math.hypot(d, h));

/** Speed of sound in air (m/s), c = 331.3 + 0.606 T. */
export const speedOfSound = (tC) => 331.3 + 0.606 * tC;

/** Doppler shift for a source moving with radial velocity vr (positive = approaching). |vr| clamped to 30 m/s. */
export function doppler(f, vr, c) {
  const v = Math.max(-30, Math.min(30, vr));
  return (f * c) / (c - v);
}

/**
 * ISO 9613-1:1993 pure-tone atmospheric absorption coefficient, dB per km.
 * f in Hz, temperature in deg C, relative humidity in %, pressure in kPa.
 */
export function isoAbsorption(f, tC = 20, rh = 70, pa = 101.325) {
  const pr = 101.325;
  const T = tC + 273.15;
  const T0 = 293.15;
  const T01 = 273.16;
  const C = -6.8346 * Math.pow(T01 / T, 1.261) + 4.6151;
  const h = rh * Math.pow(10, C) * (pr / pa);
  const frO = (pa / pr) * (24 + (4.04e4 * h * (0.02 + h)) / (0.391 + h));
  const frN = (pa / pr) * Math.pow(T / T0, -0.5) * (9 + 280 * h * Math.exp(-4.17 * (Math.pow(T / T0, -1 / 3) - 1)));
  const f2 = f * f;
  const alpha =
    8.686 *
    f2 *
    (1.84e-11 * Math.pow(pa / pr, -1) * Math.pow(T / T0, 0.5) +
      Math.pow(T / T0, -2.5) *
        ((0.01275 * Math.exp(-2239.1 / T)) / (frO + f2 / frO) + (0.1068 * Math.exp(-3352.0 / T)) / (frN + f2 / frN)));
  return alpha * 1000; // dB/m -> dB/km
}

/** IEC 61672-1 A-weighting in dB. */
export function aWeight(f) {
  if (f <= 0) return -Infinity;
  const f2 = f * f;
  const ra =
    (Math.pow(12194, 2) * f2 * f2) /
    ((f2 + Math.pow(20.6, 2)) * Math.sqrt((f2 + Math.pow(107.7, 2)) * (f2 + Math.pow(737.9, 2))) * (f2 + Math.pow(12194, 2)));
  return 20 * Math.log10(ra) + 2.0;
}

/** Relative harmonic amplitudes a_k = k^-beta, normalised so sum of squares = 1. */
export function harmonicAmps(K, beta = 1) {
  const a = [];
  for (let k = 1; k <= K; k++) a.push(Math.pow(k, -beta));
  const norm = Math.sqrt(a.reduce((s, v) => s + v * v, 0));
  return a.map((v) => v / norm);
}

export const sumDb = (levels) => 10 * Math.log10(levels.reduce((s, L) => s + Math.pow(10, L / 10), 0) + 1e-30);

/**
 * Levels at the listener for every harmonic.
 * Lsrc: total source level at 1 m (dB SPL, an assumption). Returns per-harmonic and totals.
 */
export function receivedLevels({ rpm, blades, K, beta = 1, Lsrc, r, tC, rh, absorption = true }) {
  const f0 = bladePassFreq(rpm, blades);
  const amps = harmonicAmps(K, beta);
  const spreading = 20 * Math.log10(r / 1);
  const harmonics = amps.map((a, i) => {
    const f = (i + 1) * f0;
    const alpha = absorption ? isoAbsorption(f, tC, rh) : 0;
    const Lsrck = Lsrc + 20 * Math.log10(a);
    const L = Lsrck - spreading - (alpha * r) / 1000;
    return { k: i + 1, f, alpha, Lsrc: Lsrck, L, A: aWeight(f), LA: L + aWeight(f), nyquist: f >= 8000 };
  });
  const valid = harmonics.filter((h) => !h.nyquist && h.f > 0);
  return {
    f0,
    spreading,
    harmonics,
    L: valid.length ? sumDb(valid.map((h) => h.L)) : -Infinity,
    LA: valid.length ? sumDb(valid.map((h) => h.LA)) : -Infinity,
  };
}

/**
 * Familiar sound levels from Caltrans, "Typical Noise Levels" (dB; the page does not state the weighting).
 * https://dot.ca.gov/programs/maintenance/pavement/noise-levels
 * Simulated drone levels are placed beside these; real dBFS clips never are.
 */
export const FAMILIAR_LADDER = [
  { db: 110, label: "Front rows of a rock concert" },
  { db: 100, label: "Walkman at maximum level" },
  { db: 80, label: "Vacuum cleaner" },
  { db: 70, label: "Busy street traffic" },
  { db: 60, label: "Normal conversation" },
  { db: 20, label: "Whisper" },
  { db: 10, label: "Rustling leaves" },
  { db: 0, label: "Threshold of hearing" },
];

/** Plain-language audibility badge for an A-weighted level against an ambient background. */
export function audibilityBadge(LA, ambient = 40) {
  if (!isFinite(LA) || LA < ambient - 10) return { key: "inaudible", text: "INAUDIBLE", note: "well below the background" };
  if (LA < ambient) return { key: "buried", text: "BURIED", note: "below the background, hard to pick out" };
  if (LA < ambient + 10) return { key: "faint", text: "FAINT", note: "just above the background" };
  if (LA < 70) return { key: "clear", text: "CLEAR", note: "easy to notice" };
  return { key: "loud", text: "LOUD", note: "louder than busy traffic" };
}

/** Badge for a signal-to-noise ratio. */
export function snrBadge(snr) {
  if (snr < -10) return { key: "inaudible", text: "LOST", note: "noise is >10x stronger than the drone" };
  if (snr < 0) return { key: "buried", text: "BURIED", note: "noise is stronger than the drone" };
  if (snr < 10) return { key: "faint", text: "FAINT", note: "drone slightly stronger than noise" };
  return { key: "clear", text: "CLEAR", note: "drone clearly above the noise" };
}
