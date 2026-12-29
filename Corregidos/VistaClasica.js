// VistaClasica.swift → VistaClasica.js
// Shape/Path → SVG. Sistema de coordenadas de 300 × 500 del Swift; la vista muestra y = 60…500.
// TimelineView(.animation) → requestAnimationFrame.
import { Tema } from './Colores.js';
import { FuenteDigital } from './FuenteDigital.js';
import { TipoTiempo } from './Audio.js';

const NS = 'http://www.w3.org/2000/svg';
const ANGULO_MAX = 25 * Math.PI / 180;   // ±25°
const PIVOTE = { x: 150, y: 400 };        // (0.5, 0.8) de 300 × 500
const ESCALA_RELATIVA = 0.88;

function el(tag, atributos = {}) {
  const e = document.createElementNS(NS, tag);
  for (const [k, v] of Object.entries(atributos)) e.setAttribute(k, v);
  return e;
}

function yPesa(bpm) {
  const fraccion = (bpm - 40) / 180;
  return 380 - fraccion * 260;
}

// 1 cuando el péndulo está vertical, 0 en los extremos
function intensidad(f) {
  if (f === null || f === undefined) return 0;
  return Math.pow(Math.abs(Math.cos(Math.PI * f)), 8);
}

export class VistaClasica {
  #raiz = null;
  #svg = null;
  #pendulo = null;
  #varilla = null;
  #pesa = null;
  #contorno = null;
  #texto = null;
  #frame = null;

  // fase() → número | null; pulsoActual() → { indice, tipo } | null
  constructor({ bpm, fase, pulsoActual }) {
    this.bpm = bpm;
    this.fase = fase;
    this.pulsoActual = pulsoActual;
  }

  montar(contenedor) {
    this.#raiz = document.createElement('div');
    this.#raiz.style.cssText = 'position:relative;width:100%;height:100%;';

    this.#svg = el('svg', { viewBox: '0 60 300 440' });
    this.#svg.style.cssText = 'position:absolute;left:50%;top:50%;transform:translate(-50%,-50%);overflow:visible;';

    // Contorno del triángulo: cima redondeada, base ancha y pie plano
    this.#contorno = el('path', {
      d: 'M128 120 Q150 88 172 120 L226 486 Q232 492 232 500 L68 500 Q68 492 74 486 Z',
      fill: 'none',
      'stroke-width': 2.5,
    });
    this.#contorno.style.stroke = Tema.neonClasico;

    // Péndulo: varilla (2.5 × 340, origen en el eje) y pesa, giran juntas alrededor del pivote
    this.#pendulo = el('g', { transform: `rotate(0 ${PIVOTE.x} ${PIVOTE.y})` });
    this.#varilla = el('rect', { x: 148.75, y: 60, width: 2.5, height: 340 });
    this.#pesa = el('rect', { x: 141, y: yPesa(this.bpm) - 6, width: 18, height: 12, rx: 2, fill: 'none', 'stroke-width': 1 });
    this.#pendulo.append(this.#varilla, this.#pesa);

    // BPM en la base
    this.#texto = el('text', { x: 150, y: 446, 'text-anchor': 'middle', 'dominant-baseline': 'middle', 'font-size': 60 });
    this.#texto.style.fontFamily = `"${FuenteDigital.nombre}", monospace`;
    this.#texto.style.fill = Tema.neonClasico;

    this.#svg.append(this.#contorno, this.#pendulo, this.#texto);
    this.#raiz.append(this.#svg);
    contenedor.append(this.#raiz);

    this.#bucle();
  }

  destruir() {
    cancelAnimationFrame(this.#frame);
    this.#raiz?.remove();
    this.#raiz = null;
  }

  #bucle = () => {
    this.#actualizar();
    this.#frame = requestAnimationFrame(this.#bucle);
  };

  #actualizar() {
    const f = this.fase();
    const angulo = f === null ? 0 : ANGULO_MAX * Math.sin(Math.PI * f);
    const luz = intensidad(f);
    const tipo = this.pulsoActual()?.tipo ?? null;

    this.#pendulo.setAttribute('transform', `rotate(${angulo * 180 / Math.PI} ${PIVOTE.x} ${PIVOTE.y})`);

    const color = this.#colorPendulo(luz, tipo);
    const opacidad = 0.3 + 0.7 * luz;
    this.#varilla.style.fill = color;
    this.#varilla.style.opacity = opacidad;
    this.#pesa.style.stroke = color;
    this.#pesa.style.opacity = opacidad;
    this.#pesa.setAttribute('y', yPesa(this.bpm) - 6);

    this.#texto.textContent = String(this.bpm).padStart(3, ' ');

    // Escala: el dibujo ocupa 440 px de alto (y 60…500) y se ajusta al contenedor
    const s = Math.min(this.#raiz.clientWidth / 300, this.#raiz.clientHeight / 440) * ESCALA_RELATIVA;
    this.#svg.style.width = `${300 * s}px`;
    this.#svg.style.height = `${440 * s}px`;
  }

  #colorPendulo(luz, tipo) {
    if (luz <= 0.5 || tipo === null) return Tema.neonClasico;
    switch (tipo) {
      case TipoTiempo.fuerte: return Tema.encendidoDigital;
      case TipoTiempo.medio: return Tema.lcdActivoMedio;
      default: return Tema.neonClasico;
    }
  }
}
