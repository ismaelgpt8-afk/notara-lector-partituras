// Tunnerview.swift → Tunnerview.js
// Contiene TunerView, AnilloCents y CasioDigit.
// SwiftUI → DOM/SVG. Colores de Tema (light-dark) y medidas del Swift.
import { Tema } from './Colores.js';
import { FuenteDigital } from './FuenteDigital.js';

const NS = 'http://www.w3.org/2000/svg';
const ROJO = 'light-dark(#FF3B30, #FF453A)';
const NARANJA = 'light-dark(#FF9500, #FF9F0A)';
const MARCA_DIAL = 'light-dark(rgba(60,60,67,0.42), rgba(235,235,245,0.30))';
const GUIA_DIAL = 'light-dark(rgba(60,60,67,0.20), rgba(235,235,245,0.12))';

const Paleta = Object.freeze({
  panel: Tema.panel,
  bordePanel: Tema.bordePanel,
  textoPrincipal: Tema.textoPrincipal,
  textoDescriptivo: Tema.textoDescriptivo,
  etiqueta: Tema.etiqueta,
  mint: Tema.mint,
  marca: Tema.lcdMarca,
  apagado: Tema.lcdSectorApagado,
  encendido: Tema.encendidoDigital,
  etiquetaLCD: Tema.lcdEtiqueta,
  controlSecundario: Tema.controlSecundario,
  bordeControl: Tema.bordeControl,
  textoSecundario: Tema.textoSecundario,
  iconoSecundario: Tema.iconoSecundario,
});

function crear(tag, estilo = '', texto = null) {
  const e = document.createElement(tag);
  if (estilo) e.style.cssText = estilo;
  if (texto !== null) e.textContent = texto;
  return e;
}

function svgEl(tag, atributos = {}) {
  const e = document.createElementNS(NS, tag);
  for (const [k, v] of Object.entries(atributos)) e.setAttribute(k, v);
  return e;
}

function crearBaseDial() {
  const svg = svgEl('svg', { viewBox: '0 0 338 338' });
  svg.style.width = '100%';
  svg.style.height = '100%';
  svg.style.display = 'block';
  const centro = 169;
  const fondo = svgEl('circle', { cx: centro, cy: centro, r: 162 });
  fondo.style.fill = 'var(--tema-panel)';
  svg.append(fondo);
  for (const radio of [131, 112]) {
    const guia = svgEl('circle', { cx: centro, cy: centro, r: radio, fill: 'none', 'stroke-width': 0.7 });
    guia.style.stroke = GUIA_DIAL;
    svg.append(guia);
  }
  for (let i = 0; i < 64; i++) {
    const longitud = i % 16 === 0 ? 13 : (i % 4 === 0 ? 9 : 5);
    const marca = svgEl('rect', { x: centro - 0.75, y: centro - 162, width: 1.5, height: longitud, transform: `rotate(${i * 5.625} ${centro} ${centro})` });
    marca.style.fill = MARCA_DIAL;
    svg.append(marca);
  }
  return svg;
}

// Indicador de afinación sobre la misma escala y geometría del metrónomo.
export class AnilloCents {
  static MAX_CENTS = 50;
  constructor({ cents, colorActivo, activo }) { this.cents = cents; this.colorActivo = colorActivo; this.activo = activo; }
  crear() {
    const svg = crearBaseDial();
    const centro = 169;
    const limitado = Math.max(-50, Math.min(50, this.cents));
    const angulo = limitado / 50 * Math.PI * 0.75 + Math.PI / 2;
    if (this.activo) {
      const indicador = svgEl('rect', { x: centro - 2, y: centro - 151, width: 4, height: 20, rx: 2, transform: `rotate(${angulo * 180 / Math.PI} ${centro} ${centro})` });
      indicador.style.fill = this.colorActivo;
      indicador.style.filter = `drop-shadow(0 0 6px ${this.colorActivo})`;
      svg.append(indicador);
    }
    return svg;
  }
}

