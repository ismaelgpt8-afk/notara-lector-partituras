// FuenteDigital.swift → FuenteDigital.js
// CTFontManagerRegisterFontsForURL → FontFace + document.fonts (solo dentro de la página).
export const FuenteDigital = Object.freeze({
  // Nombre de la familia DSEG7 Classic (se comprueba al cargar, no se da por hecho)
  nombre: 'DSEG7Classic-Regular',

  async registrar(url) {
    try {
      const fuente = new FontFace(this.nombre, `url(${url})`);
      await fuente.load();
      document.fonts.add(fuente);
      return true;
    } catch (error) {
      console.error('No se pudo registrar la fuente', error);
      return false;
    }
  },

  disponible() {
    return document.fonts.check(`12px "${this.nombre}"`);
  },
});
