// ContentView.swift → ContentView.js
// SwiftUI (HStack, toolbar, sheets) → DOM. Se mantienen los mismos flujos:
// catálogo, Mi biblioteca (IndexedDB), PDF / partitura, barra de herramientas, metrónomo, afinador y pistas.
// PDFKit → visor nativo del navegador en un <iframe> (sin zoom propio).
import { Tema } from './Colores.js';
import { Compas, compasDeFirma, todosLosCompases } from './Compas.js';
import { EstadoMetronomo } from './Estado.js';
import { ControladorMetronomo } from './ControladorMetronomo.js';
import { VistaDigital } from './VistaDigital.js?v=notara-ui-20261228s';
import { VistaClasica } from './VistaClasica.js';
import { TunerModel } from './Tunnermodel.js';
import { TunerView } from './Tunnerview.js?v=notara-ui-20261228s';
import { ScoreController } from './ScoreController.js';
import { ScoreView } from './ScoreView.js?v=notara-ui-20261228s';
import { Catalogo } from './Catalogo.js?v=notara-ui-20261228s';
import { VistaBiblioteca } from './VistaBiblioteca.js?v=notara-ui-20261228s';
import { cambiarIdioma, idiomaActual, iniciarIdioma, opcionesIdioma } from './Idioma.js?v=notara-ui-20261228s';

const FORMATOS = ['pdf', 'gp', 'gpx', 'gp3', 'gp4', 'gp5', 'musicxml', 'xml', 'mxl'];
const ETIQUETA_ACENTOS = { ninguno: '—', fuerte: 'F', fuerteYMedio: 'F+M' };

// Crea un elemento: h('div', { class, style, onclick, value, disabled, title }, ...hijos)
function h(tag, props = {}, ...hijos) {
  const el = ['svg', 'rect', 'path'].includes(tag)
    ? document.createElementNS('http://www.w3.org/2000/svg', tag)
    : document.createElement(tag);
  for (const [k, v] of Object.entries(props)) {
    if (v === undefined || v === null || v === false) continue;
    if (k === 'class') el.className = v;
    else if (k === 'style') el.style.cssText = v;
    else if (k.startsWith('on')) el.addEventListener(k.slice(2), v);
    else if (['value', 'disabled', 'checked', 'selected'].includes(k)) el[k] = v;
    else el.setAttribute(k, v === true ? '' : String(v));
  }
  for (const hijo of hijos.flat()) {
    if (hijo === null || hijo === undefined || hijo === false) continue;
    el.append(hijo instanceof Node ? hijo : document.createTextNode(String(hijo)));
  }
  return el;
}

function extension(nombre) {
  const partes = nombre.split('.');
  return partes.length > 1 ? partes.pop().toLowerCase() : '';
}

function nombreSinExtension(nombre) {
  const i = nombre.lastIndexOf('.');
  return i > 0 ? nombre.slice(0, i) : nombre;
}

export class ContentView {
  #raiz;
  #metronomo = new ControladorMetronomo();
  #score = new ScoreController();
  #tuner = new TunerModel();
  #scoreView = null;
  #audioListo = false;

  #documento = null;        // 'pdf' | 'partitura' | null
  #urlPdf = null;
  #nombreDocumento = '';
  #bytesPartitura = null;
  #compasSeleccionado = null;
  #partituraSonando = false;
  #modoVista = 'Clásica';
  #mostrarPartitura = true;
  #mostrarTab = false;
  #vistaClasica = false;
  #modoClaro = false;
  #panelVisible = true;
  #modoInferior = 'afinador';
  #desplegadas = new Set();
  #vistaMetro = null;
  #pendienteAfinador = false;

  // Elementos
  #barra; #titulo; #btnReportar; #btnBiblioteca; #btnCatalogo; #barraLateral; #btnColapsar; #barraApp; #btnVistaPartitura; #btnVistaTab; #btnAlejar; #btnAcercar; #btnPlay;
  #btnTema; #btnIdioma; #menuIdiomas; #btnPanel; #entradaArchivo;
  #lienzo; #vacio; #listaBiblioteca; #iframe; #escenario;
  #lateral; #lcd; #bpmInput; #btnTap; #btnAcentos; #btnMarcha; #selectCompas;
  #btnCuenta; #btnBucle; #btnVista;
  #botonVistaAfinador; #botonVistaPistas; #contenidoInferior; #vistaAfinador; #vistaPistas;
  #catalogo = null; #vistaCatalogo; #enCatalogo = false; #vistaBiblioteca;

  constructor(raiz) {
    this.#raiz = raiz;
    iniciarIdioma(raiz);
    this.#metronomo.estado.addEventListener('cambio', (e) => this.#alCambiarMetronomo(e.detail?.propiedad));
    this.#score.metronomo = this.#metronomo.estado;

    this.#aplicarTemaCSS();
    this.#construir();
    this.#enlazar();
    this.#montarMetronomo();
    this.#renderPistas();
    this.#refrescar();
    this.#abrirCatalogo();
  }

