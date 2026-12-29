// ReproductorMidi.swift → ReproductorMidi.js
// AVMIDIPlayer no tiene equivalente en la web. Se conserva el estado, la carga y el filtrado
// de pistas (bytes puros). La reproducción queda marcada: no se simula un motor MIDI.
// Combine/@Published → EventTarget con evento 'cambio' ({ propiedad, valor }).

export class ReproductorMIDI extends EventTarget {
  #midiData = null;
  #sonando = false;
  #estado = 'Sin MIDI';
  #posicionActual = 0;
  #duracion = 0;

  #emitir(propiedad, valor) {
    this.dispatchEvent(new CustomEvent('cambio', { detail: { propiedad, valor } }));
  }

  get sonando() { return this.#sonando; }
  get estado() { return this.#estado; }
  get posicionActual() { return this.#posicionActual; }
  get duracion() { return this.#duracion; }

  #fijarEstado(texto) {
    this.#estado = texto;
    this.#emitir('estado', texto);
  }

  #fijarSonando(valor) {
    this.#sonando = valor;
    this.#emitir('sonando', valor);
  }

  // midiData: Uint8Array con el contenido del .mid
  cargar(midiData) {
    this.#midiData = midiData;
    this.#fijarSonando(false);
    this.#posicionActual = 0;
    this.#duracion = 0;
    this.#prepararPlayer();
    this.#fijarEstado(`MIDI cargado (${midiData.length} bytes)`);
  }

  #prepararPlayer() {
    // TODO MIGRACIÓN: AVMIDIPlayer(data:soundBankURL:) no tiene equivalente en la web.
    // Pendiente elegir una librería de reproducción MIDI; duración y posición quedan en 0.
    if (!this.#midiData) return;
  }

  play() {
    if (this.#sonando) return;
    // TODO MIGRACIÓN: sin motor de reproducción MIDI todavía.
    this.#fijarEstado('Reproducción MIDI no disponible en la web (TODO MIGRACIÓN)');
  }

  pause() {
    this.#fijarSonando(false);
    this.#fijarEstado('Pausado');
  }

  alternarPlayPausa() {
    if (this.#sonando) this.pause();
    else this.play();
  }

  detener() {
    this.#fijarSonando(false);
    this.#fijarEstado('Detenido');
  }

  // indice < 0 → pista completa; si no, filtra la pista indicada (1-based tras el tempo)
  reproducirPista(indice) {
    if (!this.#midiData) return;
    if (this.#sonando) this.pause();

    const filtrado = indice < 0 ? null : filtrarMidi(this.#midiData, indice);
    this.cargar(filtrado ?? this.#midiData);
    this.play();
  }
}

function u32(b, o) {
  return ((b[o] << 24) | (b[o + 1] << 16) | (b[o + 2] << 8) | b[o + 3]) >>> 0;
}

function u16(b, o) {
  return (b[o] << 8) | b[o + 1];
}

// Devuelve un MIDI nuevo con la pista de tempo y la pista indicada, o null si no es válido.
export function filtrarMidi(data, indice) {
  if (data.length <= 14) return null;
  const b = data;
  if (!(b[0] === 0x4D && b[1] === 0x54 && b[2] === 0x68 && b[3] === 0x64)) return null;

  const headerLen = u32(b, 4);
  if (headerLen < 6 || b.length < 8 + headerLen) return null;

  const format = u16(b, 8);
  const numTracks = u16(b, 10);
  const division = u16(b, 12);

  if (!(format === 1 && numTracks > 1)) return data;

  const tracks = [];
  let offset = 8 + headerLen;
  while (offset + 8 <= b.length && tracks.length < numTracks) {
    if (!(b[offset] === 0x4D && b[offset + 1] === 0x54 && b[offset + 2] === 0x72 && b[offset + 3] === 0x6B)) break;
    const len = u32(b, offset + 4);
    const start = offset + 8;
    const end = start + len;
    if (end > b.length) break;
    tracks.push(b.slice(start, end));
    offset = end;
  }
  if (tracks.length !== numTracks) return data;

  const indicePista = Math.min(Math.max(indice + 1, 1), numTracks - 1);
  const seleccionadas = [tracks[0], tracks[indicePista]];

  const partes = [];
  partes.push(new Uint8Array([0x4D, 0x54, 0x68, 0x64, 0x00, 0x00, 0x00, 0x06, 0x00, 0x01, 0x00, 0x02,
    (division >> 8) & 0xFF, division & 0xFF]));

  for (const t of seleccionadas) {
    const l = t.length;
    partes.push(new Uint8Array([0x4D, 0x54, 0x72, 0x6B,
      (l >>> 24) & 0xFF, (l >>> 16) & 0xFF, (l >>> 8) & 0xFF, l & 0xFF]));
    partes.push(t);
  }

  const total = partes.reduce((suma, p) => suma + p.length, 0);
  const resultado = new Uint8Array(total);
  let pos = 0;
  for (const p of partes) {
    resultado.set(p, pos);
    pos += p.length;
  }
  return resultado;
}
