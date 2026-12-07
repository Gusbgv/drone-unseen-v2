// Web Audio is used for playback only. Fixed gain, no normalisation: farther really sounds quieter.
// A clipping guard scales a buffer down only if it would exceed full scale, and reports that it did.
import { useEffect, useState } from "react";

let ctx = null;
let current = null;
const listeners = new Set();
let playingId = null;

function emit() {
  listeners.forEach((l) => l(playingId));
}

export function stopAudio() {
  if (current) {
    try {
      current.onended = null;
      current.stop();
    } catch {
      /* already stopped */
    }
    current = null;
  }
  playingId = null;
  emit();
}

/** Play a Float64Array/Float32Array at sample rate fs. Returns { guarded } when the clip guard engaged. */
export function playSamples(id, samples, fs = 16000, { loop = false } = {}) {
  stopAudio();
  if (!ctx) ctx = new (window.AudioContext || window.webkitAudioContext)();
  if (ctx.state === "suspended") ctx.resume();
  let peak = 0;
  for (let i = 0; i < samples.length; i++) peak = Math.max(peak, Math.abs(samples[i]));
  const guard = peak > 0.99 ? 0.99 / peak : 1;
  const buf = ctx.createBuffer(1, samples.length, fs);
  const ch = buf.getChannelData(0);
  // short fades avoid clicks
  const fade = Math.min(160, samples.length / 4);
  for (let i = 0; i < samples.length; i++) {
    let g = guard;
    if (!loop) {
      if (i < fade) g *= i / fade;
      if (i > samples.length - fade) g *= (samples.length - i) / fade;
    }
    ch[i] = samples[i] * g;
  }
  const src = ctx.createBufferSource();
  src.buffer = buf;
  src.loop = loop;
  src.connect(ctx.destination);
  src.onended = () => {
    if (current === src) {
      current = null;
      playingId = null;
      emit();
    }
  };
  src.start();
  current = src;
  playingId = id;
  emit();
  return { guarded: guard < 1, guard };
}

export function usePlaying() {
  const [id, setId] = useState(playingId);
  useEffect(() => {
    listeners.add(setId);
    return () => listeners.delete(setId);
  }, []);
  return id;
}

/** A short neutral 1 kHz reference tone for calibrating listening volume (Sounds Uncertain practice). */
export function referenceTone(fs = 16000) {
  const n = fs;
  const x = new Float64Array(n);
  for (let i = 0; i < n; i++) x[i] = 0.05 * Math.sin((2 * Math.PI * 1000 * i) / fs);
  return x;
}
