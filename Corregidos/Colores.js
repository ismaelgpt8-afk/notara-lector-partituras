// Colores.swift → Colores.js
// Los colores se expresan como CSS. light-dark() cambia según color-scheme de la página.
// Valores aproximados de los colores del sistema de macOS (TODO MIGRACIÓN: ajustar a ojo).

export function hexColor(hex) {
  return '#' + (hex >>> 0).toString(16).padStart(6, '0');
}

// Equivalente a adaptable(claro:oscuro:) de SwiftUI
export function adaptable(claro, oscuro) {
  return `light-dark(${hexColor(claro)}, ${hexColor(oscuro)})`;
}

const sistema = Object.freeze({
  systemTeal: 'light-dark(#30B0C7, #40C8E0)',
  windowBackground: 'light-dark(#ECECEC, #1E1E1E)',
  controlBackground: 'light-dark(#FFFFFF, #2C2C2E)',
  separator: 'light-dark(rgba(0,0,0,0.12), rgba(255,255,255,0.15))',
  label: 'light-dark(#000000, #FFFFFF)',
  secondaryLabel: 'light-dark(rgba(60,60,67,0.6), rgba(235,235,245,0.6))',
  tertiaryLabel: 'light-dark(rgba(60,60,67,0.3), rgba(235,235,245,0.3))',
  quaternaryLabel: 'light-dark(rgba(60,60,67,0.18), rgba(235,235,245,0.16))',
  textBackground: 'light-dark(#FFFFFF, #1E1E1E)',
});

export const Tema = Object.freeze({
  acento: sistema.systemTeal,

  fondo: sistema.windowBackground,
  panel: sistema.controlBackground,
  bordePanel: sistema.separator,
  controlSecundario: sistema.controlBackground,
  bordeControl: sistema.separator,

  textoPrincipal: sistema.label,
  textoSecundario: sistema.label,
  textoDescriptivo: sistema.secondaryLabel,
  etiqueta: sistema.secondaryLabel,
  iconoSecundario: sistema.secondaryLabel,

  mintTexto: sistema.label,
  botonIcono: sistema.label,

  lcdFondo: sistema.textBackground,
  lcdMarca: sistema.tertiaryLabel,
  lcdSectorApagado: sistema.quaternaryLabel,
  lcdEtiqueta: sistema.secondaryLabel,
  apagadoDigital: sistema.quaternaryLabel,

  mint: sistema.systemTeal,
  botonFondo: sistema.systemTeal,
  encendidoDigital: sistema.systemTeal,
  lcdActivoMedio: `color-mix(in srgb, ${sistema.systemTeal} 70%, transparent)`,
  lcdActivoDebil: `color-mix(in srgb, ${sistema.systemTeal} 45%, transparent)`,
  neonClasico: sistema.systemTeal,
});
