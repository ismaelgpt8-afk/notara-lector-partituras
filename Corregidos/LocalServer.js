// LocalServer.swift → LocalServer.js
// NWListener (servidor TCP en loopback) no existe en el navegador: la página ya se sirve por HTTP.
// Se conservan las partes puras: resolución segura de rutas y tipos MIME.
// TODO MIGRACIÓN: start()/handle() no tienen equivalente en la web; alphatab se sirve desde la carpeta del proyecto.

const MIME = Object.freeze({
  html: 'text/html',
  js: 'text/javascript',
  mjs: 'text/javascript',
  css: 'text/css',
  json: 'application/json',
  woff: 'font/woff',
  woff2: 'font/woff2',
  otf: 'font/otf',
  ttf: 'font/ttf',
  svg: 'image/svg+xml',
  sf2: 'application/octet-stream',
  sf3: 'application/octet-stream',
});

export function mimeDe(extension) {
  return MIME[extension.toLowerCase()] ?? 'application/octet-stream';
}

// Devuelve la ruta relativa limpia dentro de la raíz, o null si intenta salir de ella.
// Equivale a la comprobación file.path.hasPrefix(root.path) del Swift.
export function resolverRuta(raiz, ruta) {
  const limpia = ruta.split('?')[0];
  let decodificada;
  try {
    decodificada = decodeURIComponent(limpia);
  } catch {
    return null;
  }
  const relativa = decodificada.replace(/^\/+/, '');
  const url = new URL(relativa, raiz.endsWith('/') ? raiz : raiz + '/');
  if (!url.href.startsWith(raiz)) return null;
  return url.href;
}

export const LocalServer = Object.freeze({
  start() {
    // TODO MIGRACIÓN: sin servidor local en el navegador. Devuelve 0 como el Swift cuando no hay listener.
    return 0;
  },
});
