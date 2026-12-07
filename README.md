# Drone, Unseen 2.0

**How can a microphone hear a drone you can't see, and when does it fail?**

An interactive story in ten views for CS undergraduates with no signal-processing background.
CPS 5745 final project by Gustavo Garcia-Vargas and Angel Bello Acatitlan, Kean University, Fall 2026.

| Act | Views |
|---|---|
| Context | 1 Drone or not? (real clips, guess game) |
| Mechanism | 2 Spin to sing (3D rotor) · 3 How far, how high? (3D propagation, ISO absorption, A-weighting) · 4 Coming and going (3D Doppler) · 5 A noisy world · 6 Seeing sound (spectrogram lab, 3D terrain) · 7 Pull it out (band-pass vs. comb) |
| Evidence | 8 Making the call · 9 How sure are we? (ROC, Wilson CIs, FA/h, per-category, baselines) · 10 Where it breaks (Monte Carlo failure map, 3D) |

Each view is its own page (React Router). All parameters live in one shared Zustand store saved in `sessionStorage`, so settings carry from page to page.

## Run it in VS Code

Requires Node 18 or newer.

```bash
npm install
npm run dev        # opens http://localhost:5173
npm test           # 15 numerical, boundary and cross-implementation checks
npm run build      # production build into dist/
npm run preview    # serve the production build locally
```

## Deploy to Vercel (replacing the original site)

The project is a standard Vite app; `vercel.json` adds the rewrite that lets every page URL (for example `/how-sure`) load directly.

**If the original site is deployed from a GitHub repository** (most likely):

1. In your local clone of that repository, delete the old source files (keep the `.git` folder).
2. Copy everything from this folder into it.
3. Commit and push to the branch Vercel deploys (usually `main`):
   ```bash
   git add -A
   git commit -m "Drone, Unseen 2.0"
   git push
   ```
4. Vercel rebuilds automatically. In the Vercel project settings check: Framework preset **Vite**, Build command `npm run build`, Output directory `dist`.

**If you deploy with the Vercel CLI instead:**

```bash
npm i -g vercel
vercel link        # choose the existing hear-the-drone project
vercel --prod
```

Before deploying, set `REPO_URL` in `src/config.js` to the public repository link so the footer and Methods page show it.

## Real data pipeline (optional, already run)

`public/data/` and `public/audio/` are already generated. To rebuild them:

```bash
git clone https://github.com/saraalemadi/DroneAudioDataset.git
pip install -r data-pipeline/requirements.txt
python data-pipeline/prepare_data.py DroneAudioDataset/Binary_Drone_Audio
```

It scores 11,704 clips (10,502 after excluding all-zero and short clips), splits them by parent recording (seed 7), picks the default threshold on the tune split, and exports 14 demo clips plus 3 background loops. The full dataset is **not** redistributed; only that small demo set is included, under the dataset's academic and educational use licence.

## Project layout

```
src/
  model/        physics.js, synth.js, dsp.js, detector.js, filters.js, metrics.js  (all analysis; tested)
  views/        View1..View10, Home, Methods, registry.js (titles and nav order)
  components/   ViewLayout (shared page structure), ui (sliders, badges, formula strip), ClipCard
  charts/       Spectrogram (canvas), waveform/spectrum/line charts, decision charts
  three/        Quadcopter, Surface3D (React Three Fiber)
  workers/      montecarlo.worker.js (View 10)
  store.js      shared state
data-pipeline/  detector.py (reference twin of detector.js), prepare_data.py
tests/          model.test.js (Vitest)
```

## Key results on the real test split (5,244 clips)

| Score | AUC |
|---|---|
| Harmonic detector, f₀ search 40 to 800 Hz | 0.712 |
| Same detector, Project 1 range 100 to 800 Hz | 0.270 |
| Loudness only (baseline) | 0.491 |
| Low-band energy only (baseline) | 0.576 |
