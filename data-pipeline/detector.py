"""Harmonic-sum drone detector, Python reference implementation.

This file must stay in step with src/model/detector.js. Both compute:

  P(b)   Welch power spectrum: Hann window, N = 2048, hop = N/2, fs = 16 kHz
  E_band total power between 40 Hz and 4,000 Hz
  for every integer f0 in [f0_min, 800] Hz:
      S(f0) = sum over k = 1..K (k*f0 <= 4,000 Hz) of the power in the bins
              whose centre lies within one bin of k*f0  (tooth width w = 2 * df)
  R      = max S(f0) / E_band,  f0_hat = argmax S(f0)

Bin limits are computed with integer arithmetic so that JavaScript and Python
select exactly the same bins.
"""
import numpy as np

FS = 16000
N = 2048
HOP = N // 2
BAND_LO, BAND_HI = 40, 4000
F0_MAX = 800
K = 10


def welch_power(x, n=N, hop=HOP):
    x = np.asarray(x, dtype=np.float64)
    if len(x) < n:
        x = np.concatenate([x, np.zeros(n - len(x))])
    win = 0.5 - 0.5 * np.cos(2 * np.pi * np.arange(n) / n)  # periodic Hann
    starts = range(0, len(x) - n + 1, hop)
    acc = np.zeros(n // 2 + 1)
    count = 0
    for s in starts:
        spec = np.fft.rfft(x[s:s + n] * win)
        acc += spec.real ** 2 + spec.imag ** 2
        count += 1
    return acc / max(count, 1)


def _tooth_tables(f0_min, fs=FS, n=N, k_max=K):
    """For each f0 and harmonic k: [lo, hi] bin range (inclusive), or empty."""
    band_lo_bin = -((-BAND_LO * n) // fs)  # ceil
    band_hi_bin = (BAND_HI * n) // fs       # floor
    f0s = np.arange(f0_min, F0_MAX + 1)
    los, his = [], []
    for f0 in f0s:
        lo_row, hi_row = [], []
        for k in range(1, k_max + 1):
            c = k * f0 * n  # centre in units of fs-bins
            if k * f0 > BAND_HI:
                lo_row.append(1)
                hi_row.append(0)
                continue
            lo = -((-(c - fs)) // fs)  # ceil((c - fs) / fs)
            hi = (c + fs) // fs        # floor((c + fs) / fs)
            lo = max(lo, band_lo_bin)
            hi = min(hi, band_hi_bin)
            lo_row.append(lo)
            hi_row.append(hi)
        los.append(lo_row)
        his.append(hi_row)
    return f0s, np.array(los), np.array(his), band_lo_bin, band_hi_bin


_TABLES = {}


def detect(x, f0_min=40, fs=FS):
    key = f0_min
    if key not in _TABLES:
        _TABLES[key] = _tooth_tables(f0_min)
    f0s, los, his, blo, bhi = _TABLES[key]
    p = welch_power(x)
    cs = np.concatenate([[0.0], np.cumsum(p)])
    e_band = cs[bhi + 1] - cs[blo] + 1e-20
    valid = his >= los
    tooth = np.where(valid, cs[np.clip(his + 1, 0, len(cs) - 1)] - cs[np.clip(los, 0, len(cs) - 1)], 0.0)
    s = tooth.sum(axis=1)
    i = int(np.argmax(s))
    return {"R": float(s[i] / e_band), "f0_hat": float(f0s[i])}
