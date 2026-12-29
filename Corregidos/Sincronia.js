// Sincronia.swift → Sincronia.js
// extension MotorAudio → se añade el método al prototipo.
import { MotorAudio, retardoClicMuestras } from './Audio.js';

// Fase del péndulo en tiempos de clic: entero en cada clic, medio entero a mitad de tiempo.
// Devuelve null si el metrónomo está parado.
MotorAudio.prototype.faseAudible = function (bpm) {
  const estado = this.reloj;
  if (!estado.sonando || estado.ultimo.muestra <= -1000000000) return null;

  const latenciaMuestras = Math.round(this.latenciaSalida * this.frecuencia);
  const audible = estado.muestraRenderizada - latenciaMuestras - retardoClicMuestras;
  const periodo = this.frecuencia * 60 / bpm;
  const fraccion = (audible - estado.ultimo.muestra) / periodo;

  return estado.ultimo.numero + fraccion;
};
