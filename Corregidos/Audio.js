// Audio.swift → Audio.js
// AVAudioEngine + AVAudioSourceNode → AudioContext + AudioWorkletNode.
// El hilo de audio (lock de OSAllocatedUnfairLock) se sustituye por mensajes (port):
// la config llega al procesador y el reloj vuelve al hilo principal.
// La lista de pulsos (mapaPulsos) la envía ScoreView al cargar la partitura: cada compás aporta sus
// pulsos con su acento y su duración (negra con puntillo = 1,5 negras en compuestos).
import { Compas } from './Compas.js';

export const retardoClicMuestras = 1323; // 30 ms a 44100 Hz
export const FRECUENCIA = 44100;

export const TipoTiempo = Object.freeze({ fuerte: 'fuerte', medio: 'medio', debil: 'debil' });

const SIN_REGISTRO = -1000000000;

// Se mantiene porque otros módulos lo importan; el motor ya no lo usa para los acentos.
export function tipoTiempo(indice, compas, acentosMedios) {
  if (indice === 0) return TipoTiempo.fuerte;
  const esMedio = (compas === 4 && indice === 2) || (compas === 6 && indice === 3);
  return (esMedio && acentosMedios) ? TipoTiempo.medio : TipoTiempo.debil;
}
export function crearRegistro(muestra = SIN_REGISTRO, indice = 0, tipo = TipoTiempo.debil, numero = 0) {
  return { muestra, indice, tipo, numero };
}