  // ---- Estilos: los colores de Tema se exponen como variables CSS ----

  #aplicarTemaCSS() {
    const raizCss = document.documentElement.style;
    for (const [clave, valor] of Object.entries(Tema)) {
      raizCss.setProperty(`--tema-${clave}`, valor);
    }
    this.#aplicarModoColor();
  }

  #aplicarModoColor() {
    document.documentElement.style.colorScheme = this.#modoClaro ? 'light' : 'dark';
  }

  // ---- Construcción de la interfaz ----

  #construir() {
    this.#raiz.className = 'app';

    this.#btnBiblioteca = h('button', { class: 'nav-item', title: 'Mi Biblioteca' }, h('span', { class: 'nav-icon' }, '▤'), h('span', { class: 'nav-label' }, 'Mi Biblioteca'));
    this.#btnCatalogo = h('button', { class: 'nav-item', title: 'Repertorio' }, h('span', { class: 'nav-icon' }, '▦'), h('span', { class: 'nav-label' }, 'Repertorio'));
    this.#btnColapsar = h('button', { class: 'nav-collapse', title: 'Minimizar barra lateral', 'aria-label': 'Minimizar barra lateral' }, '‹');
    this.#btnVistaPartitura = h('button', { class: 'boton boton-vista-icono', title: 'Mostrar partitura', 'aria-label': 'Mostrar partitura', 'aria-pressed': 'true' }, '♩');
    this.#btnVistaTab = h('button', { class: 'boton boton-vista-icono boton-tab', title: 'Mostrar tablatura', 'aria-label': 'Mostrar tablatura', 'aria-pressed': 'false' }, 'TAB');
    this.#btnAlejar = h('button', { class: 'boton', title: 'Alejar (-)' }, '−');
    this.#btnAcercar = h('button', { class: 'boton', title: 'Acercar (=)' }, '+');
    this.#btnPlay = h('button', { class: 'boton boton-vista-icono', title: 'Reproducir (Espacio)', 'aria-label': 'Reproducir (Espacio)' }, '▶');
    this.#btnTema = h('button', { class: 'theme-toggle', title: 'Cambiar apariencia' }, h('span', { class: 'nav-icon' }, '◐'), h('span', { class: 'nav-label' }, 'Modo claro')); 
    this.#btnIdioma = h('button', { class: 'theme-toggle language-toggle', title: 'Cambiar idioma', 'aria-haspopup': 'true', 'aria-expanded': 'false' },
      h('span', { class: 'nav-icon', 'aria-hidden': 'true' }, '◎'), h('span', { class: 'nav-label' }, 'Idioma'));
    this.#menuIdiomas = h('div', { class: 'language-menu', hidden: true, role: 'menu' },
      opcionesIdioma().map(({ codigo, nombre }) => h('button', {
        class: 'language-option', role: 'menuitemradio', 'aria-checked': codigo === idiomaActual(), 'data-idioma': codigo,
        onclick: () => {
          cambiarIdioma(codigo);
          this.#menuIdiomas.hidden = true;
          this.#btnIdioma.setAttribute('aria-expanded', 'false');
          this.#actualizarOpcionesIdioma();
        },
      }, nombre)));
    this.#btnPanel = h('button', { class: 'boton boton-vista-icono', title: 'Mostrar u ocultar el panel (⌘B)', 'aria-label': 'Mostrar u ocultar el panel (⌘B)' },
      h('svg', { viewBox: '0 0 20 20', 'aria-hidden': 'true' },
        h('rect', { x: '2.5', y: '3', width: '15', height: '14', rx: '2', fill: 'none', stroke: 'currentColor', 'stroke-width': '1.7' }),
        h('path', { d: 'M7 3.5v13', stroke: 'currentColor', 'stroke-width': '1.7' })));
    this.#entradaArchivo = h('input', { type: 'file', accept: '.' + FORMATOS.join(',.'), style: 'display:none' });
    const btnAbrir = h('button', { class: 'boton boton-vista-icono', title: 'Abrir archivo', 'aria-label': 'Abrir archivo' },
      h('svg', { viewBox: '0 0 20 20', 'aria-hidden': 'true' },
        h('path', { d: 'M2.5 5.5a1.5 1.5 0 0 1 1.5-1.5h4l1.7 2h6.3a1.5 1.5 0 0 1 1.5 1.5v7a1.5 1.5 0 0 1-1.5 1.5H4a1.5 1.5 0 0 1-1.5-1.5z', fill: 'none', stroke: 'currentColor', 'stroke-width': '1.7', 'stroke-linejoin': 'round' })));
    btnAbrir.addEventListener('click', () => this.#entradaArchivo.click());
    this.#titulo = h('div', { class: 'titulo' }, 'Lector de partituras');
    this.#btnReportar = h('button', { class: 'boton boton-reportar', title: 'Reportar partitura', 'aria-label': 'Reportar partitura', hidden: true }, '⚑');
    this.#btnReportar.addEventListener('click', () => {
      const asunto = `Partitura reportada: ${this.#nombreDocumento || 'sin título'}`;
      const cuerpo = `Se ha reportado esta partitura desde Notara.\n\nPartitura: ${this.#nombreDocumento || 'sin título'}\nURL: ${window.location.href}`;
      window.location.href = `mailto:ismaelmateo464@gmail.com?subject=${encodeURIComponent(asunto)}&body=${encodeURIComponent(cuerpo)}`;
    });

    this.#barra = h('header', { class: 'barra' },
      h('div', { class: 'toolbar-brand' }, h('img', { class: 'logo', src: 'icono.png', alt: 'Notara' }), h('span', {}, 'Notara')),
      this.#titulo,
      this.#btnReportar,
      h('div', { class: 'grupo' }, this.#btnAlejar, this.#btnAcercar),
      h('div', { class: 'grupo' }, this.#btnVistaPartitura, this.#btnVistaTab, this.#btnPlay, btnAbrir, this.#btnPanel),
      this.#entradaArchivo,
    );
    this.#barraLateral = h('aside', { class: 'barra-lateral' },
      h('div', { class: 'nav-top' }, h('div', { class: 'nav-logo' }, h('img', { class: 'logo', src: 'icono.png', alt: '' }), h('span', { class: 'nav-label' }, 'Notara')), this.#btnColapsar),
      h('nav', { class: 'nav-principal', 'aria-label': 'Navegación principal' }, this.#btnBiblioteca, this.#btnCatalogo),
      h('div', { class: 'nav-bottom' },
        h('div', { class: 'language-control' }, this.#btnIdioma, this.#menuIdiomas),
        this.#btnTema),
    );
    this.#barraApp = h('div', { class: 'zona-app' });


    // Lienzo: vacío, biblioteca, PDF o partitura
    this.#vacio = h('div', { class: 'vacio' },
      h('div', { class: 'vacio-icono' }, '📄'),
      h('div', { class: 'vacio-texto' }, 'Arrastra un PDF, gp, gpx o xml aquí'),
      h('div', { class: 'vacio-o' }, 'o'),
      (() => { const b = h('button', { class: 'boton primario' }, 'Abrir archivo'); b.addEventListener('click', () => this.#entradaArchivo.click()); return b; })(),
    );
    this.#listaBiblioteca = h('div', { class: 'biblioteca' });
    this.#iframe = h('iframe', { class: 'pdf', title: 'PDF' });
    this.#escenario = h('div', { class: 'escenario' });
    this.#vistaCatalogo = h('div', { class: 'catalogo-vista', hidden: true });
    this.#catalogo = new Catalogo(this.#vistaCatalogo, (archivo) => this.abrirArchivo(archivo));
    this.#vistaBiblioteca = new VistaBiblioteca(this.#listaBiblioteca, (archivo) => this.abrirArchivo(archivo));
    this.#lienzo = h('main', { class: 'lienzo' }, this.#vacio, this.#listaBiblioteca, this.#iframe, this.#escenario, this.#vistaCatalogo);

    // Panel lateral: metrónomo + inferior
    this.#lcd = h('div', { class: 'lcd' });
    this.#bpmInput = h('input', { class: 'campo-bpm', inputmode: 'numeric', maxlength: 3 });
    this.#btnTap = h('button', { class: 'boton pequeno' }, 'TAP');
    this.#btnAcentos = h('button', { class: 'boton pequeno' });
    this.#btnMarcha = h('button', { class: 'boton marcha' }, '▶');
    this.#selectCompas = h('select', { class: 'selector' },
      todosLosCompases.map((c) => h('option', { value: c.rawValue }, c.rawValue)));
    this.#btnCuenta = h('button', { class: 'boton pequeno', title: 'Cuenta atrás: un compás de aviso antes de la partitura' }, '⏱');
    this.#btnBucle = h('button', { class: 'boton pequeno', title: 'Activar o desactivar el bucle (L)' }, '↻');
    this.#btnVista = h('button', { class: 'boton pequeno', title: 'Cambiar a estilo clásico / digital' }, '◭');

    const cabeceraMetro = h('div', { class: 'cabecera' },
      h('span', { class: 'etiqueta' }, 'METRÓNOMO'),
      h('div', { class: 'grupo' }, this.#btnCuenta, this.#btnBucle, this.#btnVista));

    const filaControles = h('div', { class: 'fila' },
      this.#bpmInput, h('span', { class: 'etiqueta' }, 'BPM'),
      h('span', { class: 'espacio' }),
      this.#btnTap, this.#btnAcentos, this.#btnMarcha);

    const filaCompas = h('div', { class: 'fila fila-compas' },
      h('span', { class: 'etiqueta' }, 'Compás'),
      h('span', { class: 'espacio' }),
      this.#selectCompas);

    const panelMetro = h('section', { class: 'panel metro' }, cabeceraMetro, this.#lcd, filaControles, filaCompas);

    this.#botonVistaAfinador = h('button', {
      class: 'boton pequeno inferior-switch',
      title: 'Mostrar afinador',
      'aria-label': 'Mostrar afinador',
    }, 'Afinador');
    this.#botonVistaPistas = h('button', {
      class: 'boton pequeno inferior-switch',
      title: 'Mostrar pistas',
      'aria-label': 'Mostrar pistas',
    }, 'Pistas');
    this.#contenidoInferior = h('div', { class: 'inferior-contenido' });
    this.#vistaAfinador = h('div', { class: 'inferior-capa inferior-capa-afinador' });
    this.#vistaPistas = h('div', { class: 'inferior-capa inferior-capa-pistas', hidden: true });
    this.#contenidoInferior.append(this.#vistaAfinador, this.#vistaPistas);
    const panelInferior = h('section', { class: 'panel inferior' },
      h('div', { class: 'inferior-toolbar' }, this.#botonVistaAfinador, this.#botonVistaPistas),
      this.#contenidoInferior);

    this.#lateral = h('aside', { class: 'lateral' }, panelMetro, panelInferior);

    this.#barraApp.append(this.#barra, h('div', { class: 'cuerpo' }, this.#lienzo, this.#lateral));
    this.#raiz.append(this.#barraLateral, this.#barraApp);
  }

  // ---- Eventos ----

  #enlazar() {
    // Barra
    this.#btnBiblioteca.addEventListener('click', () => this.#volverBiblioteca());
    this.#btnCatalogo.addEventListener('click', () => this.#abrirCatalogo());
    window.addEventListener('abrirRepertorio', () => this.#abrirCatalogo());
    this.#btnColapsar.addEventListener('click', () => {
      const colapsada = this.#raiz.classList.toggle('nav-colapsada');
      this.#btnColapsar.textContent = colapsada ? '›' : '‹';
      this.#btnColapsar.title = colapsada ? 'Expandir barra lateral' : 'Minimizar barra lateral';
      this.#btnColapsar.setAttribute('aria-label', this.#btnColapsar.title);
    });
    this.#btnIdioma.addEventListener('click', () => {
      this.#menuIdiomas.hidden = !this.#menuIdiomas.hidden;
      this.#btnIdioma.setAttribute('aria-expanded', String(!this.#menuIdiomas.hidden));
    });
    document.addEventListener('pointerdown', (evento) => {
      if (!this.#btnIdioma.parentElement.contains(evento.target)) {
        this.#menuIdiomas.hidden = true;
        this.#btnIdioma.setAttribute('aria-expanded', 'false');
      }
    });
    this.#btnVistaPartitura.addEventListener('click', () => {
      if (this.#mostrarPartitura && !this.#mostrarTab) return;
      this.#mostrarPartitura = !this.#mostrarPartitura;
      this.#aplicarModoVista();
    });
    this.#btnVistaTab.addEventListener('click', () => {
      if (this.#btnVistaTab.disabled) return;
      if (this.#mostrarTab && !this.#mostrarPartitura) return;
      this.#mostrarTab = !this.#mostrarTab;
      this.#aplicarModoVista();
    });
    this.#btnAlejar.addEventListener('click', () => this.#zoom(-0.1));
    this.#btnAcercar.addEventListener('click', () => this.#zoom(0.1));
    this.#btnPlay.addEventListener('click', async () => {
      await this.#activarAudio();
      this.#score.togglePlay();
    });
    this.#btnTema.addEventListener('click', () => this.#alternarTema());
    this.#btnPanel.addEventListener('click', () => {
      this.#panelVisible = !this.#panelVisible;
      this.#refrescar();
    });
    this.#entradaArchivo.addEventListener('change', () => {
      const archivo = this.#entradaArchivo.files[0];
      this.#entradaArchivo.value = '';
      if (archivo) {
        this.#vistaBiblioteca.importarArchivo(archivo)
          .catch((error) => console.error('No se pudo guardar la partitura en Mi Biblioteca', error))
          .finally(() => this.abrirArchivo(archivo));
      }
    });

    // Arrastrar y soltar
    this.#lienzo.addEventListener('dragover', (e) => e.preventDefault());
    this.#lienzo.addEventListener('drop', (e) => {
      e.preventDefault();
      const archivo = [...e.dataTransfer.files].find((f) => FORMATOS.includes(extension(f.name)));
      if (archivo) {
        this.#vistaBiblioteca.importarArchivo(archivo)
          .catch((error) => console.error('No se pudo guardar la partitura en Mi Biblioteca', error))
          .finally(() => this.abrirArchivo(archivo));
      }
    });

    // Metrónomo
    this.#btnMarcha.addEventListener('click', async () => {
      await this.#activarAudio();
      const estado = this.#metronomo.estado;
      if (!estado.enMarcha && this.#partituraSonando && this.#scoreView) {
        // La partitura ya suena: el metrónomo arranca en el pulso que suena ahora (número entero)
        const { pulso, espera } = this.#scoreView.posicionPulsoActual();
        estado.pulsoInicial = pulso;
        estado.esperaInicial = espera;
        estado.enMarcha = true;
        return;
      }
      this.#metronomo.alternarMarcha();
    });
    this.#btnTap.addEventListener('click', () => this.#metronomo.estado.registrarPulsacion());
    this.#btnAcentos.addEventListener('click', () => this.#metronomo.estado.ciclarAcentos());
    this.#bpmInput.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') this.#bpmInput.blur();
    });
    this.#bpmInput.addEventListener('input', () => {
      const soloDigitos = this.#bpmInput.value.replace(/\D/g, '');
      if (soloDigitos !== this.#bpmInput.value) this.#bpmInput.value = soloDigitos;
    });
    this.#bpmInput.addEventListener('change', () => {
      const valor = parseInt(this.#bpmInput.value, 10);
      if (!Number.isNaN(valor)) this.#metronomo.estado.fijarBPM(valor);
      this.#bpmInput.value = String(this.#metronomo.estado.bpm);
    });
    this.#selectCompas.addEventListener('change', () => {
      const compas = compasDeFirma(this.#selectCompas.value);
      if (compas) this.#metronomo.estado.compas = compas;
    });
    this.#btnCuenta.addEventListener('click', () => {
      this.#score.cuentaAtras = !this.#score.cuentaAtras;
    });
    this.#btnBucle.addEventListener('click', () => this.#score.alternarBucle());
    this.#btnVista.addEventListener('click', () => {
      this.#vistaClasica = !this.#vistaClasica;
      this.#montarMetronomo();
      this.#refrescar();
    });

    // Pistas ocupan la misma superficie y se abren encima del afinador.
    this.#botonVistaAfinador.addEventListener('click', () => {
      this.#modoInferior = 'afinador';
      this.#refrescar();
    });
    this.#botonVistaPistas.addEventListener('click', () => {
      this.#modoInferior = 'pistas';
      this.#refrescar();
    });

    // Eventos de partitura y metrónomo (bus de la app, sustituye a NotificationCenter)
    window.addEventListener('tempoPartitura', (e) => this.#metronomo.estado.fijarBPM(e.detail.tempo));
    window.addEventListener('compasPartitura', (e) => {
      const compas = compasDeFirma(e.detail?.compas);
      if (!compas) return;
      if (![...this.#selectCompas.options].some((opcion) => opcion.value === compas.rawValue)) {
        this.#selectCompas.add(new Option(compas.rawValue, compas.rawValue));
      }
      this.#metronomo.estado.compas = compas;
    });
    window.addEventListener('reproduccionPartitura', (e) => {
      const { sonando, pulso = 0, espera = 0 } = e.detail;
      const estado = this.#metronomo.estado;
      this.#partituraSonando = sonando;
      this.#btnPlay.textContent = sonando ? 'Ⅱ' : '▶';
      this.#btnPlay.title = sonando ? 'Pausar (Espacio)' : 'Reproducir (Espacio)';
      this.#btnPlay.setAttribute('aria-label', this.#btnPlay.title);
      if (sonando) {
        estado.pulsoInicial = pulso;
        estado.esperaInicial = espera;
        if (estado.enMarcha) this.#metronomo.sincronizar();   // ya sonaba: se reajusta al pulso actual
        else estado.enMarcha = true;
      } else {
        estado.enMarcha = false;
        estado.pulsoInicial = 0;
        estado.esperaInicial = 0;
      }
    });

    window.addEventListener('compasSeleccionado', (e) => {
      this.#compasSeleccionado = e.detail.numero;
      this.#refrescar();
    });
    window.addEventListener('inicioCompasPartitura', (e) => {
      if (this.#metronomo.estado.enMarcha) this.#metronomo.reanclar(e.detail?.indice ?? 0);
    });

    // Controlador de partitura
    this.#score.addEventListener('cambio', (e) => {
      if (e.detail.propiedad === 'tieneTablatura') {
        if (!this.#score.tieneTablatura) {
          this.#mostrarTab = false;
          if (!this.#mostrarPartitura) this.#mostrarPartitura = true;
          this.#actualizarModoVista();
          this.#score.setMode(this.#modoVista);
        }
        this.#refrescar();
      }
      if (e.detail.propiedad === 'bucleActivo' || e.detail.propiedad === 'bucleMarcado') this.#refrescar();
      if (e.detail.propiedad === 'cuentaAtras') this.#refrescar();
      if (['pistas', 'silenciadas', 'solistas', 'ocultas', 'volumenes'].includes(e.detail.propiedad)) this.#renderPistas();
      if (e.detail.propiedad === 'clicActivo') this.#refrescar();
    });

    // Afinador: al cambiar el tamaño de ventana, conserva exactamente el diámetro del dial del metrónomo.
    this.#tuner.addEventListener('cambio', () => this.#renderAfinadorDiferido());
    window.addEventListener('resize', () => this.#renderAfinadorDiferido());

    // Atajos de teclado (espacio y flechas, como el monitor de eventos de Swift)
    document.addEventListener('keydown', (e) => this.#teclas(e));
    document.addEventListener('keyup', (e) => this.#soltarTecla(e));
  }

  #teclas(e) {
    if (this.#documento !== 'partitura' || this.#enCatalogo) return;
    if (e.metaKey || e.ctrlKey || e.altKey || e.shiftKey) return;
    // Solo el campo de BPM conserva el espacio para escribir
    if (e.target === this.#bpmInput) return;

    if (e.key === ' ') {
      e.preventDefault();
      // Quita el foco de botones o selectores para que el espacio no los active
      if (document.activeElement && document.activeElement !== document.body) document.activeElement.blur();
      (async () => { await this.#activarAudio(); this.#score.togglePlay(); })();
    } else if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') {
      e.preventDefault();
      if (document.activeElement && document.activeElement !== document.body) document.activeElement.blur();
      this.#score.moverCompas(e.key === 'ArrowLeft' ? -1 : 1);
    }
  }

  // Evita que el espacio "pulse" un botón al soltarlo
  #soltarTecla(e) {
    if (this.#documento === 'partitura' && e.key === ' ' && e.target !== this.#bpmInput) e.preventDefault();
  }

  // ---- Audio: solo se activa tras un gesto del usuario ----

  async #activarAudio() {
    if (this.#audioListo) return;
    this.#audioListo = true;
    try {
      await this.#metronomo.iniciar();
    } catch (error) {
      this.#audioListo = false;
      console.error('No se pudo iniciar el audio del metrónomo', error);
    }
  }

  // ---- Documentos ----

  async abrirArchivo(archivo) {
    this.#enCatalogo = false;
    const ext = extension(archivo.name);
    if (!FORMATOS.includes(ext)) return;
    this.#score.detener();

    this.#nombreDocumento = nombreSinExtension(archivo.name);
    if (ext === 'pdf') {
      if (this.#urlPdf) URL.revokeObjectURL(this.#urlPdf);
      this.#urlPdf = URL.createObjectURL(archivo);
      this.#iframe.src = this.#urlPdf;
      this.#documento = 'pdf';
      this.#scoreView?.mostrar(false);
    } else {
      if (this.#urlPdf) URL.revokeObjectURL(this.#urlPdf);
      this.#urlPdf = null;
      this.#iframe.removeAttribute('src');
      this.#documento = 'partitura';
      if (!this.#scoreView) {
        this.#scoreView = new ScoreView(this.#escenario, this.#score, this.#modoClaro);
        this.#score.partitura = this.#scoreView;
      }
      this.#scoreView.mostrar(true);
      this.#score.setMode(this.#modoVista);
      const bytes = new Uint8Array(await archivo.arrayBuffer());
      this.#bytesPartitura = bytes;
      this.#scoreView.cargar(bytes);
    }
    this.#refrescar();
  }

  #abrirCatalogo() {
    this.#score.detener();
    this.#liberarPdf();
    this.#enCatalogo = true;
    this.#refrescar();
    this.#catalogo.cargar();
  }

  #volverBiblioteca() {
    this.#score.detener();
    this.#enCatalogo = false;
    this.#documento = null;
    this.#nombreDocumento = '';
    this.#iframe.removeAttribute('src');
    this.#liberarPdf();
    this.#scoreView?.mostrar(false);
    this.#refrescar();
    this.#vistaBiblioteca.mostrar();
  }

  #liberarPdf() {
    if (this.#urlPdf) URL.revokeObjectURL(this.#urlPdf);
    this.#urlPdf = null;
  }

  #zoom(paso) {
    if (this.#documento === 'partitura') this.#score.zoom(paso);
  }

  // Al cambiar de tema se vuelve a crear la partitura con los colores nuevos
  #recrearPartitura() {
    if (this.#documento !== 'partitura' || !this.#bytesPartitura) return;
    this.#scoreView?.destruir();
    this.#scoreView = new ScoreView(this.#escenario, this.#score, this.#modoClaro);
    this.#score.partitura = this.#scoreView;
    this.#scoreView.mostrar(true);
    this.#score.setMode(this.#modoVista);
    this.#scoreView.cargar(this.#bytesPartitura);
  }

  #actualizarOpcionesIdioma() {
    for (const opcion of this.#menuIdiomas.querySelectorAll('[data-idioma]')) {
      const seleccionado = opcion.getAttribute('data-idioma') === idiomaActual();
      opcion.classList.toggle('activo', seleccionado);
      opcion.setAttribute('aria-checked', String(seleccionado));
    }
  }

  #actualizarModoVista() {
    this.#modoVista = this.#mostrarPartitura && this.#mostrarTab
      ? 'Combinada'
      : this.#mostrarTab ? 'Tablatura' : 'Clásica';
  }

  #aplicarModoVista() {
    this.#actualizarModoVista();
    this.#score.setMode(this.#modoVista);
    this.#refrescar();
  }

  #alternarTema() {
    this.#modoClaro = !this.#modoClaro;
    this.#aplicarModoColor();
    this.#recrearPartitura();
    this.#btnTema.querySelector('.nav-label').textContent = this.#modoClaro ? 'Modo oscuro' : 'Modo claro';
  }

  // ---- Metrónomo ----

  #montarMetronomo() {
    this.#vistaMetro?.destruir();
    this.#lcd.replaceChildren();
    const estado = this.#metronomo.estado;
    const pulsoActual = () => this.#metronomo.pulsoAudible();
    if (this.#vistaClasica) {
      this.#vistaMetro = new VistaClasica({
        bpm: estado.bpm,
        fase: () => this.#metronomo.faseAudible(),
        pulsoActual,
      });
    } else {
      this.#vistaMetro = new VistaDigital({
        bpm: estado.bpm,
        pulsos: estado.compas.pulsos,
        pulsoActual,
      });
    }
    this.#vistaMetro.montar(this.#lcd);
    this.#alCambiarMetronomo();
  }

  #alCambiarMetronomo(propiedad) {
    const estado = this.#metronomo.estado;
    if (this.#vistaMetro) {
      this.#vistaMetro.bpm = estado.bpm;
      if ('pulsos' in this.#vistaMetro) this.#vistaMetro.pulsos = estado.compas.pulsos;
    }
    if (document.activeElement !== this.#bpmInput) this.#bpmInput.value = String(estado.bpm);
    this.#selectCompas.value = estado.compas.rawValue;
    this.#btnAcentos.textContent = ETIQUETA_ACENTOS[estado.modoAcentos];
    this.#btnAcentos.title = EstadoMetronomo.etiquetasAcentos[estado.modoAcentos];
    this.#btnMarcha.textContent = estado.enMarcha ? '■' : '▶';
    if (propiedad === 'bpm') this.#scoreView?.setBpm(estado.bpm);
  }

  // ---- Afinador ----

  #renderAfinadorDiferido() {
    if (this.#pendienteAfinador) return;
    this.#pendienteAfinador = true;
    requestAnimationFrame(() => {
      this.#pendienteAfinador = false;
      this.#renderAfinador();
    });
  }

  #renderAfinador() {
    if (this.#modoInferior !== 'afinador') return;
    this.#vistaAfinador.replaceChildren();
    const t = this.#tuner;
    const vista = new TunerView({
      note: t.note,
      dialSize: Math.min(this.#lcd.clientWidth, this.#lcd.clientHeight),
      octave: t.octave,
      frequency: t.frequency,
      cents: t.cents,
      referenceA: t.referenceA,
      isRunning: t.isRunning,
      alternar: () => this.#tuner.toggle(),
      onReferenceA: (hz) => { this.#tuner.referenceA = hz; },
    });
    vista.montar(this.#vistaAfinador);
  }

  // ---- Pistas ----

  #renderPistas() {
    if (this.#modoInferior !== 'pistas') return;
    const sc = this.#score;
    const contenedor = h('div', { class: 'pistas' });

    if (sc.pistas.length === 0) {
      contenedor.append(h('div', { class: 'pistas-vacio' },
        h('div', { class: 'pistas-vacio-icono', 'aria-hidden': 'true' }, '♫'),
        h('strong', {}, 'Sin pistas disponibles'),
        h('span', { class: 'texto-secundario' }, 'Abre una partitura para ver y controlar sus instrumentos.')));
    }

    sc.pistas.forEach((nombre, indice) => {
      const desplegada = this.#desplegadas.has(indice);
      const fila = h('div', { class: 'pista' },
        h('div', { class: 'pista-cabecera' },
          h('button', { class: 'icono', title: 'Mostrar u ocultar esta pista en la partitura',
            disabled: this.#documento !== 'partitura',
            onclick: () => sc.alternarVisible(indice) }, sc.ocultas.has(indice) ? '🙈' : '👁'),
          h('span', { class: 'pista-nombre' }, nombre),
          h('span', { class: 'espacio' }),
          h('button', { class: 'boton pequeno' + (sc.silenciadas.has(indice) ? ' activo' : ''),
            disabled: this.#documento !== 'partitura',
            onclick: () => sc.alternarSilencio(indice) }, 'M'),
          h('button', { class: 'boton pequeno' + (sc.solistas.has(indice) ? ' activo' : ''),
            disabled: this.#documento !== 'partitura',
            onclick: () => sc.alternarSolo(indice) }, 'S'),
          h('button', { class: 'icono', title: 'Mostrar u ocultar el volumen',
            onclick: () => {
              if (desplegada) this.#desplegadas.delete(indice); else this.#desplegadas.add(indice);
              this.#renderPistas();
            } }, desplegada ? '▴' : '▾'),
        ),
      );

      if (desplegada) {
        const volumen = sc.volumenes.get(indice) ?? 1.0;
        const rango = h('input', { type: 'range', min: 0, max: 1.5, step: 0.01, value: volumen,
          disabled: this.#documento !== 'partitura' });
        rango.addEventListener('input', () => sc.cambiarVolumen(indice, parseFloat(rango.value)));
        fila.append(h('div', { class: 'pista-volumen' },
          h('span', { class: 'texto-secundario' }, 'Volumen'),
          rango,
          h('span', { class: 'texto-secundario' }, `${Math.round(volumen * 100)}%`)));
      }
      contenedor.append(fila);
    });

    this.#vistaPistas.replaceChildren(contenedor);
  }

  // ---- Refresco de la interfaz ----

  #refrescar() {
    const enPartitura = this.#documento === 'partitura';
    const hayDocumento = this.#documento !== null;
    const bucleMarcado = this.#score.bucleMarcado;

    const sufijo = this.#compasSeleccionado !== null ? ` · compás ${this.#compasSeleccionado}` : '';
    this.#titulo.textContent = hayDocumento ? this.#nombreDocumento + sufijo : (this.#enCatalogo ? 'Repertorio' : 'Mi Biblioteca');
    this.#btnBiblioteca.classList.toggle('activo', !this.#enCatalogo && !hayDocumento);
    this.#btnCatalogo.classList.toggle('activo', this.#enCatalogo);
    this.#btnVistaPartitura.hidden = !enPartitura;
    this.#btnReportar.hidden = !enPartitura;
    this.#btnVistaTab.hidden = !enPartitura;
    this.#btnVistaTab.disabled = !enPartitura || !this.#score.tieneTablatura;
    this.#btnVistaPartitura.classList.toggle('activo', this.#mostrarPartitura);
    this.#btnVistaTab.classList.toggle('activo', this.#mostrarTab);
    this.#btnVistaPartitura.setAttribute('aria-pressed', String(this.#mostrarPartitura));
    this.#btnVistaTab.setAttribute('aria-pressed', String(this.#mostrarTab));
    this.#btnAlejar.disabled = !enPartitura;
    this.#btnAcercar.disabled = !enPartitura;
    this.#btnPlay.disabled = !enPartitura;
    this.#btnPanel.classList.toggle('activo', this.#panelVisible);
    this.#btnTema.querySelector('.nav-label').textContent = this.#modoClaro ? 'Modo oscuro' : 'Modo claro';

    this.#vacio.hidden = true;
    this.#listaBiblioteca.hidden = this.#enCatalogo || hayDocumento;
    this.#iframe.hidden = this.#enCatalogo || this.#documento !== 'pdf';
    this.#escenario.hidden = this.#enCatalogo || !enPartitura;
    this.#vistaCatalogo.hidden = !this.#enCatalogo;

    this.#lateral.hidden = !this.#panelVisible;
    this.#btnCuenta.classList.toggle('activo', this.#score.cuentaAtras);
    this.#btnBucle.classList.toggle('activo', this.#score.bucleActivo);
    this.#btnBucle.disabled = !enPartitura || !bucleMarcado;
    this.#btnVista.classList.toggle('activo', this.#vistaClasica);
    this.#btnVista.disabled = false;
    const mostrarPistas = this.#modoInferior === 'pistas';
    this.#vistaPistas.hidden = !mostrarPistas;
    this.#vistaAfinador.hidden = mostrarPistas;
    this.#botonVistaAfinador.classList.toggle('activo', !mostrarPistas);
    this.#botonVistaPistas.classList.toggle('activo', mostrarPistas);
    this.#botonVistaAfinador.setAttribute('aria-pressed', String(!mostrarPistas));
    this.#botonVistaPistas.setAttribute('aria-pressed', String(mostrarPistas));
    this.#renderPistas();
    if (this.#modoInferior === 'afinador') this.#renderAfinadorDiferido();
  }
}
