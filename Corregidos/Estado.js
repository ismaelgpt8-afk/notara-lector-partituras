// Estado.swift → Estado.js
// @Published → EventTarget: cada cambio emite 'cambio' con { propiedad, valor }.
import { Compas } from './Compas.js';

export class EstadoMetronomo extends EventTarget {
  static minBPM = 30;
  static maxBPM = 240;

  static ModoAcentos = Object.freeze({
    ninguno: 'ninguno',
    fuerte: 'fuerte',
    fuerteYMedio: 'fuerteYMedio',
  });

  static etiquetasAcentos = Object.freeze({
    ninguno: 'Sin acentos',
    fuerte: 'Fuerte',
    fuerteYMedio: 'Fuerte + medio',
  });

  #bpm = 80;
  #compas = Compas.cuatroCuartos;
  #enMarcha = false;
  #acentuar = true;
  #acentosMedios = true;
  #pulsoInicial = 0;
  #esperaInicial = 0;
  #cuentaAtrasActiva = false;
  #pulsaciones = [];

  #emitir(propiedad, valor) {
    this.dispatchEvent(new CustomEvent('cambio', { detail: { propiedad, valor } }));
  }

  get bpm() { return this.#bpm; }
  get compas() { return this.#compas; }
  set compas(valor) { this.#compas = valor; this.#emitir('compas', valor); }
  get enMarcha() { return this.#enMarcha; }
  set enMarcha(valor) { this.#enMarcha = valor; this.#emitir('enMarcha', valor); }
  get acentuar() { return this.#acentuar; }
  set acentuar(valor) { this.#acentuar = valor; this.#emitir('acentuar', valor); }
  get acentosMedios() { return this.#acentosMedios; }
  set acentosMedios(valor) { this.#acentosMedios = valor; this.#emitir('acentosMedios', valor); }
  get pulsoInicial() { return this.#pulsoInicial; }
  set pulsoInicial(valor) { this.#pulsoInicial = valor; this.#emitir('pulsoInicial', valor); }
  get esperaInicial() { return this.#esperaInicial; }
  set esperaInicial(valor) { this.#esperaInicial = valor; this.#emitir('esperaInicial', valor); }
  get cuentaAtrasActiva() { return this.#cuentaAtrasActiva; }
  set cuentaAtrasActiva(valor) { this.#cuentaAtrasActiva = Boolean(valor); this.#emitir('cuentaAtrasActiva', this.#cuentaAtrasActiva); }

  #fijarBPMInterno(valor) {
    this.#bpm = Math.min(Math.max(Math.round(valor), EstadoMetronomo.minBPM), EstadoMetronomo.maxBPM);
    this.#emitir('bpm', this.#bpm);
  }

  ajustarBPM(delta) {
    this.#fijarBPMInterno(this.#bpm + delta);
  }

  fijarBPM(valor) {
    this.#fijarBPMInterno(valor);
  }

  alternarMarcha() {
    this.enMarcha = !this.#enMarcha;
  }

  // MARK: - Tap tempo. `momento` en milisegundos (Date.now()).
  registrarPulsacion(momento = Date.now()) {
    const ultima = this.#pulsaciones[this.#pulsaciones.length - 1];
    if (ultima !== undefined && momento - ultima > 2000) {
      this.#pulsaciones = [];
    }
    this.#pulsaciones.push(momento);
    if (this.#pulsaciones.length > 5) {
      this.#pulsaciones.shift();
    }
    if (this.#pulsaciones.length < 2) return;

    const intervalos = [];
    for (let i = 1; i < this.#pulsaciones.length; i++) {
      intervalos.push(this.#pulsaciones[i] - this.#pulsaciones[i - 1]);
    }
    const media = intervalos.reduce((a, b) => a + b, 0) / intervalos.length;
    this.fijarBPM(Math.round(60000 / media));
  }

  // MARK: - Acentos
  get modoAcentos() {
    if (!this.#acentuar) return EstadoMetronomo.ModoAcentos.ninguno;
    return this.#acentosMedios ? EstadoMetronomo.ModoAcentos.fuerteYMedio : EstadoMetronomo.ModoAcentos.fuerte;
  }

  // Orden: sin acentos → fuerte → fuerte + medio → sin acentos
  ciclarAcentos() {
    switch (this.modoAcentos) {
      case EstadoMetronomo.ModoAcentos.ninguno:
        this.acentuar = true;
        this.acentosMedios = false;
        break;
      case EstadoMetronomo.ModoAcentos.fuerte:
        this.acentosMedios = true;
        break;
      case EstadoMetronomo.ModoAcentos.fuerteYMedio:
        this.acentuar = false;
        break;
    }
  }
}