// Código que corre en el hilo de audio. Se escribe como función y se serializa con toString().
function definirProcesadorClic() {
  const RETARDO = 1323;
  const DURACION = 1323;
  const SIN_REGISTRO = -1000000000;

  const SONIDO = {
    fuerte: { frecuencia: 1500, amplitud: 0.6 },
    medio: { frecuencia: 1200, amplitud: 0.45 },
    debil: { frecuencia: 1000, amplitud: 0.3 },
  };
  const registro = (muestra = SIN_REGISTRO, indice = 0, tipo = 'debil', numero = 0) =>
    ({ muestra, indice, tipo, numero });

  class MotorClic extends AudioWorkletProcessor {
    constructor() {
      super();
      this.cfg = { bpm: 80, compas: 4, acentos: ['fuerte', 'debil', 'medio', 'debil'], acentuar: true,
        sonando: false, indiceInicial: 0, esperaInicial: 0, externo: false, mapaPulsos: [],
        mapaCuenta: [], cuentaAtrasActiva: false };
      this.muestraAbsoluta = 0;
      this.proximoClic = 0;
      this.inicioClic = SIN_REGISTRO;
      this.indice = 0;
      this.contadorClics = 0;
      this.duracionActual = 0;
      this.periodoBpm = 0;
      this.estabaSonando = false;
      this.sonido = SONIDO.debil;
      this.anterior = registro();
      this.ultimo = registro();
      this.reanclar = false;
      this.reanclarIndice = 0;
      this.pendiente = null;
      this.port.onmessage = (e) => {
        if (e.data.tipo === 'config') Object.assign(this.cfg, e.data.cfg);
        if (e.data.tipo === 'reanclar') { this.reanclar = true; this.reanclarIndice = e.data.indice ?? 0; }
        if (e.data.tipo === 'clic') this.pendiente = e.data;
        if (e.data.tipo === 'sincronizar') this.estabaSonando = false;
      };
    }

    publicarReloj(sonando) {
      this.port.postMessage({
        tipo: 'reloj',
        estado: {
          muestraRenderizada: this.muestraAbsoluta,
          sonando,
          anterior: this.anterior,
          ultimo: this.ultimo,
        },
      });
    }

    // Pulso k de la partitura: { tipo, factor }. Si no hay mapa, usa el compás fijo de la configuración.
    // null cuando la partitura ya no tiene más pulsos.
    pulsoEn(k) {
      const cfg = this.cfg;
      const lista = cfg.cuentaAtrasActiva ? cfg.mapaCuenta : cfg.mapaPulsos;
      if (lista && lista.length) {
        const p = lista[k];
        if (!p) return null;
        return { tipo: cfg.acentuar ? p.tipo : 'debil', factor: p.factor };
      }
      const n = Math.max(cfg.compas, 1);
      const tipo = cfg.acentuar ? ((cfg.acentos && cfg.acentos[k % n]) || 'debil') : 'debil';
      return { tipo, factor: 1 };
    }

    process(entradas, salidas) {
      const datos = salidas[0][0];
      if (!datos) return true;
      const frames = datos.length;
      const cfg = this.cfg;

      if (!cfg.sonando) {
        datos.fill(0);
        this.muestraAbsoluta += frames;
        this.proximoClic = this.muestraAbsoluta;
        this.indice = 0;
        this.estabaSonando = false;
        this.contadorClics = 0;
        this.anterior = registro();
        this.ultimo = registro();
        this.publicarReloj(false);
        return true;
      }

      const periodoBase = 44100 * 60 / cfg.bpm;   // duración de una negra a este BPM

      // Cambio de BPM con un pulso en curso: se reajusta el siguiente clic a la misma fase
      if (this.periodoBpm > 0 && periodoBase !== this.periodoBpm && this.inicioClic > SIN_REGISTRO && this.duracionActual > 0) {
        const fase = (this.muestraAbsoluta - this.inicioClic) / this.duracionActual;
        const nueva = periodoBase * (this.duracionActual / this.periodoBpm);
        this.proximoClic = this.muestraAbsoluta + (1 - fase) * nueva;
        this.duracionActual = nueva;
      }
      this.periodoBpm = periodoBase;

      if (!this.estabaSonando) {
        this.estabaSonando = true;
        this.indice = cfg.indiceInicial;
        const p0 = this.pulsoEn(this.indice);
        this.proximoClic = this.muestraAbsoluta + cfg.esperaInicial * periodoBase * (p0 ? p0.factor : 1);
      }

      // Modo externo: los clics los decide la partitura (mensaje 'clic')
      if (this.pendiente) {
        const p = this.pendiente;
        this.pendiente = null;
        const tipo = cfg.acentuar ? p.tipo : 'debil';
        this.inicioClic = this.muestraAbsoluta;
        this.sonido = SONIDO[tipo] ?? SONIDO.debil;
        this.anterior = this.ultimo;
        this.ultimo = registro(this.muestraAbsoluta, p.indice, tipo, this.contadorClics);
        this.contadorClics += 1;
      }

      for (let i = 0; i < frames; i++) {
        if (!cfg.externo && this.muestraAbsoluta >= this.proximoClic) {
          this.inicioClic = this.muestraAbsoluta;

          // Reanclaje a un pulso concreto (clic en la partitura), solo si no acaba de sonar
          if (this.reanclar) {
            const objetivo = this.reanclarIndice;
            if (!(this.ultimo && this.ultimo.indice === objetivo && this.ultimo.muestra >= this.muestraAbsoluta - this.duracionActual)) {
              this.indice = objetivo;
            }
            this.reanclar = false;
          }

          const p = this.pulsoEn(this.indice);
          if (!p) {
            // Fin de la partitura: no hay más pulsos
            this.proximoClic = Infinity;
            this.sonido = null;
          } else {
            this.sonido = SONIDO[p.tipo] ?? SONIDO.debil;
            this.duracionActual = periodoBase * p.factor;
            this.proximoClic += this.duracionActual;
            this.anterior = this.ultimo;
            this.ultimo = registro(this.muestraAbsoluta, this.indice, p.tipo, this.contadorClics);
            this.indice += 1;
            this.contadorClics += 1;
          }
        }

        const posicion = this.muestraAbsoluta - this.inicioClic - RETARDO;
        let valor = 0;
        if (this.sonido && posicion >= 0 && posicion < DURACION) {
          const t = posicion / 44100;
          const envolvente = 1 - posicion / DURACION;
          valor = Math.sin(2 * Math.PI * this.sonido.frecuencia * t) * envolvente * this.sonido.amplitud;
        }
        datos[i] = valor;
        this.muestraAbsoluta += 1;
      }

      this.publicarReloj(true);
      return true;
    }
  }

  registerProcessor('motor-clic', MotorClic);
}


const CLAVES_CONFIG = ['bpm', 'compas', 'acentos', 'acentuar', 'acentosMedios', 'sonando',
  'indiceInicial', 'esperaInicial', 'externo', 'mapaPulsos', 'mapaCuenta', 'cuentaAtrasActiva'];

