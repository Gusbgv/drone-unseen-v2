// Evaluation metrics: ROC, AUC, Wilson score interval. Checked against scikit-learn and statsmodels.

/** Wilson 95% interval for k successes out of n. Returns [lo, hi] or [NaN, NaN] when n = 0. */
export function wilson(k, n, z = 1.959963984540054) {
  if (!n) return [NaN, NaN];
  const p = k / n;
  const z2 = z * z;
  const den = 1 + z2 / n;
  const centre = (p + z2 / (2 * n)) / den;
  const half = (z * Math.sqrt((p * (1 - p)) / n + z2 / (4 * n * n))) / den;
  return [Math.max(0, centre - half), Math.min(1, centre + half)];
}

/** AUC via the rank-sum (Mann-Whitney) statistic with tie handling. */
export function auc(scores, labels) {
  const idx = scores.map((s, i) => i).sort((a, b) => scores[a] - scores[b]);
  const ranks = new Float64Array(scores.length);
  let i = 0;
  while (i < idx.length) {
    let j = i;
    while (j + 1 < idx.length && scores[idx[j + 1]] === scores[idx[i]]) j++;
    const r = (i + j) / 2 + 1;
    for (let m = i; m <= j; m++) ranks[idx[m]] = r;
    i = j + 1;
  }
  let n1 = 0;
  let sum = 0;
  labels.forEach((l, k) => {
    if (l) {
      n1++;
      sum += ranks[k];
    }
  });
  const n0 = labels.length - n1;
  if (!n1 || !n0) return NaN;
  return (sum - (n1 * (n1 + 1)) / 2) / (n1 * n0);
}

/** ROC points (FPR, TPR) sweeping the threshold from high to low. */
export function rocCurve(scores, labels) {
  const idx = scores.map((s, i) => i).sort((a, b) => scores[b] - scores[a]);
  const P = labels.reduce((s, l) => s + (l ? 1 : 0), 0);
  const N = labels.length - P;
  const pts = [{ fpr: 0, tpr: 0, tau: Infinity }];
  let tp = 0;
  let fp = 0;
  for (let i = 0; i < idx.length; i++) {
    if (labels[idx[i]]) tp++;
    else fp++;
    const next = idx[i + 1];
    if (next === undefined || scores[next] !== scores[idx[i]]) pts.push({ fpr: fp / N, tpr: tp / P, tau: scores[idx[i]] });
  }
  return pts;
}

/** Confusion counts at threshold tau (declare drone when score > tau). */
export function confusion(scores, labels, tau) {
  let tp = 0, fp = 0, tn = 0, fn = 0;
  for (let i = 0; i < scores.length; i++) {
    const yes = scores[i] > tau;
    if (labels[i]) yes ? tp++ : fn++;
    else yes ? fp++ : tn++;
  }
  return { tp, fp, tn, fn };
}

/** False alarms per hour of non-drone audio, each clip lasting clipSeconds. */
export const falseAlarmsPerHour = (fp, nNeg, clipSeconds = 1) => (nNeg ? fp / ((nNeg * clipSeconds) / 3600) : NaN);
