// ScoreController.swift → ScoreController.js
// WKWebView + evaluateJavaScript → la partitura vive en la misma página.
// Se llama directamente a sus funciones en this.partitura (mismos nombres que en el HTML original).
// NotificationCenter → evento 'reproduccionPartitura' en window.
// DispatchWorkItem/asyncAfter → setTimeout/clearTimeout.
// @Published → EventTarget con evento 'cambio' ({ propiedad, valor }).
import { Compas, factorPulso } from './Compas.js';

export class ScoreController extends EventTarget {
  // Ajuste en segundos para el primer arranque tras abrir la partitura (ajustable)
  static adelantoPrimerArranque = 0.080;

  partitura = null;     // objeto con togglePlay(), posicionCuenta(), moverCompas(), ... (TODO MIGRACIÓN: exponer desde la partitura)
  metronomo = null;     // EstadoMetronomo

  #clicActivo = true;
  #pistas = [];
  #tieneTablatura = false;
  #silenciadas = new Set();
  #solistas = new Set();
  #volumenes = new Map();
  #ocultas = new Set();
  #cuentaAtras = false;
  #bucleActivo = false;
  #bucleMarcado = false;

  #esperandoCuenta = false;
  #reproduciendo = false;
  #trabajoCuenta = null;
  #primeraVez = true;

  constructor() {
    super();
    window.addEventListener('reproduccionPartitura', (evento) => {
      this.#reproduciendo = evento.detail?.sonando ?? false;
    });
  }