export class MotorAudio {
  constructor() {
    this.frecuencia = FRECUENCIA;
    this.contexto = null;
    this.nodo = null;
    this.latenciaSalida = 0;
    this.config = {
      bpm: 80,
      compas: Compas.cuatroCuartos.pulsos,
      acentos: Compas.cuatroCuartos.acentos,
      acentuar: true,
      acentosMedios: true,
      sonando: false,
      indiceInicial: 0,
      esperaInicial: 0,
      externo: false,
      mapaPulsos: [],
      mapaCuenta: [],
      cuentaAtrasActiva: false,
    };
    this.reloj = {
      muestraRenderizada: 0,
      sonando: false,
      anterior: crearRegistro(),
      ultimo: crearRegistro(),
    };
  }

  // Un clic disparado desde la partitura, en el momento en que suena ese tiempo (indice = pulso)
  clicExterno(indice, tipo) {
    this.nodo?.port.postMessage({ tipo: 'clic', indice, tipo });
  }

  // Reajusta el metrónomo al pulso indicado en pulsoInicial/esperaInicial, aunque ya esté sonando
  sincronizar() {
    this.nodo?.port.postMessage({ tipo: 'sincronizar' });
  }

  // El siguiente clic será el pulso indicado del compás (inicio de compás en la partitura)
  reanclar(indice = 0) {
    this.nodo?.port.postMessage({ tipo: 'reanclar', indice });
  }

  enviarConfig() {
    this.nodo?.port.postMessage({ tipo: 'config', cfg: { ...this.config } });
  }

  // Pulso que suena ahora mismo, descontando la latencia de salida. null si está parado.
  // Devuelve el índice del pulso dentro de su compás (para el anillo) y el tipo.
  pulsoAudible() {
    const estado = this.reloj;
    if (!estado.sonando) return null;

    const latenciaMuestras = Math.round(this.latenciaSalida * this.frecuencia);
    const audible = estado.muestraRenderizada - latenciaMuestras - retardoClicMuestras;

    let registro;
    if (estado.ultimo.muestra <= audible) registro = estado.ultimo;
    else if (estado.anterior.muestra <= audible) registro = estado.anterior;
    else return null;

    const lista = this.config.cuentaAtrasActiva ? this.config.mapaCuenta : (this.config.mapaPulsos || []);
    const enBarra = lista[registro.indice]?.enBarra ?? registro.indice;
    return { indice: enBarra, tipo: registro.tipo };
  }

  // Debe llamarse desde un gesto del usuario (clic): el navegador exige interacción para audio.
  async iniciar() {
    this.contexto = new AudioContext({ sampleRate: this.frecuencia });
    const codigo = `(${definirProcesadorClic.toString()})();`;
    const url = URL.createObjectURL(new Blob([codigo], { type: 'application/javascript' }));
    try {
      await this.contexto.audioWorklet.addModule(url);
    } finally {
      URL.revokeObjectURL(url);
    }

    this.nodo = new AudioWorkletNode(this.contexto, 'motor-clic', {
      numberOfInputs: 0,
      numberOfOutputs: 1,
      outputChannelCount: [1],
    });
    this.nodo.port.onmessage = (e) => {
      if (e.data.tipo === 'reloj') this.reloj = e.data.estado;
    };
    this.nodo.connect(this.contexto.destination);

    // TODO MIGRACIÓN: presentationLatency (AVAudioEngine) → outputLatency/baseLatency (Web Audio), valores distintos.
    this.latenciaSalida = this.contexto.outputLatency ?? this.contexto.baseLatency ?? 0;

    this.enviarConfig();
    await this.contexto.resume();
  }

  detener() {
    this.nodo?.disconnect();
    this.nodo = null;
    this.contexto?.close();
    this.contexto = null;
  }
}

// Accesores bpm, compas, acentos, mapaPulsos, ... que modifican la config y la envían al procesador.
for (const clave of CLAVES_CONFIG) {
  Object.defineProperty(MotorAudio.prototype, clave, {
    get() { return this.config[clave]; },
    set(valor) {
      this.config[clave] = valor;
      this.enviarConfig();
    },
  });
}
