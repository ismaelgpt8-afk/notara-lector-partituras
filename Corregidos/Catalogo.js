// Catálogo de dominio público: índice alfabético con letras (# para lo que no empieza por letra),
// buscador, 20 resultados por página, favoritas y registro de consultas recientes.
import { Biblioteca } from './Biblioteca.js';

const POR_PAGINA = 20;
const RUTA_INDICE = 'catalogo_indice.json';
const RUTA_FORMATOS = 'catalogo_tablaturas.json';

function formatosDe(obra, tabDisponibles) {
  const crudos = Array.isArray(obra.formatos) ? obra.formatos : [obra.formatos ?? obra.formato ?? ''];
  const normalizados = crudos.map((f) => String(f).trim().toLowerCase());
  const tieneTab = tabDisponibles.has(obra.id) || obra.tablaturaDisponible === true || obra.tieneTablatura === true ||
    normalizados.some((f) => ['tablatura', 'tab', 'ambas', 'ambos', 'las dos', 'partitura y tablatura', 'both'].includes(f));
  return tieneTab ? ['Partitura', 'Tablatura'] : ['Partitura'];
}

const LETRAS = ['#', ...'ABCDEFGHIJKLMNOPQRSTUVWXYZ'];

function textoBusqueda(valor) {
  return String(valor ?? '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase();
}

function coincideBusqueda(texto, consulta) {
  const palabras = textoBusqueda(consulta).trim().split(/\s+/).filter(Boolean);
  if (!palabras.length) return true;
  const campo = textoBusqueda(texto);
  return palabras.every((palabra) => campo.includes(palabra));
}

export class Catalogo {
  #onAbrir;
  #indice = null;
  #cargando = null;
  #biblioteca = null;
  #favoritas = new Set();
  #tabDisponibles = new Set();
  #filtroFormato = 'partitura';
  #barraFormatos;
  #botonesFormato = [];
  #letra = null;
  #filtradas = [];
  #pagina = 0;
  #entrada;
  #botonBuscar;
  #botonFavoritas;
  #soloFavoritas = false;
  #barraLetras;
  #botonesLetra = [];
  #estado;
  #lista;
  #pie;

  constructor(contenedor, onAbrir) {
    this.#onAbrir = onAbrir;
    contenedor.classList.add('vista-repertorio');
    contenedor.style.cssText = 'overflow:auto;padding:clamp(18px,3vw,34px);display:flex;flex-direction:column;gap:16px;';

    this.#entrada = document.createElement('input');
    this.#entrada.type = 'search';
    this.#entrada.placeholder = 'Título, compositor o instrumento';
    this.#entrada.setAttribute('aria-label', 'Buscar en el repertorio');
    this.#entrada.className = 'repertoire-search-input';
    this.#entrada.addEventListener('input', () => this.#filtrar());
    this.#botonBuscar = document.createElement('button');
    this.#botonBuscar.className = 'boton search-toggle';
    this.#botonBuscar.type = 'button';
    this.#botonBuscar.textContent = 'Buscar';
    this.#botonBuscar.addEventListener('click', () => this.#entrada.focus());
    this.#botonFavoritas = document.createElement('button');
    this.#botonFavoritas.className = 'boton favorites-filter';
    this.#botonFavoritas.type = 'button';
    this.#botonFavoritas.textContent = '☆ Favoritas';
    this.#botonFavoritas.setAttribute('aria-pressed', 'false');
    this.#botonFavoritas.addEventListener('click', () => {
      this.#soloFavoritas = !this.#soloFavoritas;
      this.#botonFavoritas.classList.toggle('activo', this.#soloFavoritas);
      this.#botonFavoritas.textContent = this.#soloFavoritas ? '★ Favoritas' : '☆ Favoritas';
      this.#botonFavoritas.setAttribute('aria-pressed', String(this.#soloFavoritas));
      this.#filtrar();
    });

    this.#barraFormatos = document.createElement('div');
    this.#barraFormatos.className = 'repertoire-format-filters';
    this.#botonesFormato = [
      ['partitura', 'Partitura'],
      ['tablatura', 'Tablatura'],
    ].map(([valor, texto]) => {
      const boton = document.createElement('button');
      boton.type = 'button';
      boton.className = `repertoire-format-filter${valor === this.#filtroFormato ? ' activo' : ''}`;
      boton.textContent = texto;
      boton.setAttribute('aria-pressed', String(valor === this.#filtroFormato));
      boton.addEventListener('click', () => {
        this.#filtroFormato = valor;
        this.#botonesFormato.forEach((b) => {
          const activo = b.dataset.formato === valor;
          b.classList.toggle('activo', activo);
          b.setAttribute('aria-pressed', String(activo));
        });
        this.#filtrar();
      });
      boton.dataset.formato = valor;
      this.#barraFormatos.append(boton);
      return boton;
    });

    this.#barraLetras = document.createElement('div');
    this.#barraLetras.className = 'repertoire-index';
    this.#botonesLetra = LETRAS.map((letra) => {
      const b = document.createElement('button');
      b.className = 'repertoire-letter';
      b.textContent = letra;
      b.addEventListener('click', () => this.#elegirLetra(letra));
      return b;
    });
    this.#barraLetras.replaceChildren(...this.#botonesLetra);

    this.#estado = document.createElement('div');
    this.#estado.className = 'texto-secundario';

    this.#lista = document.createElement('div');
    this.#lista.className = 'repertoire-results';

    this.#pie = document.createElement('div');
    this.#pie.className = 'repertoire-pagination';

    const heading = document.createElement('header');
    heading.className = 'view-heading';
    const title = document.createElement('div');
    const eyebrow = document.createElement('div');
    eyebrow.className = 'eyebrow';
    eyebrow.textContent = 'REPERTORIO';
    const h = document.createElement('h1');
    h.textContent = 'Índice';
    title.append(eyebrow, h);
    const actions = document.createElement('div');
    actions.className = 'repertoire-actions';
    actions.append(this.#botonFavoritas, this.#botonBuscar);
    heading.append(title, actions);

    const searchBox = document.createElement('div');
    searchBox.className = 'search-box';
    searchBox.append(this.#entrada);
    const procedencia = document.createElement('button');
    procedencia.type = 'button';
    procedencia.className = 'repertoire-provenance';
    procedencia.textContent = 'Licencias y procedencia del catálogo';
    procedencia.addEventListener('click', () => {
      const dialog = document.createElement('dialog');
      dialog.className = 'repertoire-provenance-dialog';
      dialog.innerHTML = `<form method="dialog"><button class="repertoire-dialog-close" aria-label="Cerrar">×</button>
        <h2>Licencias y procedencia</h2>
        <p>Este repertorio procede del conjunto de datos PDMX. Las obras aparecen marcadas por su fuente como <code>publicdomain</code> o <code>CC0</code>.</p>
        <p>La aplicación no garantiza que cada obra esté libre de derechos en todas las jurisdicciones. Los metadatos pueden contener errores y algunas ediciones o arreglos pueden tener derechos propios.</p>
        <p>Si detectas una obra identificada incorrectamente, contacta con nosotros para revisarla.</p>
        <p><a href="https://creativecommons.org/publicdomain/mark/1.0/" target="_blank" rel="noreferrer">Información sobre Public Domain Mark</a></p>
      </form>`;
      document.body.append(dialog);
      dialog.addEventListener('close', () => dialog.remove(), { once: true });
      dialog.showModal();
    });
    contenedor.replaceChildren(heading, searchBox, this.#barraFormatos, this.#barraLetras, this.#estado, this.#lista, this.#pie, procedencia);
  }

  async cargar() {
    try {
      await this.#asegurarBiblioteca();
    } catch (error) {
      console.error('No se pudo abrir la biblioteca del catálogo', error);
      this.#estado.textContent = 'No se pudo abrir la biblioteca del catálogo';
      return;
    }
    if (this.#indice) return this.#filtrar();
    if (!this.#cargando) {
      this.#estado.textContent = 'Cargando catálogo…';
      this.#cargando = fetch(RUTA_INDICE)
        .then((r) => {
          if (!r.ok) throw new Error(`HTTP ${r.status}`);
          return r.json();
        })
        .then(async (datos) => {
          this.#indice = datos;
          try {
            const formatos = await fetch(RUTA_FORMATOS);
            if (formatos.ok) this.#tabDisponibles = new Set(await formatos.json());
          } catch (error) {
            console.warn('No se pudo cargar la disponibilidad de tablaturas', error);
          }
          this.#filtrar();
        })
        .catch((error) => {
          console.error('No se pudo cargar el catálogo', error);
          this.#estado.textContent = 'No se pudo cargar el catálogo';
          this.#cargando = null;
        });
    }
  }

  async #asegurarBiblioteca() {
    this.#biblioteca ??= await Biblioteca.abrir();
    const favs = await this.#biblioteca.favoritas();
    this.#favoritas = new Set(favs.map((o) => o.id));
    this.#botonFavoritas.classList.toggle('activo', this.#soloFavoritas);
    this.#botonFavoritas.textContent = this.#soloFavoritas ? '★ Favoritas' : '☆ Favoritas';
  }

  #elegirLetra(letra) {
    this.#letra = this.#letra === letra ? null : letra;
    this.#botonesLetra.forEach((b, i) => b.classList.toggle('activo', LETRAS[i] === this.#letra));
    this.#filtrar();
  }

  #filtrar() {
    if (!this.#indice) return;
    const q = this.#entrada.value;
    this.#filtradas = this.#indice.filter((o) => {
      const formatos = formatosDe(o, this.#tabDisponibles);
      const coincideFormato = formatos.includes(this.#filtroFormato === 'partitura' ? 'Partitura' : 'Tablatura');
      return coincideFormato &&
        (!this.#letra || o.letra === this.#letra) &&
        (!this.#soloFavoritas || this.#favoritas.has(o.id)) &&
        (!q || coincideBusqueda(o.titulo, q) || coincideBusqueda(o.compositor, q) || coincideBusqueda(o.instrumento, q));
    });
    this.#pagina = 0;
    this.#pintar();
  }

  #pintar() {
    const total = this.#filtradas.length;
    const paginas = Math.max(1, Math.ceil(total / POR_PAGINA));
    const inicio = this.#pagina * POR_PAGINA;

    this.#estado.textContent = `${total.toLocaleString('es')} obras`;
    this.#lista.replaceChildren(...this.#filtradas.slice(inicio, inicio + POR_PAGINA).map((o) => this.#fila(o)));

    const anterior = document.createElement('button');
    anterior.className = 'boton pequeno';
    anterior.textContent = '‹';
    anterior.disabled = this.#pagina === 0;
    anterior.addEventListener('click', () => { this.#pagina--; this.#pintar(); });

    const siguiente = document.createElement('button');
    siguiente.className = 'boton pequeno';
    siguiente.textContent = '›';
    siguiente.disabled = this.#pagina >= paginas - 1;
    siguiente.addEventListener('click', () => { this.#pagina++; this.#pintar(); });

    const info = document.createElement('span');
    info.className = 'texto-secundario';
    info.textContent = `Página ${this.#pagina + 1} de ${paginas}`;

    this.#pie.replaceChildren(anterior, info, siguiente);
  }

  #fila(obra) {
    const fila = document.createElement('article');
    fila.className = 'repertoire-row';

    const inicial = document.createElement('span');
    inicial.className = 'music-thumb';
    inicial.textContent = '♫';

    const texto = document.createElement('div');
    texto.className = 'repertoire-row-copy';
    const titulo = document.createElement('div');
    titulo.className = 'repertoire-row-title';
    titulo.textContent = obra.titulo ?? obra.id;
    const compositor = document.createElement('div');
    compositor.className = 'repertoire-row-meta';
    compositor.textContent = [obra.compositor, obra.instrumento].filter(Boolean).join(' · ') || 'Obra de dominio público';
    const formatos = document.createElement('div');
    formatos.className = 'repertoire-formats';
    const disponibles = formatosDe(obra, this.#tabDisponibles);
    const etiquetasFormato = disponibles;
    for (const etiqueta of etiquetasFormato) {
      const chip = document.createElement('span');
      chip.className = 'repertoire-format available';
      chip.textContent = etiqueta;
      chip.setAttribute('aria-label', `${etiqueta} disponible`);
      formatos.append(chip);
    }
    texto.append(titulo, compositor, formatos);

    const estrella = document.createElement('button');
    estrella.type = 'button';
    estrella.className = `favorite-toggle${this.#favoritas.has(obra.id) ? ' active' : ''}`;
    estrella.title = this.#favoritas.has(obra.id) ? 'Quitar de Mi Biblioteca' : 'Añadir a Favoritas';
    estrella.setAttribute('aria-label', estrella.title);
    estrella.textContent = this.#favoritas.has(obra.id) ? '★' : '☆';
    estrella.addEventListener('click', () => this.#alternarFavorita(obra, estrella));

    const abrir = document.createElement('button');
    abrir.type = 'button';
    abrir.className = 'repertoire-open';
    abrir.title = 'Abrir partitura';
    abrir.setAttribute('aria-label', `Abrir ${obra.titulo ?? obra.id}`);
    abrir.textContent = '›';
    abrir.addEventListener('click', () => this.#abrir(obra, abrir));

    fila.append(inicial, texto, estrella, abrir);
    return fila;
  }

  async #alternarFavorita(obra, boton) {
    if (!this.#biblioteca) return;
    const marcada = await this.#biblioteca.alternarFavorita(obra);
    if (marcada) this.#favoritas.add(obra.id);
    else this.#favoritas.delete(obra.id);
    boton.textContent = marcada ? '★' : '☆';
    boton.classList.toggle('active', marcada);
    boton.title = marcada ? 'Quitar de Mi Biblioteca' : 'Añadir a Favoritas';
    boton.setAttribute('aria-label', boton.title);
    if (this.#soloFavoritas && !marcada) this.#filtrar();
  }

  async #abrir(obra, boton) {
    boton.disabled = true;
    boton.textContent = '…';
    try {
      this.#biblioteca?.registrarConsulta(obra).catch((e) => console.error('No se pudo registrar la consulta', e));
      const r = await fetch(obra.archivo);
      if (!r.ok) throw new Error(`HTTP ${r.status}`);
      const extension = String(obra.formato ?? obra.archivo ?? 'mxl').split('.').pop().toLowerCase();
      const nombre = `${(obra.titulo ?? obra.id).replaceAll('/', '-')}.${extension}`;
      await this.#onAbrir(new File([await r.blob()], nombre));
    } catch (error) {
      console.error('No se pudo abrir la obra', error);
      this.#estado.textContent = `No se pudo abrir: ${obra.titulo ?? obra.id}`;
    } finally {
      boton.disabled = false;
      boton.textContent = '›';
    }
  }
}
