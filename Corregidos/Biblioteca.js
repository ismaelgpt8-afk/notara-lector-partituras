// Biblioteca personal en IndexedDB: recientes, favoritas, colecciones y archivos importados.
const NOMBRE_BD = 'lector-partituras-biblioteca';
const VERSION_BD = 1;

function peticion(req) {
  return new Promise((resolve, reject) => {
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

export class Biblioteca {
  #bd;

  constructor(bd) {
    this.#bd = bd;
  }

  static async abrir() {
    const req = indexedDB.open(NOMBRE_BD, VERSION_BD);
    req.onupgradeneeded = () => {
      const bd = req.result;
      bd.createObjectStore('actividad', { keyPath: 'id' });
      bd.createObjectStore('favoritas', { keyPath: 'id' });
      bd.createObjectStore('colecciones', { keyPath: 'id', autoIncrement: true });
      bd.createObjectStore('importadas', { keyPath: 'id', autoIncrement: true });
    };
    const bd = await peticion(req);
    if (navigator.storage?.persist) await navigator.storage.persist();
    return new Biblioteca(bd);
  }

  #guardar(almacen, valor) {
    return peticion(this.#bd.transaction(almacen, 'readwrite').objectStore(almacen).put(valor));
  }

  #leer(almacen, clave) {
    return peticion(this.#bd.transaction(almacen).objectStore(almacen).get(clave));
  }

  #leerTodos(almacen) {
    return peticion(this.#bd.transaction(almacen).objectStore(almacen).getAll());
  }

  #borrar(almacen, clave) {
    return peticion(this.#bd.transaction(almacen, 'readwrite').objectStore(almacen).delete(clave));
  }

  // ---- Recientes: se registran solas al abrir una obra del catálogo ----

  registrarConsulta(obra) {
    return this.#guardar('actividad', {
      id: obra.id,
      titulo: obra.titulo,
      compositor: obra.compositor,
      archivo: obra.archivo,
      ultimaConsulta: Date.now(),
    });
  }

  async recientes(limite = 20) {
    const todas = await this.#leerTodos('actividad');
    return todas.sort((a, b) => b.ultimaConsulta - a.ultimaConsulta).slice(0, limite);
  }

  // ---- Favoritas: solo cuando el usuario las marca ----

  async esFavorita(id) {
    return (await this.#leer('favoritas', id)) !== undefined;
  }

  async alternarFavorita(obra) {
    if (await this.esFavorita(obra.id)) {
      await this.#borrar('favoritas', obra.id);
      return false;
    }
    await this.#guardar('favoritas', {
      id: obra.id,
      titulo: obra.titulo,
      compositor: obra.compositor,
      archivo: obra.archivo,
    });
    return true;
  }

  favoritas() {
    return this.#leerTodos('favoritas');
  }

  // ---- Colecciones: listas creadas por el usuario ----

  colecciones() {
    return this.#leerTodos('colecciones');
  }

  crearColeccion(nombre) {
    return this.#guardar('colecciones', { nombre, obras: [] });
  }

  async anadirAColeccion(coleccionId, obra) {
    const coleccion = await this.#leer('colecciones', coleccionId);
    if (!coleccion || coleccion.obras.some((o) => o.id === obra.id)) return;
    coleccion.obras.push({ id: obra.id, titulo: obra.titulo, compositor: obra.compositor, archivo: obra.archivo });
    await this.#guardar('colecciones', coleccion);
  }

  async quitarDeColeccion(coleccionId, idObra) {
    const coleccion = await this.#leer('colecciones', coleccionId);
    if (!coleccion) return;
    coleccion.obras = coleccion.obras.filter((o) => o.id !== idObra);
    await this.#guardar('colecciones', coleccion);
  }

  borrarColeccion(coleccionId) {
    return this.#borrar('colecciones', coleccionId);
  }

  // ---- Mis partituras: archivos importados, guardados completos ----

  async importar(archivo) {
    try {
      return await this.#guardar('importadas', {
        nombre: archivo.name,
        tipo: archivo.type,
        bytes: archivo,
        fecha: Date.now(),
      });
    } catch (error) {
      if (error.name === 'QuotaExceededError') {
        throw new Error('No hay espacio suficiente en el navegador para guardar este archivo');
      }
      throw error;
    }
  }

  importadas() {
    return this.#leerTodos('importadas');
  }

  async archivoImportado(id) {
    const registro = await this.#leer('importadas', id);
    return registro ? new File([registro.bytes], registro.nombre, { type: registro.tipo }) : null;
  }

  borrarImportada(id) {
    return this.#borrar('importadas', id);
  }
}
