/**
 * Pure deterministic Signal Processing & Frequency Response engine:
 * - Multi-tone signal synthesis
 * - Real-input Discrete Fourier Transform (DFT) magnitude & phase spectrum
 * - 1st-order & 2nd-order Bode magnitude (dB) and phase (deg) curves
 */

export function sampleCompositeSignal(components = [{ amp: 1, freq: 2 }, { amp: 0.5, freq: 5 }], sampleRate = 32, count = 32) {
  const fs = Math.max(4, Math.min(256, Number(sampleRate) || 32));
  const N = Math.max(8, Math.min(256, Math.floor(Number(count) || 32)));
  const out = [];
  for (let n = 0; n < N; n += 1) {
    const t = n / fs;
    let y = 0;
    for (const c of components) {
      const amp = Number(c?.amp) || 0;
      const freq = Number(c?.freq) || 0;
      y += amp * Math.sin(2 * Math.PI * freq * t);
    }
    out.push({ n, t, y });
  }
  return { fs, N, samples: out };
}

export function computeDftSpectrum(samples = [], sampleRate = 32) {
  const N = samples.length;
  if (!N) return [];
  const half = Math.floor(N / 2);
  const bins = [];
  for (let k = 0; k <= half; k += 1) {
    let re = 0;
    let im = 0;
    for (let n = 0; n < N; n += 1) {
      const angle = (2 * Math.PI * k * n) / N;
      const val = typeof samples[n] === "number" ? samples[n] : Number(samples[n]?.y || 0);
      re += val * Math.cos(angle);
      im -= val * Math.sin(angle);
    }
    const rawMag = Math.hypot(re, im);
    // Single-sided amplitude normalization (DC & Nyquist unscaled by 2)
    const amplitude = k === 0 || (N % 2 === 0 && k === half) ? rawMag / N : (2 * rawMag) / N;
    bins.push({
      bin: k,
      freqHz: (k * sampleRate) / N,
      amplitude: Math.round(amplitude * 10000) / 10000,
      phaseDeg: Math.round(((Math.atan2(im, re) * 180) / Math.PI) * 10) / 10,
    });
  }
  return bins;
}

export function computeFirstOrderBode(cutoffHz = 100, minExp = 0, maxExp = 4, points = 41) {
  const fc = Math.max(1, Number(cutoffHz) || 100);
  const out = [];
  for (let i = 0; i < points; i += 1) {
    const exp = minExp + ((maxExp - minExp) * i) / Math.max(1, points - 1);
    const f = 10 ** exp;
    const ratio = f / fc;
    const mag = 1 / Math.sqrt(1 + ratio * ratio);
    const magDb = 20 * Math.log10(Math.max(1e-9, mag));
    const phaseDeg = (-Math.atan(ratio) * 180) / Math.PI;
    out.push({
      exp,
      freqHz: f,
      magDb: Math.round(magDb * 100) / 100,
      phaseDeg: Math.round(phaseDeg * 100) / 100,
    });
  }
  return out;
}

export function computeSecondOrderBode(naturalHz = 100, zeta = 0.25, minExp = 0, maxExp = 4, points = 41) {
  const fn = Math.max(1, Number(naturalHz) || 100);
  const z = Math.max(0.05, Math.min(2, Number(zeta) || 0.25));
  const out = [];
  for (let i = 0; i < points; i += 1) {
    const exp = minExp + ((maxExp - minExp) * i) / Math.max(1, points - 1);
    const f = 10 ** exp;
    const r = f / fn;
    const realPart = 1 - r * r;
    const imagPart = 2 * z * r;
    const mag = 1 / Math.hypot(realPart, imagPart);
    const magDb = 20 * Math.log10(Math.max(1e-9, mag));
    const phaseDeg = (-Math.atan2(imagPart, realPart) * 180) / Math.PI;
    out.push({
      exp,
      freqHz: f,
      magDb: Math.round(magDb * 100) / 100,
      phaseDeg: Math.round(phaseDeg * 100) / 100,
    });
  }
  return out;
}
