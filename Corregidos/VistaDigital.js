// VistaDigital.swift → VistaDigital.js
// TimelineView(.animation) → bucle requestAnimationFrame. Las medidas son las del Swift (lado / 338, etc.).
import { AnilloTiempos } from './AnilloTiempos.js?v=notara-ui-20261228c';
import { Tema } from './Colores.js';
import { FuenteDigital } from './FuenteDigital.js';

export class VistaDigital {
  #raiz = null;
  #anillo = null;
  #encendido = null;
  #etiquetaBpm = null;
  #claveAnillo = null;
  #frame = null;

  // bpm y pulsos se pueden cambiar en cualquier momento; pulsoActual() devuelve { indice, tipo } o null
  constructor({ bpm, pulsos, pulsoActual }) {
    this.bpm = bpm;
    this.pulsos = pulsos;
    this.pulsoActual = pulsoActual;
  }

  montar(contenedor) {
    this.#raiz = document.createElement('div');
    this.#raiz.style.cssText = 'position:relative;width:100%;height:100%;';

    this.#anillo = document.createElement('div');
    this.#anillo.style.cssText = 'position:absolute;inset:0;';

    const lectura = document.createElement('div');
    lectura.style.cssText = 'position:absolute;inset:0;display:flex;flex-direction:column;align-items:center;justify-content:center;';

    // ZStack: "888" apagado debajo y el número encendido encima, en la misma celda
    const numeros = document.createElement('div');
    numeros.style.cssText = `display:grid;font-family:"${FuenteDigital.nombre}",monospace;white-space:pre;`;

    const apagado = document.createElement('span');
    apagado.textContent = '888';
    apagado.style.cssText = `grid-area:1/1;color:${Tema.apagadoDigital};`;

    this.#encendido = document.createElement('span');
    this.#encendido.style.cssText = `grid-area:1/1;color:${Tema.encendidoDigital};text-shadow:0 0 8px color-mix(in srgb, ${Tema.encendidoDigital} 10%, transparent);`;

    numeros.append(apagado, this.#encendido);

    this.#etiquetaBpm = document.createElement('div');
    this.#etiquetaBpm.textContent = 'BPM';
    this.#etiquetaBpm.style.cssText = `font-weight:700;letter-spacing:1.5px;color:${Tema.lcdEtiqueta};`;

    lectura.append(numeros, this.#etiquetaBpm);
    this.#raiz.append(this.#anillo, lectura);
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
    const lado = Math.min(this.#raiz.clientWidth, this.#raiz.clientHeight);
    const activo = this.pulsoActual();

    // El anillo se redibuja solo si cambia el pulso activo o el número de pulsos
    const clave = JSON.stringify([this.pulsos, activo]);
    if (clave !== this.#claveAnillo) {
      this.#anillo.replaceChildren(new AnilloTiempos(this.pulsos, activo).crear());
      this.#claveAnillo = clave;
    }

    const escala = lado / 338;
    this.#encendido.textContent = String(this.bpm).padStart(3, ' ');
    this.#encendido.parentElement.style.fontSize = `${0.22 * lado}px`;
    this.#etiquetaBpm.style.fontSize = `${11 * lado / 300}px`;
    this.#etiquetaBpm.parentElement.style.gap = `${10 * escala}px`;
  }
}