  #emitir(propiedad, valor) {
    this.dispatchEvent(new CustomEvent('cambio', { detail: { propiedad, valor } }));
  }

  get clicActivo() { return this.#clicActivo; }
  get pistas() { return this.#pistas; }
  get tieneTablatura() { return this.#tieneTablatura; }
  get silenciadas() { return this.#silenciadas; }
  get solistas() { return this.#solistas; }
  get volumenes() { return this.#volumenes; }
  get ocultas() { return this.#ocultas; }
  get cuentaAtras() { return this.#cuentaAtras; }
  set cuentaAtras(v) { this.#cuentaAtras = v; this.#emitir('cuentaAtras', v); }
  get bucleActivo() { return this.#bucleActivo; }
  set bucleActivo(v) { this.#bucleActivo = v; this.#emitir('bucleActivo', v); }
  get bucleMarcado() { return this.#bucleMarcado; }
  set bucleMarcado(v) { this.#bucleMarcado = v; this.#emitir('bucleMarcado', v); }

  #cancelarCuenta() {
    clearTimeout(this.#trabajoCuenta);
    this.#trabajoCuenta = null;
    this.#esperandoCuenta = false;
  }

  togglePlay() {
    // Si hay cuenta atrás en curso, el mismo botón la cancela
    if (this.#esperandoCuenta) {
      this.#cancelarCuenta();
      if (this.metronomo) this.metronomo.cuentaAtrasActiva = false;
      if (this.metronomo) this.metronomo.enMarcha = false;
      return;
    }

    this.partitura?.prepararInicio?.();
    const estado = this.metronomo;
    if (!this.#cuentaAtras || this.#reproduciendo || !estado || estado.enMarcha) {
      this.partitura?.togglePlay();
      return;
    }

    this.#esperandoCuenta = true;
    // Posición del cursor: "pulso|resto|..." (se espera 3 partes) o cadena vacía
    const resultado = this.partitura?.posicionCuenta?.() ?? '';
    const partes = typeof resultado === 'string' && resultado ? resultado.split('|') : [];
    const completo = partes.length === 3;

    // El número de pulsos sale siempre del compás seleccionado en el metrónomo
    const pulsos = estado.compas.pulsos;
    const pulso = completo ? (parseInt(partes[0], 10) || 0) % pulsos : 0;
    const resto = completo ? (parseFloat(partes[1]) || 0) : 0;
    const periodo = (60 / estado.bpm) * factorPulso(estado.compas);

    estado.pulsoInicial = pulso;
    estado.esperaInicial = 0;
    estado.cuentaAtrasActiva = true;
    estado.enMarcha = true;

    // La partitura entra en el pulso del cursor, con el resto de tiempo que le falte
    const adelanto = this.#primeraVez ? ScoreController.adelantoPrimerArranque : 0;
    this.#primeraVez = false;
    const duracionMs = ((pulsos + resto) * periodo - adelanto) * 1000;

    this.#trabajoCuenta = setTimeout(() => {
      this.#esperandoCuenta = false;
      this.#trabajoCuenta = null;
      estado.cuentaAtrasActiva = false;
      this.partitura?.togglePlay();
    }, duracionMs);
  }

  detener() {
    this.#cancelarCuenta();
    this.#reproduciendo = false;
    if (this.metronomo) this.metronomo.cuentaAtrasActiva = false;
    if (this.metronomo?.enMarcha) this.metronomo.enMarcha = false;
    this.partitura?.detener?.();
  }

  // Fin de una vuelta del bucle: cuenta atrás con el compás del metrónomo y reinicio del tramo
  finVuelta() {
    if (!this.#bucleActivo) return;
    if (this.#cuentaAtras) this.partitura?.prepararCuentaVuelta?.();
    const estado = this.metronomo;
    if (!this.#cuentaAtras || !estado) {
      this.partitura?.reanudarVuelta?.();
      return;
    }
    estado.enMarcha = false;
    this.#esperandoCuenta = true;
    this.#trabajoCuenta = setTimeout(() => {
      if (!this.#esperandoCuenta) return;
      this.#esperandoCuenta = false;
      this.#trabajoCuenta = null;
      this.#lanzarCuenta(0, 0, 0, () => this.partitura?.reanudarVuelta?.());
    }, 100);
  }

  // Cuenta atrás de un compás completo (pulsos del compás seleccionado en el metrónomo)
  #lanzarCuenta(pulso, resto, adelanto, alTerminar) {
    const estado = this.metronomo;
    if (!estado) { alTerminar(); return; }
    this.#esperandoCuenta = true;
    const pulsos = estado.compas.pulsos;
    const periodo = (60 / estado.bpm) * factorPulso(estado.compas);
    estado.pulsoInicial = pulso;
    estado.esperaInicial = 0;
    estado.cuentaAtrasActiva = true;
    estado.enMarcha = true;
    const duracionMs = ((pulsos + resto) * periodo - adelanto) * 1000;
    this.#trabajoCuenta = setTimeout(() => {
      this.#esperandoCuenta = false;
      this.#trabajoCuenta = null;
      estado.cuentaAtrasActiva = false;
      alTerminar();
    }, duracionMs);
  }

  moverCompas(delta) {
    this.partitura?.moverCompas?.(delta);
  }

  zoom(paso) {
    this.partitura?.zoomPartitura?.(paso);
  }

  alternarBucle() {
    this.partitura?.alternarBucle?.();
  }

  toggleClick() {
    this.#clicActivo = !this.#clicActivo;
    this.#emitir('clicActivo', this.#clicActivo);
    this.partitura?.setClick?.(this.#clicActivo);
  }

  actualizarPistas(nombres, tieneTablatura = false) {
    this.#primeraVez = true;
    this.#pistas = nombres;
    this.#tieneTablatura = Boolean(tieneTablatura);
    this.#volumenes = new Map();
    this.#ocultas = new Set();
    this.partitura?.limpiarOcultas?.();
    this.#silenciadas = new Set();
    this.#solistas = new Set();
    this.#emitir('pistas', nombres);
    this.#emitir('tieneTablatura', this.#tieneTablatura);
  }

  alternarSilencio(indice) {
    if (this.#silenciadas.has(indice)) this.#silenciadas.delete(indice);
    else this.#silenciadas.add(indice);
    this.partitura?.toggleMute?.(indice);
    this.#emitir('silenciadas', this.#silenciadas);
  }

  alternarSolo(indice) {
    if (this.#solistas.has(indice)) this.#solistas.delete(indice);
    else this.#solistas.add(indice);
    this.partitura?.toggleSolo?.(indice);
    this.#emitir('solistas', this.#solistas);
  }

  // Al recargar la partitura (cambio de modo claro/oscuro): para la reproducción y el metrónomo
  detenerPorCambioDeTema() {
    this.#cancelarCuenta();
    this.#reproduciendo = false;
    if (this.metronomo) this.metronomo.enMarcha = false;
  }

  alternarVisible(indice) {
    if (this.#ocultas.has(indice)) this.#ocultas.delete(indice);
    else this.#ocultas.add(indice);
    this.partitura?.toggleVisible?.(indice);
    this.#emitir('ocultas', this.#ocultas);
  }

  cambiarVolumen(indice, valor) {
    this.#volumenes.set(indice, valor);
    this.partitura?.setVolume?.(indice, valor);
    this.#emitir('volumenes', this.#volumenes);
  }

  // mode: cadena con el nombre del modo de vista (antes ViewMode.rawValue)
  setMode(mode) {
    this.partitura?.setMode?.(mode);
  }
}

export { Compas };
