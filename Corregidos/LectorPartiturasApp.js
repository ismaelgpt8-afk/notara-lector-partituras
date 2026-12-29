// LectorPartiturasApp.swift → LectorPartiturasApp.js
// @main App / WindowGroup → punto de entrada de la página.
// NSApplication.setActivationPolicy / activate no tienen equivalente en la web.
import { FuenteDigital } from './FuenteDigital.js';
import { ContentView } from './ContentView.js?v=notara-ui-20261229-report';

// contenedor: elemento raíz de la app. urlFuente: ruta de la fuente DSEG7 (opcional).
export async function iniciarApp(contenedor, { urlFuente } = {}) {
  if (urlFuente) await FuenteDigital.registrar(urlFuente);
  return new ContentView(contenedor);
}
