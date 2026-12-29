// Mi biblioteca: recientes, favoritas del catálogo y partituras subidas por el usuario, guardadas en el navegador.
import { Biblioteca } from './Biblioteca.js';

function lista(filas) {
  const d = document.createElement('div');
  d.className = 'library-list';
  d.append(...filas);
  return d;
}

function vacio(texto, accion = null) {
  const d = document.createElement('div');
  d.className = 'library-empty';
  const p = document.createElement('p');
  p.textContent = texto;
  d.append(p);
  if (accion) d.append(accion);
  return d;
}

function boton(texto, alPulsar, clase = 'boton pequeno', titulo = '') {
  const b = document.createElement('button');
  b.className = clase;
  b.textContent = texto;
  b.type = 'button';
  if (titulo) b.title = titulo;
  b.addEventListener('click', alPulsar);
  return b;
}

function seccion(titulo, cantidad, contenido) {
  const section = document.createElement('section');
  section.className = 'library-section';
  const header = document.createElement('div');
  header.className = 'section-heading';
  const h = document.createElement('h2');
  h.textContent = titulo;
  const count = document.createElement('span');
  count.className = 'section-count';
  count.textContent = String(cantidad).padStart(2, '0');
  header.append(h, count);
  section.append(header, contenido);
  return section;
}

function fila(titulo, subtitulo, acciones = [], indice = null) {
  const f = document.createElement('article');
  f.className = 'library-row';
  if (indice !== null) {
    const n = document.createElement('span');
    n.className = 'row-index';
    n.textContent = String(indice).padStart(2, '0');
    f.append(n);
  }
  const texto = document.createElement('div');
  texto.className = 'library-row-copy';
  const t = document.createElement('div');
  t.className = 'library-row-title';
  t.textContent = titulo;
  const meta = document.createElement('div');
  meta.className = 'library-row-meta';
  meta.textContent = subtitulo || 'Partitura';
  texto.append(t, meta);
  const controls = document.createElement('div');
  controls.className = 'library-row-actions';
  controls.append(...acciones);
  f.append(texto, controls);
  return f;
}

function fechaConsulta(valor) {
  if (!valor) return 'Visto recientemente';
  const fecha = new Date(valor);
  const hoy = new Date();
  const dias = Math.floor((new Date(hoy.getFullYear(), hoy.getMonth(), hoy.getDate()) - new Date(fecha.getFullYear(), fecha.getMonth(), fecha.getDate())) / 86400000);
  if (dias === 0) return 'Visto hoy';
  if (dias === 1) return 'Visto ayer';
  return `Visto el ${fecha.toLocaleDateString('es', { day: 'numeric', month: 'short' })}`;
}

export class VistaBiblioteca {
  #contenedor;
  #onAbrir;
  #biblioteca = null;

  constructor(contenedor, onAbrir) {
    this.#contenedor = contenedor;
    this.#onAbrir = onAbrir;
    contenedor.classList.add('vista-biblioteca');
    contenedor.style.cssText = 'overflow:auto;padding:clamp(18px,3vw,34px);display:flex;flex-direction:column;gap:20px;';
  }

  async mostrar() {
    this.#biblioteca ??= await Biblioteca.abrir();
    await this.#pintar();
  }

  async importarArchivo(archivo) {
    this.#biblioteca ??= await Biblioteca.abrir();
    const existentes = await this.#biblioteca.importadas();
    const repetida = existentes.some((r) => r.nombre === archivo.name && r.bytes?.size === archivo.size);
    if (!repetida) await this.#biblioteca.importar(archivo);
    if (!this.#contenedor.hidden && this.#contenedor.isConnected) await this.#pintar();
  }

  async #intentar(fn) {
    try {
      await fn();
    } catch (error) {
      console.error(error);
      alert(error.message ?? 'Se ha producido un error');
    }
  }

  async #pintar() {
    const [recientes, favoritas, importadas] = await Promise.all([
      this.#biblioteca.recientes(5),
      this.#biblioteca.favoritas(),
      this.#biblioteca.importadas(),
    ]);

    const favoritasContenido = favoritas.length
      ? lista(favoritas.map((o) => this.#filaFavorita(o)))
      : vacio('Guarda aquí las obras que quieras tener a mano.', boton('Explorar repertorio', () => window.dispatchEvent(new CustomEvent('abrirRepertorio')), 'boton primario'));
    const recientesContenido = recientes.length
      ? lista(recientes.map((o, i) => this.#filaRecienteOFavorita(o, i + 1)))
      : vacio('Las últimas cinco obras que abras aparecerán aquí.');
    const importadasContenido = importadas.length
      ? lista(importadas.map((r) => this.#filaImportada(r)))
      : vacio('Los archivos que abras desde el botón superior se guardan aquí.');

    const encabezado = document.createElement('header');
    encabezado.className = 'view-heading';
    const titulo = document.createElement('div');
    const eyebrow = document.createElement('div');
    eyebrow.className = 'eyebrow';
    eyebrow.textContent = 'MI BIBLIOTECA';
    const h = document.createElement('h1');
    h.textContent = 'Tu música';
    titulo.append(eyebrow, h);
    encabezado.append(titulo);

    const grid = document.createElement('div');
    grid.className = 'library-grid';
    grid.append(seccion('Recientes', recientes.length, recientesContenido), seccion('Favoritas', favoritas.length, favoritasContenido));
    this.#contenedor.replaceChildren(
      encabezado,
      seccion('Mis partituras', importadas.length, importadasContenido),
      grid,
    );
  }

  #filaRecienteOFavorita(obra, indice) {
    const meta = [obra.compositor, fechaConsulta(obra.ultimaConsulta)].filter(Boolean).join(' · ');
    return fila(obra.titulo ?? obra.id, meta, [
      boton('Abrir', () => this.#intentar(() => this.#abrirObra(obra)), 'boton row-open'),
    ], indice);
  }

  #filaFavorita(obra) {
    return fila(obra.titulo ?? obra.id, obra.compositor || 'Del repertorio', [
      boton('Abrir', () => this.#intentar(() => this.#abrirObra(obra)), 'boton row-open'),
      boton('★', () => this.#intentar(async () => {
        await this.#biblioteca.alternarFavorita(obra);
        await this.#pintar();
      }), 'favorite-toggle active', 'Quitar de favoritas'),
    ]);
  }

  #filaImportada(registro) {
    return fila(registro.nombre, `Guardada el ${new Date(registro.fecha).toLocaleDateString('es')}`, [
      boton('Abrir', () => this.#intentar(async () => {
        const archivo = await this.#biblioteca.archivoImportado(registro.id);
        if (archivo) await this.#onAbrir(archivo);
      }), 'boton row-open'),
      boton('Eliminar', () => this.#intentar(async () => {
        await this.#biblioteca.borrarImportada(registro.id);
        await this.#pintar();
      }), 'boton row-secondary'),
    ]);
  }

  async #abrirObra(obra) {
    this.#biblioteca.registrarConsulta(obra).catch((e) => console.error('No se pudo registrar la consulta', e));
    const r = await fetch(obra.archivo);
    if (!r.ok) throw new Error(`No se pudo cargar la obra (HTTP ${r.status})`);
    const nombre = `${(obra.titulo ?? obra.id).replaceAll('/', '-')}.mxl`;
    await this.#onAbrir(new File([await r.blob()], nombre));
  }
}