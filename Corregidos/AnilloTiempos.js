// AnilloTiempos.swift → AnilloTiempos.js
// SwiftUI (Circle/trim/ForEach) → SVG con viewBox 338x338 (las medidas del Swift).
import { Tema } from './Colores.js';

const NS = 'http://www.w3.org/2000/svg';

function el(tag, atributos = {}) {
  const e = document.createElementNS(NS, tag);
  for (const [clave, valor] of Object.entries(atributos)) e.setAttribute(clave, valor);
  return e;
}

export function crearBaseDial() {
  const svg = el('svg', { viewBox: '0 0 338 338' });
  svg.style.width = '100%';
  svg.style.height = '100%';
  svg.style.display = 'block';
  const centro = 169;
  const fondo = el('circle', { cx: centro, cy: centro, r: 162 });
  fondo.style.fill = 'var(--tema-panel)';
  svg.append(fondo);
  for (const radio of [131, 112]) {
    const guia = el('circle', { cx: centro, cy: centro, r: radio, fill: 'none', 'stroke-width': 0.5, opacity: 0.5 });
    guia.style.stroke = Tema.lcdMarca;
    svg.append(guia);
  }
  for (let i = 0; i < 64; i++) {
    const longitud = i % 16 === 0 ? 13 : (i % 4 === 0 ? 9 : 5);
    const marca = el('rect', { x: centro - 0.75, y: centro - 162, width: 1.5, height: longitud, transform: `rotate(${i * 5.625} ${centro} ${centro})` });
    marca.style.fill = Tema.lcdMarca;
    svg.append(marca);
  }
  return svg;
}

export class AnilloTiempos {
  constructor(pulsos, activo) {
    this.pulsos = pulsos;     // número de sectores (pulsos del compás)
    this.activo = activo;     // { indice, tipo } o null
  }

  colorPara(indice) {
    if (!this.activo || this.activo.indice !== indice) return Tema.lcdSectorApagado;
    switch (this.activo.tipo) {
      case 'fuerte': return Tema.encendidoDigital;
      case 'medio': return Tema.lcdActivoMedio;
      default: return Tema.lcdActivoDebil;
    }
  }

  crear() {
    const svg = crearBaseDial();
    const centro = 169;

    // Sectores: un arco por pulso. Circle.trim → stroke-dasharray; rotationEffect(-90°) → rotate(-90).
    const radioSector = 141;
    const circunferencia = 2 * Math.PI * radioSector;
    const separacion = 5 / 360;

    for (let i = 0; i < this.pulsos; i++) {
      const desde = i / this.pulsos + separacion;
      const hasta = (i + 1) / this.pulsos - separacion;
      const color = this.colorPara(i);
      const esActivo = this.activo?.indice === i;

      const sector = el('circle', {
        cx: centro,
        cy: centro,
        r: radioSector,
        fill: 'none',
        'stroke-width': 4,
        'stroke-linecap': 'round',
        'stroke-dasharray': `${(hasta - desde) * circunferencia} ${circunferencia}`,
        'stroke-dashoffset': -desde * circunferencia,
        transform: `rotate(-90 ${centro} ${centro})`,
      });
      sector.style.stroke = color;
      if (esActivo) sector.style.filter = `drop-shadow(0 0 8px ${color})`;
      svg.append(sector);
    }

    return svg;
  }
}
