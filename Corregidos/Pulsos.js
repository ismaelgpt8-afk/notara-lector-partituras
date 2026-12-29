// Lógica pura de clasificación de pulsos (sin DOM ni audio): testeable en Node.
import { tipoTiempo } from './Audio.js';

// Devuelve { indice, tipo } si el tiempo cae en un pulso del compás; null si no es un pulso.
// tolerancia: fracción de pulso permitida (absorbe redondeos; subdivisiones como 0,5 se descartan).
export function clasificarPulso({ inicioCompas, playbackStart, unidad, numerador, acentosMedios = true, tolerancia = 0.2 }) {
  if (typeof playbackStart !== 'number' || !Number.isFinite(playbackStart)) return null;
  if (!(unidad > 0)) return null;
  const pos = (playbackStart - inicioCompas) / unidad;
  if (!Number.isFinite(pos) || Math.abs(pos - Math.round(pos)) > tolerancia) return null;
  const indice = Math.round(pos);
  if (indice < 0 || indice >= numerador) return null;
  return { indice, tipo: tipoTiempo(indice, numerador, acentosMedios) };
}
