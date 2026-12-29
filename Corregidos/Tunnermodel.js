// Tunnermodel.swift → Tunnermodel.js
// ObservableObject/@Published → EventTarget con evento 'cambio' ({ propiedad, valor }).
// DispatchQueue.main.async sobra: el callback de AudioEngine ya corre en el hilo principal.
import { AudioEngine } from './AudioEngine.js';
import { PitchDetector } from './Pitchdetector.js';
import { Tuner } from './Tuner.js';

export class TunerModel extends EventTarget {
  #note = 'E';
  #octave = 2;
  #frequency = null;
  #cents = 0;
  #isRunning = false;
  #referenceA = 440;

  #audio = new AudioEngine();
  #detector = new PitchDetector();
  #tuner = new Tuner();
  #misses = 0;

  // Umbral de retención: buffers sin señal antes de cortar.
  #missesThreshold = 12;

  #emitir(propiedad, valor) {
    this.dispatchEvent(new CustomEvent('cambio', { detail: { propiedad, valor } }));
  }

  get note() { return this.#note; }
  get octave() { return this.#octave; }
  get frequency() { return this.#frequency; }
  get cents() { return this.#cents; }
  get isRunning() { return this.#isRunning; }

  get referenceA() { return this.#referenceA; }
  set referenceA(valor) {
    this.#referenceA = valor;
    this.#tuner.referenceA = valor;
    this.#emitir('referenceA', valor);
  }

  toggle() {
    if (this.#isRunning) this.stop();
    else this.start();
  }

  async start() {
    this.#audio.onBuffer = (samples, sampleRate) => {
      const freq = this.#detector.detect(samples, sampleRate);
      this.#update(freq);
    };
    this.#isRunning = true;
    this.#emitir('isRunning', true);
    try {
      await this.#audio.start();
      if (!this.#isRunning) this.#audio.stop();
    } catch (error) {
      this.#audio.stop();
      this.#isRunning = false;
      this.#frequency = null;
      this.#tuner.reset();
      this.#emitir('isRunning', false);
      this.#emitir('frequency', null);
      console.error('No se pudo iniciar el afinador', error);
    }
  }

  stop() {
    this.#isRunning = false;
    this.#emitir('isRunning', false);
    this.#frequency = null;
    this.#emitir('frequency', null);
    this.#tuner.reset();
    this.#audio.stop();
  }

  #update(freq) {
    if (!this.#isRunning) return;
    if (freq !== null && freq !== undefined) {
      this.#misses = 0;
      const resultado = this.#tuner.analyze(freq);
      this.#note = resultado.note;
      this.#cents = resultado.cents;
      this.#frequency = freq;
      this.#emitir('note', this.#note);
      this.#emitir('cents', this.#cents);
      this.#emitir('frequency', this.#frequency);
    } else {
      this.#misses += 1;
      if (this.#misses >= this.#missesThreshold) {
        this.#tuner.reset();
        this.#frequency = null;
        this.#emitir('frequency', null);
      }
    }
  }
}
