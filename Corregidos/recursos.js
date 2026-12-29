// recursos.swift → recursos.js
// Bundle.main / Bundle.module no existen en la web. Las rutas se resuelven
// relativas a este módulo. TODO MIGRACIÓN: confirmar la carpeta real de alphatab.
export const Recursos = Object.freeze({
  base: new URL('./', import.meta.url),
  url(ruta) {
    return new URL(ruta, this.base).href;
  },
});
