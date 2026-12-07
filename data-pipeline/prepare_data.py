"""Build the real-data files used by Views 1, 5, 8, 9 and 10.

Usage:
    git clone https://github.com/saraalemadi/DroneAudioDataset.git
    python data-pipeline/prepare_data.py DroneAudioDataset/Binary_Drone_Audio

Writes:
    public/data/clips.json     one row per clip (features, detector scores, split)
    public/data/spectra.bin    uint8 spectrum per clip, 0 to 2,000 Hz, 128 bins
    public/data/summary.json   counts, exclusions, chosen default threshold, check values
    public/audio/*.wav         a small set of demo clips and background loops
"""
import json
import os
import re
import sys

import numpy as np
from scipy.io import wavfile

sys.path.insert(0, os.path.dirname(__file__))
from detector import detect, welch_power, FS  # noqa: E402

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT_DATA = os.path.join(ROOT, "public", "data")
OUT_AUDIO = os.path.join(ROOT, "public", "audio")

ESC50 = ["dog", "rooster", "pig", "cow", "frog", "cat", "hen", "insects", "sheep", "crow",
         "rain", "sea waves", "crackling fire", "crickets", "chirping birds", "water drops",
         "wind", "pouring water", "toilet flush", "thunderstorm", "crying baby", "sneezing",
         "clapping", "breathing", "coughing", "footsteps", "laughing", "brushing teeth",
         "snoring", "drinking sipping", "door knock", "mouse click", "keyboard typing",
         "door creaks", "can opening", "washing machine", "vacuum cleaner", "clock alarm",
         "clock tick", "glass breaking", "helicopter", "chainsaw", "siren", "car horn",
         "engine", "train", "church bells", "airplane", "fireworks", "hand saw"]

SPEC_BINS = 128          # 0 to 2,000 Hz at 15.625 Hz per bin
SPEC_RANGE_DB = 80.0


def describe(name, folder):
    stem = name[:-4]
    if folder == "yes_drone":
        parent = re.sub(r"_\d+_$", "", stem)
        cat = "Bebop drone" if "bebop" in stem.lower() else "Mambo drone"
        return parent, cat, 1
    m = re.match(r"^(\d+-\d+-[A-Z])-(\d+)$", stem)
    if m:
        num = m.group(2)
        cls = int(num[:-1]) if len(num) > 1 else 0
        return m.group(1) + "-" + str(cls), ESC50[cls], 0
    noise = re.sub(r"\d+$", "", stem).rstrip("_")
    return "noise:" + noise, noise.replace("_", " "), 0


def to_float(x):
    if x.dtype == np.int16:
        return x.astype(np.float64) / 32768.0
    if x.dtype == np.int32:
        return x.astype(np.float64) / 2147483648.0
    return x.astype(np.float64)


def features(x):
    rms = float(np.sqrt(np.mean(x ** 2)))
    n = 16384
    spec = np.abs(np.fft.rfft(x[:n] * np.hanning(min(len(x), n)), n)) ** 2
    f = np.fft.rfftfreq(n, 1 / FS)
    sel = (f >= 50) & (f <= 4000)
    peak = float(f[sel][np.argmax(spec[sel])])
    total = spec[(f >= 50) & (f <= 8000)].sum() + 1e-20
    low = float(spec[(f >= 50) & (f < 500)].sum() / total)
    return 20 * np.log10(rms + 1e-12), peak, low


def compact_spectrum(x):
    p = welch_power(x)               # 1,025 bins at 7.8125 Hz
    p = p[:256].reshape(128, 2).mean(axis=1)
    db = 10 * np.log10(p + 1e-20)
    db = db - db.max()
    q = np.clip((db + SPEC_RANGE_DB) / SPEC_RANGE_DB * 255, 0, 255)
    return q.astype(np.uint8)


def group_split(parents, labels, seed=7):
    rng = np.random.default_rng(seed)
    split = {}
    for lab in (0, 1):
        ps = sorted({p for p, l in zip(parents, labels) if l == lab})
        rng.shuffle(ps)
        for i, p in enumerate(ps):
            split[p] = "test" if i % 2 == 0 else "tune"
    return split


def auc(scores, labels):
    s = np.asarray(scores)
    y = np.asarray(labels)
    order = np.argsort(s, kind="mergesort")
    ranks = np.empty(len(s))
    ranks[order] = np.arange(1, len(s) + 1)
    # average ranks for ties
    _, inv, counts = np.unique(s, return_inverse=True, return_counts=True)
    sums = np.bincount(inv, weights=ranks)
    ranks = (sums / counts)[inv]
    n1 = y.sum()
    n0 = len(y) - n1
    return float((ranks[y == 1].sum() - n1 * (n1 + 1) / 2) / (n1 * n0))