// Display tipo matriz de puntos 5 × 7 (para letras y números)
const MAPA_CARACTERES = {
  A: ['01110','10001','10001','11111','10001','10001','10001'],
  B: ['11110','10001','10001','11110','10001','10001','11110'],
  C: ['01111','10000','10000','10000','10000','10000','01111'],
  D: ['11110','10001','10001','10001','10001','10001','11110'],
  E: ['11111','10000','10000','11110','10000','10000','11111'],
  F: ['11111','10000','10000','11110','10000','10000','10000'],
  G: ['01111','10000','10000','10011','10001','10001','01111'],
  0: ['01110','10001','10011','10101','11001','10001','01110'],
  1: ['00100','01100','00100','00100','00100','00100','01110'],
  2: ['01110','10001','00001','00010','00100','01000','11111'],
  3: ['11110','00001','00001','01110','00001','00001','11110'],
  4: ['10001','10001','10001','11111','00001','00001','00001'],
  5: ['11111','10000','10000','11110','00001','00001','11110'],
  6: ['01110','10000','10000','11110','10001','10001','01110'],
  7: ['11111','00001','00010','00100','01000','01000','01000'],
  8: ['01110','10001','10001','01110','10001','10001','01110'],
  9: ['01110','10001','10001','01111','00001','00001','01110'],
  '-': ['00000','00000','00000','01110','00000','00000','00000'],
};

export class CasioDigit {
  constructor(texto, color) {
    this.texto = texto;
    this.color = color;
  }

  crear() {
    const contenedor = crear('div', 'display:grid;grid-template-columns:repeat(5,1fr);grid-template-rows:repeat(7,1fr);width:100%;height:100%;gap:0;');
    const filas = MAPA_CARACTERES[this.texto.toUpperCase()] ?? MAPA_CARACTERES['-'];
    for (const fila of filas) {
      for (const celda of fila) {
        const punto = crear('div', `display:flex;align-items:center;justify-content:center;`);
        const cuadrado = crear('div', `width:72%;height:72%;border-radius:22%;background:${this.color};opacity:${celda === '1' ? 1 : 0.1};`);
        punto.append(cuadrado);
        contenedor.append(punto);
      }
    }
    return contenedor;
  }
}

export class TunerView {
  // alternar: callback del botón Play/Stop; onReferenceA(hz): callback del menú A4
  constructor({ note, dialSize, octave, frequency, cents, referenceA, isRunning, alternar, onReferenceA }) {
    this.note = note;
    this.dialSize = Number(dialSize) || 256;
    this.octave = octave;
    this.frequency = frequency;
    this.cents = cents;
    this.referenceA = referenceA;
    this.isRunning = isRunning;
    this.alternar = alternar;
    this.onReferenceA = onReferenceA;
  }

  get hasSignal() {
    return this.frequency !== null && this.frequency !== undefined;
  }

  get colorEstado() {
    if (!this.isRunning) return NARANJA;
    if (!this.hasSignal) return Paleta.mint;
    const c = Math.abs(this.cents);
    if (c <= 5) return Paleta.mint;
    if (c <= 15) return NARANJA;
    return ROJO;
  }

  get statusText() {
    if (!this.isRunning) return 'DESACTIVADO';
    if (!this.hasSignal) return 'ESCUCHANDO';
    if (Math.abs(this.cents) <= 5) return 'AFINACIÓN CORRECTA';
    return this.cents < 0 ? 'SUBE LA NOTA' : 'BAJA LA NOTA';
  }

