// ControladorMetronomo.swift → ControladorMetronomo.js
// init() throws → iniciar() async (debe llamarse desde un gesto del usuario).
// Combine sink → listener de 'cambio' de EstadoMetronomo.
// La lista de pulsos de la partitura llega por 'mapaPulsosPartitura' (la envía ScoreView al cargar).
import { EstadoMetronomo } from './Estado.js';
import { MotorAudio } from './Audio.js';
import { factorPulso } from './Compas.js';
import './Sincronia.js';

export class ControladorMetronomo {
  constructor() {
    this.estado = new EstadoMetronomo();
    this.motor = new MotorAudio();
    this.#suscribir();
  }

  async iniciar() {
    await this.motor.iniciar();
  }

  #suscribir() {
    const aplicar = ({ detail: { propiedad, valor } }) => {
      switch (propiedad) {
        case 'bpm': this.motor.bpm = valor; break;
        case 'compas':
          // Compás fijo de respaldo (cuando la partitura no tiene lista de pulsos)
          this.motor.compas = valor.pulsos;
          this.motor.acentos = valor.acentos;
          this.motor.mapaCuenta = Array.from({ length: valor.pulsos }, (_, enBarra) => ({
            tipo: valor.acentos[enBarra] ?? 'debil',
            factor: factorPulso(valor),
            enBarra,
          }));
          break;
        case 'acentuar': this.motor.acentuar = valor; break;
        case 'acentosMedios': this.motor.acentosMedios = valor; break;
        case 'enMarcha': this.motor.sonando = valor; break;
        case 'pulsoInicial': this.motor.indiceInicial = valor; break;
        case 'esperaInicial': this.motor.esperaInicial = valor; break;
        case 'cuentaAtrasActiva': this.motor.cuentaAtrasActiva = valor; break;
      }
    };
    this.estado.addEventListener('cambio', aplicar);

    // Lista global de pulsos de la partitura: el metrónomo la lee entera al cargar
    window.addEventListener('mapaPulsosPartitura', (e) => {
      this.motor.mapaPulsos = e.detail;
    });

    // Combine entrega el valor actual al suscribirse; aquí se replica con el estado inicial.
    const e = this.estado;
    aplicar({ detail: { propiedad: 'bpm', valor: e.bpm } });
    aplicar({ detail: { propiedad: 'compas', valor: e.compas } });
    aplicar({ detail: { propiedad: 'acentuar', valor: e.acentuar } });
    aplicar({ detail: { propiedad: 'acentosMedios', valor: e.acentosMedios } });
    aplicar({ detail: { propiedad: 'enMarcha', valor: e.enMarcha } });
    aplicar({ detail: { propiedad: 'pulsoInicial', valor: e.pulsoInicial } });
    aplicar({ detail: { propiedad: 'esperaInicial', valor: e.esperaInicial } });
    aplicar({ detail: { propiedad: 'cuentaAtrasActiva', valor: e.cuentaAtrasActiva } });
  }

  // Punto único de entrada para la interfaz: clic en el BPM o barra espaciadora
  reanclar(indice = 0) {
    this.motor.reanclar(indice);
  }

  sincronizar() {
    this.motor.sincronizar();
  }

  // true: los clics los marca la partitura; false: el metrónomo va con su propio reloj
  setExterno(valor) {
    this.motor.externo = valor;
  }

  clicExterno(indice, tipo) {
    this.motor.clicExterno(indice, tipo);
  }

  alternarMarcha() {
    this.estado.alternarMarcha();
  }

  pulsoAudible() {
    return this.motor.pulsoAudible();
  }

  faseAudible() {
    return this.motor.faseAudible(this.estado.bpm);
  }
}
