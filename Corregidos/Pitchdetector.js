// Pitchdetector.swift → Pitchdetector.js (struct PitchDetector → clase)
// Algoritmo YIN, sin cambios de lógica.
export class PitchDetector {
  minFreq = 60;
  maxFreq = 400;
  threshold = 0.1;
  minVolume = 0.01;

  detect(samples, sampleRate) {
    const sr = sampleRate;
    let suma = 0;
    for (let i = 0; i < samples.length; i++) suma += samples[i] * samples[i];
    const rms = Math.sqrt(suma / samples.length);
    if (rms <= this.minVolume) return null;

    const tauMin = Math.trunc(sr / this.maxFreq);
    const tauMax = Math.trunc(sr / this.minFreq);
    const ventana = Math.min(2048, samples.length - tauMax - 1);
    if (ventana <= 0) return null;

    const diff = new Float32Array(tauMax + 1);
    for (let tau = 1; tau <= tauMax; tau++) {
      let s = 0;
      for (let j = 0; j < ventana; j++) {
        const delta = samples[j] - samples[j + tau];
        s += delta * delta;
      }
      diff[tau] = s;
    }

    const cmnd = new Float32Array(tauMax + 1).fill(1);
    let acumulado = 0;
    for (let tau = 1; tau <= tauMax; tau++) {
      acumulado += diff[tau];
      cmnd[tau] = acumulado > 0 ? diff[tau] * tau / acumulado : 1;
    }

    let tau = tauMin;
    while (tau < tauMax) {
      if (cmnd[tau] < this.threshold) {
        while (tau + 1 < tauMax && cmnd[tau + 1] < cmnd[tau]) tau += 1;
        const a = cmnd[tau - 1];
        const b = cmnd[tau];
        const c = cmnd[tau + 1];
        const denom = a - 2 * b + c;
        const mejor = denom !== 0 ? tau + (a - c) / (2 * denom) : tau;
        return sr / mejor;
      }
      tau += 1;
    }
    return null;
  }
}