  montar(contenedor) {
    const raiz = crear('div', 'position:relative;width:100%;height:100%;min-height:0;padding:16px 12px;box-sizing:border-box;display:flex;flex-direction:column;');
    raiz.append(this.#header());

    const pantalla = crear('div', 'flex:1;min-height:0;display:flex;flex-direction:column;justify-content:center;align-items:center;background:var(--tema-panel);border-radius:14px;margin:10px 0;gap:12px;');
    pantalla.append(this.#dial(), this.#centsLectura());
    raiz.append(pantalla);

    contenedor.append(raiz);
    return raiz;
  }

  #header() {
    const fila = crear('button', `width:100%;border:0;background:transparent;padding:0;display:flex;align-items:center;gap:8px;text-align:left;cursor:pointer;`);
    fila.type = 'button';
    fila.setAttribute('aria-pressed', String(this.isRunning));
    fila.title = this.isRunning ? 'Desactivar afinador' : 'Activar afinador';
    fila.addEventListener('click', () => this.alternar?.());
    const punto = crear('div', `width:8px;height:8px;border-radius:50%;background:${this.colorEstado};flex:none;`);
    const titulo = crear('span', `font:600 10px ui-monospace,monospace;letter-spacing:2.2px;color:${Paleta.etiqueta};`, 'AFINADOR');
    const estado = crear('span', `margin-left:auto;font:600 9px ui-monospace,monospace;letter-spacing:1.2px;color:${this.colorEstado};`, this.statusText);
    fila.append(punto, titulo, estado);
    return fila;
  }

  #dial() {
    const contenedor = crear('div', `position:relative;width:min(100%, ${this.dialSize}px);aspect-ratio:1;flex:none;container-type:inline-size;`);
    const anillo = new AnilloCents({ cents: this.cents, colorActivo: this.colorEstado, activo: this.hasSignal }).crear();
    anillo.style.cssText = 'position:absolute;inset:0;width:100%;height:100%;';
    contenedor.append(anillo);

    const digitos = crear('div', 'position:absolute;inset:0;display:flex;align-items:center;justify-content:center;font-size:22cqw;line-height:1;');
    if (this.hasSignal) {
      const nota = crear('span', `font-family:"DSEG14Classic-Regular",monospace;font-size:1em;line-height:1;color:${Paleta.encendido};letter-spacing:0;text-shadow:0 0 8px color-mix(in srgb, ${Paleta.encendido} 10%, transparent);`, this.note.replaceAll('#', '')); 
      digitos.append(nota);
      if (this.note.includes('#')) {
        const sostenido = crear('span', 'position:relative;display:inline-block;flex:none;width:0.34em;height:0.62em;margin-left:0.08em;');
        sostenido.innerHTML = '<i></i><b></b><em></em><strong></strong>';
        sostenido.style.cssText += `;--seg:${Paleta.encendido};filter:drop-shadow(0 0 4px color-mix(in srgb, ${Paleta.encendido} 10%, transparent));`;
        sostenido.querySelector('i').style.cssText = 'position:absolute;left:36%;top:0;width:18%;height:100%;background:var(--seg);';
        sostenido.querySelector('b').style.cssText = 'position:absolute;left:64%;top:0;width:18%;height:100%;background:var(--seg);';
        sostenido.querySelector('em').style.cssText = 'position:absolute;left:16%;top:35%;width:82%;height:14%;background:var(--seg);';
        sostenido.querySelector('strong').style.cssText = 'position:absolute;left:8%;top:65%;width:82%;height:14%;background:var(--seg);';
        digitos.append(sostenido);
      }
    } else {
      digitos.append(crear('span', `font-family:"DSEG14Classic-Regular",monospace;font-size:1em;color:${Paleta.apagado};`, 'E'));
    }
    contenedor.append(digitos);
    return contenedor;
  }

  #centsLectura() {
    const valor = this.hasSignal
      ? (this.cents >= 0 ? '+' : '−') + String(Math.abs(Math.round(this.cents))).padStart(2, '0')
      : '---';
    return crear('div', `font-family:"${FuenteDigital.nombre}",monospace;font-size:clamp(22px, 3.2vh, 32px);width:3.2em;line-height:1;text-align:center;color:${this.hasSignal ? this.colorEstado : Paleta.apagado};`, valor);
  }
}
