// Minimal 16-bit PCM WAV parser (mono), so analysis does not depend on Web Audio decoding.
export function parseWav(buffer) {
  const v = new DataView(buffer);
  let off = 12;
  let fs = 16000;
  let channels = 1;
  let bits = 16;
  while (off + 8 <= v.byteLength) {
    const id = String.fromCharCode(v.getUint8(off), v.getUint8(off + 1), v.getUint8(off + 2), v.getUint8(off + 3));
    const size = v.getUint32(off + 4, true);
    if (id === "fmt ") {
      channels = v.getUint16(off + 10, true);
      fs = v.getUint32(off + 12, true);
      bits = v.getUint16(off + 22, true);
    } else if (id === "data") {
      const n = Math.floor(size / (bits / 8) / channels);
      const x = new Float64Array(n);
      for (let i = 0; i < n; i++) x[i] = v.getInt16(off + 8 + i * channels * 2, true) / 32768;
      return { fs, x };
    }
    off += 8 + size + (size % 2);
  }
  throw new Error("No data chunk in WAV");
}

const cache = new Map();
export async function loadWav(url) {
  if (!cache.has(url)) {
    cache.set(
      url,
      fetch(url)
        .then((r) => {
          if (!r.ok) throw new Error(`Could not load ${url}`);
          return r.arrayBuffer();
        })
        .then(parseWav)
    );
  }
  return cache.get(url);
}