def main(src):
    os.makedirs(OUT_DATA, exist_ok=True)
    os.makedirs(OUT_AUDIO, exist_ok=True)
    rows, spectra, excluded, audio_cache = [], [], [], {}
    files = []
    for folder in ("yes_drone", "unknown"):
        for name in sorted(os.listdir(os.path.join(src, folder))):
            if name.endswith(".wav"):
                files.append((folder, name))
    for i, (folder, name) in enumerate(files):
        path = os.path.join(src, folder, name)
        try:
            sr, raw = wavfile.read(path)
        except Exception as e:  # unreadable
            excluded.append({"clip_id": name, "reason": "unreadable"})
            continue
        x = to_float(raw)
        if x.ndim > 1:
            x = x.mean(axis=1)
        if sr != FS:
            excluded.append({"clip_id": name, "reason": f"sample rate {sr}"})
            continue
        dur = len(x) / sr
        if dur < 0.9:
            excluded.append({"clip_id": name, "reason": "shorter than 0.9 s"})
            continue
        if not np.any(x):
            excluded.append({"clip_id": name, "reason": "all zeros"})
            continue
        x = x[:FS]  # analyse the first second so every clip has equal length
        parent, cat, label = describe(name, folder)
        rms, peak, low = features(x)
        d40 = detect(x, 40)
        d100 = detect(x, 100)
        rows.append({"clip_id": name, "parent_id": parent, "label": label, "category": cat,
                     "dur_s": round(dur, 3), "rms_dbfs": round(rms, 2), "peak_hz": round(peak, 1),
                     "low_frac": round(low, 4), "R": round(d40["R"], 5), "f0_hat": d40["f0_hat"],
                     "R100": round(d100["R"], 5), "f0_hat100": d100["f0_hat"]})
        spectra.append(compact_spectrum(x))
        audio_cache[name] = (folder, x)
        if i % 1000 == 0:
            print(f"{i}/{len(files)}", flush=True)

    split = group_split([r["parent_id"] for r in rows], [r["label"] for r in rows])
    for r in rows:
        r["split"] = split[r["parent_id"]]

    # Default threshold: chosen on the TUNE split only, the smallest tau with FPR <= 10 %.
    tune_neg = np.array([r["R"] for r in rows if r["split"] == "tune" and r["label"] == 0])
    tau = float(np.quantile(tune_neg, 0.90))

    test = [r for r in rows if r["split"] == "test"]
    y = [r["label"] for r in test]
    checks = {
        "auc_R40_test": auc([r["R"] for r in test], y),
        "auc_R100_test": auc([r["R100"] for r in test], y),
        "auc_loudness_test": auc([r["rms_dbfs"] for r in test], y),
        "auc_lowband_test": auc([r["low_frac"] for r in test], y),
    }
    parents_test = {r["parent_id"] for r in test}
    parents_tune = {r["parent_id"] for r in rows if r["split"] == "tune"}
    checks["shared_parents"] = len(parents_test & parents_tune)

    # Demo clips (test split only) for View 1 and the View 8 clip card.
    wanted = [("Bebop drone", 2), ("Mambo drone", 2), ("helicopter", 1), ("airplane", 1),
              ("engine", 1), ("train", 1), ("wind", 1), ("rain", 1), ("chainsaw", 1),
              ("vacuum cleaner", 1), ("washing machine", 1), ("white noise", 1)]
    demo = {}
    for cat, n in wanted:
        cands = [r for r in test if r["category"] == cat and abs(r["rms_dbfs"]) < 40]
        cands.sort(key=lambda r: r["clip_id"])
        for r in cands[:n]:
            fname = "clip_" + re.sub(r"[^A-Za-z0-9]+", "_", r["clip_id"][:-4]) + ".wav"
            x = audio_cache[r["clip_id"]][1]
            wavfile.write(os.path.join(OUT_AUDIO, fname), FS, (np.clip(x, -1, 1) * 32767).astype(np.int16))
            demo[r["clip_id"]] = fname
    for r in rows:
        r["audio"] = demo.get(r["clip_id"])

    # Background loops for View 5: five consecutive segments of one parent recording.
    for cat, out in (("engine", "bg_engine.wav"), ("rain", "bg_rain.wav"), ("wind", "bg_wind.wav")):
        par = sorted({r["parent_id"] for r in rows if r["category"] == cat})[0]
        segs = sorted([r["clip_id"] for r in rows if r["parent_id"] == par])
        x = np.concatenate([audio_cache[s][1] for s in segs])
        x = x / (np.sqrt(np.mean(x ** 2)) + 1e-12) * 0.1  # unit-free: scaled to RMS 0.1
        wavfile.write(os.path.join(OUT_AUDIO, out), FS, (np.clip(x, -1, 1) * 32767).astype(np.int16))

    cats = sorted({r["category"] for r in rows}, key=lambda c: (0 if "drone" in c else 1, c))
    fields = ["clip_id", "parent_id", "label", "category", "dur_s", "rms_dbfs", "peak_hz",
              "low_frac", "R", "f0_hat", "R100", "f0_hat100", "split", "audio"]
    packed = []
    for r in rows:
        row = [r[f] for f in fields]
        row[3] = cats.index(r["category"])
        row[12] = 1 if r["split"] == "test" else 0
        packed.append(row)
    with open(os.path.join(OUT_DATA, "clips.json"), "w") as f:
        json.dump({"fields": fields, "categories": cats, "rows": packed}, f, separators=(",", ":"))
    np.stack(spectra).tofile(os.path.join(OUT_DATA, "spectra.bin"))

    summary = {
        "n_clips": len(rows), "n_drone": sum(r["label"] for r in rows),
        "n_not_drone": sum(1 - r["label"] for r in rows),
        "n_test": len(test), "n_tune": len(rows) - len(test),
        "excluded": excluded, "default_tau": round(tau, 4),
        "tau_rule": "90th percentile of R on tune-split non-drone clips (FPR about 10 % on tune)",
        "spectrum": {"bins": SPEC_BINS, "hz_per_bin": 15.625, "range_db": SPEC_RANGE_DB,
                     "note": "dB relative to each clip's own maximum"},
        "checks": checks, "detector": {"N": 2048, "hop": 1024, "band": [40, 4000], "K": 10,
                                       "f0_search": [40, 800], "tooth_width_hz": 15.625},
    }
    with open(os.path.join(OUT_DATA, "summary.json"), "w") as f:
        json.dump(summary, f, indent=1)
    print(json.dumps({k: v for k, v in summary.items() if k != "excluded"}, indent=1))
    print("excluded:", len(excluded))


if __name__ == "__main__":
    main(sys.argv[1] if len(sys.argv) > 1 else "DroneAudioDataset/Binary_Drone_Audio")
