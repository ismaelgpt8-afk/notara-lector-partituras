// Tuner.swift → Tuner.js
export class TuningResult {
  constructor(note, octave, cents) {
    this.note = note;
    this.octave = octave;
    this.cents = cents;
  }

  get isInTune() {
    return Math.abs(this.cents) <= 5;
  }
}

export class Tuner {
  static #nombres = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'];
  #recientes = [];
  #maxLecturas = 5;
  referenceA;

  constructor(referenceA = 440) {
    this.referenceA = referenceA;
  }

  analyze(frequency) {
    this.#recientes.push(frequency);
    if (this.#recientes.length > this.#maxLecturas) this.#recientes.shift();

    const ordenadas = [...this.#recientes].sort((a, b) => a - b);
    const suavizada = ordenadas[Math.floor(ordenadas.length / 2)];

    const midi = 69 + 12 * Math.log2(suavizada / this.referenceA);
    const masCercana = Math.round(midi);
    const indice = ((masCercana % 12) + 12) % 12;
    const octave = Math.floor(masCercana / 12) - 1;

    return new TuningResult(Tuner.#nombres[indice], octave, (midi - masCercana) * 100);
  }

  reset() {
    this.#recientes = [];
  }
}
