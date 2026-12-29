// scoreview.swift + HTML/JS del WKWebView → ScoreView.js
// WKWebView + evaluateJavaScript → AlphaTabApi en la misma página.
// webkit.messageHandlers → eventos en window ('tempoPartitura', 'reproduccionPartitura',
// 'compasPartitura', 'mapaPulsosPartitura') y llamadas al ScoreController ('pistas', 'bucle', 'finVuelta').
// Los métodos públicos tienen los mismos nombres que las funciones del HTML original,
// porque ScoreController los llama.

import { clasificarPulso } from './Pulsos.js';
import { tipoTiempo } from './Audio.js';
import { compasDeFirma, factorPulso } from './Compas.js';

const TICKS_POR_REDONDA = 3840;
const TEMPO_POR_DEFECTO = 120;

// Pulsos de un compás según la tabla de Compas.js. Compás no catalogado: un pulso por tiempo.
function infoCompas(numerador, denominador) {
  const clave = `${numerador}/${denominador}`;
  const compas = compasDeFirma(clave);
  if (compas) {
    return { pulsos: compas.pulsos, acentos: compas.acentos, subdivision: compas.subdivision, factor: factorPulso(compas) };
  }
  return {
    pulsos: numerador,
    acentos: Array.from({ length: numerador }, (_, j) => (j === 0 ? 'fuerte' : 'debil')),
    subdivision: 1,
    factor: 4 / denominador,
  };
}

// Orden de reproducción: sigue los signos de repetición y los finales alternativos
function ordenReproduccion(bars) {
  const orden = [];
  let inicio = 0;
  let pasada = 1;
  let i = 0;
  let vueltas = 0;
  while (i < bars.length && vueltas < 10000) {
    vueltas++;
    const m = bars[i];
    if (m.isRepeatStart && pasada === 1) inicio = i;
    // Final alternativo: solo suena en la pasada que le corresponde (bit 0 = 1.ª, bit 1 = 2.ª...)
    if (m.alternateEndings && !(m.alternateEndings & (1 << (pasada - 1)))) { i++; continue; }
    orden.push(i);
    if (m.repeatCount > 0) {
      if (pasada <= m.repeatCount) { pasada++; i = inicio; continue; }
      pasada = 1;          // última pasada: la sección termina y se reinicia el contador
    } else if (m.alternateEndings && pasada > 1) {
      pasada = 1;          // último final alternativo: fin de la sección
    }
    i++;
  }
  return orden;
}

function recursosColor(claro) {
  return {
    mainGlyphColor: claro ? '#1D1D1F' : '#F5F5F7',
    secondaryGlyphColor: claro ? '#6E6E73' : '#98989D',
    staffLineColor: claro ? 'rgba(0,0,0,0.25)' : 'rgba(255,255,255,0.3)',
    barSeparatorColor: claro ? '#1D1D1F' : '#F5F5F7',
    barNumberColor: claro ? '#6E6E73' : '#98989D',
    scoreInfoColor: claro ? '#1D1D1F' : '#F5F5F7',
  };
}

function ajustesPara(claro) {
  return {
    core: { fontDirectory: 'alphatab/font/' },
    display: { resources: recursosColor(claro), justifyLastSystem: true },
    player: {
      enablePlayer: true,
      enableCursor: true,
      enableUserInteraction: true,
      scrollMode: window.alphaTab.ScrollMode.Off,
      soundFont: 'alphatab/soundfont/sonivox.sf2',
    },
  };
}

export class ScoreView {
  #api;
  #elemento;
  #controlador;
  #claro;
  #tempoBase = TEMPO_POR_DEFECTO;
  #clicActivo = true;
  #enviando = false;
  #silencioso = false;
  #barActual = 0;
  #compasEnviado = '';
  #barTocada = -1;
  #barCursor = null;
  #avisoPulsos = false;
  #avisoPrimerPulso = false;
  #alRaton = null;
  #reinicioPendiente = null;
  #alTecla = null;
  #registro = [];
  #registroPos = [];
  #bucleInicio = null;
  #bucleFin = null;
  #bucleDeseado = false;
  #rangoActual = null;
  #rangoPendiente = null;
  #ignorarResaltado = false;
  #arrastreTab = null;
  #ultimoCompasRaton = null;
  #escala = 1;
  #silenciadas = new Set();
  #solistas = new Set();
  #ocultas = new Set();
  #offsetCompas = [];   // índice global del primer pulso de cada compás
  #mapaPulsos = [];     // lista global de pulsos de la partitura
  #frameSeguimiento = null;
  #ultimoFrameSeguimiento = null;
  #seguimientoInstantaneo = false;

  // controlador: ScoreController. El elemento se añade dentro de `contenedor`.
  constructor(contenedor, controlador, claro = false) {
    this.#controlador = controlador;
    this.#claro = claro;
    this.#elemento = document.createElement('div');
    this.#elemento.className = 'at-contenedor';
    this.#elemento.style.cssText = 'box-sizing:border-box;width:calc(100% - 24px);max-width:1600px;min-width:0;height:calc(100% - 24px);margin:12px auto;padding:12px;overflow:auto;border:1px solid var(--tema-bordePanel);border-radius:14px;background:color-mix(in srgb,var(--tema-panel) 76%,var(--tema-fondo));';
    contenedor.append(this.#elemento);
    this.#api = new window.alphaTab.AlphaTabApi(this.#elemento, ajustesPara(claro));
    this.#conectar();
  }

  get visible() {
    return this.#elemento.style.display !== 'none';
  }

  // Libera la partitura y sus escuchas antes de crear otra
  destruir() {
    if (this.#api.playerState === 1) this.#api.stop();
    this.#detenerSeguimiento();
    this.#api.destroy();
    document.removeEventListener('mouseup', this.#alRaton);
    document.removeEventListener('keydown', this.#alTecla);
    this.#elemento.remove();
  }

  mostrar(visible) {
    this.#elemento.style.display = visible ? '' : 'none';
  }

  // bytes: Uint8Array o ArrayBuffer con el contenido del archivo (gp, gpx, xml, ...)
  cargar(bytes) {
    this.#api.load(bytes);
  }

  setTema(claro) {
    this.#claro = claro;
    this.#api.settings.display.resources = { ...this.#api.settings.display.resources, ...recursosColor(claro) };
    this.#api.updateSettings();
    this.#api.render();
  }

  // ---- Métodos que llama ScoreController ----

  togglePlay() {
    this.#api.playPause();
  }

  // Al empezar desde parado, la reproducción sale del primer tiempo del compás del último clic
  prepararInicio() {
    if (this.#api.playerState === 1 || !this.#api.score) return;
    let idx = this.#barCursor;
    if (idx === null) {
      const bars = this.#api.score.masterBars;
      const tick = this.#api.tickPosition;
      idx = 0;
      for (let i = 0; i < bars.length; i++) {
        if (this.#inicioDeCompas(i) <= tick) idx = i; else break;
      }
    }
    this.#barActual = idx;
    this.#api.tickPosition = this.#inicioDeCompas(idx);
    const beat = this.#api.score.tracks[0].staves[0].bars[idx]?.voices[0]?.beats[0];
    this.#enviarCompas(beat);
  }

  // Diagnóstico: secuencia real de pulsos reproducidos (compás = número de la partitura)
  obtenerRegistro() {
    return [...this.#registro];
  }

  obtenerRegistroPos() {
    return [...this.#registroPos];
  }

  #registrarPosicion() {
    if (this.#api.playerState !== 1 || !this.#api.score) return;
    const { pulso, pos, idx } = this.#localizar(this.#api.tickPosition);
    const nuevo = { compas: idx + 1, pulso: pulso + 1, pos: Math.round(pos * 100) / 100 };
    const ultimo = this.#registroPos[this.#registroPos.length - 1];
    if (!ultimo || ultimo.compas !== nuevo.compas || ultimo.pulso !== nuevo.pulso) {
      this.#registroPos.push(nuevo);
      if (this.#registroPos.length > 1000) this.#registroPos.shift();
    }
  }

  mostrarRegistro() {
    console.table(this.#registro);
    return this.#registro;
  }

  limpiarRegistro() {
    this.#registro = [];
    this.#registroPos = [];
  }

  // Pulso global que suena ahora mismo y espera hasta el siguiente (para sincronizar el metrónomo)
  posicionPulsoActual() {
    return this.#posicionPulso();
  }

  // Localiza el pulso entero dentro del compás. Si el cursor está más cerca de la línea
  // del siguiente compás, cuenta como el tiempo 1 de ese compás (nunca como el último del anterior).
  // Tiempo (0 = 1) con el que empieza un compás. En una anacrusa, la marca de alphaTab indica cuántos tiempos le faltan.
  #indiceInicioCompas(m) {
    if (!m.isAnacrusis) return 0;
    const info = infoCompas(m.timeSignatureNumerator, m.timeSignatureDenominator);
    const unidadPulso = (TICKS_POR_REDONDA / m.timeSignatureDenominator) * info.subdivision;
    const falta = Math.round(m.anacrusisOffset / unidadPulso);
    return Math.min(Math.max(falta, 0), info.pulsos - 1);
  }

  #localizar(tick) {
    const bars = this.#api.score.masterBars;
    let idx = 0;
    for (let i = 0; i < bars.length; i++) {
      if (this.#inicioDeCompas(i) <= tick) idx = i; else break;
    }
    let inicio = this.#inicioDeCompas(idx);
    let info = infoCompas(bars[idx].timeSignatureNumerator, bars[idx].timeSignatureDenominator);
    let unidadPulso = (TICKS_POR_REDONDA / bars[idx].timeSignatureDenominator) * info.subdivision;
    let pos = (tick - inicio) / unidadPulso + this.#indiceInicioCompas(bars[idx]);

    if (pos >= info.pulsos - 0.5 && idx + 1 < bars.length) {
      idx += 1;
      inicio = this.#inicioDeCompas(idx);
      info = infoCompas(bars[idx].timeSignatureNumerator, bars[idx].timeSignatureDenominator);
      unidadPulso = (TICKS_POR_REDONDA / bars[idx].timeSignatureDenominator) * info.subdivision;
      pos = (tick - inicio) / unidadPulso + this.#indiceInicioCompas(bars[idx]);
    }

    let pulso = Math.round(Math.max(0, pos));
    if (pulso >= info.pulsos) pulso = 0;
    return { pulso, pos, numerador: info.pulsos, idx };
  }

  // "pulso|resto|compas" o cadena vacía si no hay partitura
  posicionCuenta() {
    if (!this.#api.score || !this.#api.score.masterBars.length) return '0|0|4';
    const { pulso, pos, numerador } = this.#localizar(this.#api.tickPosition);
    const resto = Math.max(0, pos - pulso);
    return pulso + '|' + resto + '|' + numerador;
  }

  reanudarVuelta() {
    this.#api.stop();
    if (this.#rangoActual) {
      this.#api.tickPosition = this.#rangoActual.startTick;
      this.#barCursor = this.#bucleInicio;
      this.#barActual = this.#bucleInicio;
      const beat = this.#api.score.tracks[0].staves[0].bars[this.#bucleInicio]?.voices[0]?.beats[0];
      this.#enviarCompas(beat);
    }
    this.#api.play();
  }

  prepararCuentaVuelta() {
    if (this.#bucleInicio === null || !this.#api.score) return;
    const beat = this.#api.score.tracks[0].staves[0].bars[this.#bucleInicio]?.voices[0]?.beats[0];
    this.#enviarCompas(beat);
  }

  detener() {
    if (this.#api.playerState === 1) this.#api.stop();
  }

  moverCompas(delta) {
    if (this.#api.playerState === 1) return;
    const bars = this.#api.score?.masterBars;
    if (!bars || !bars.length) return;
    const nuevo = Math.min(Math.max(this.#barActual + delta, 0), bars.length - 1);
    this.#barActual = nuevo;
    this.#api.tickPosition = this.#inicioDeCompas(nuevo);
    const beat = this.#api.score.tracks[0].staves[0].bars[nuevo]?.voices[0]?.beats[0];
    this.#enviarCompas(beat);
  }

  zoomPartitura(paso) {
    this.#escala = Math.min(Math.max(this.#escala + paso, 0.4), 2);
    this.#api.settings.display.scale = this.#escala;
    this.#api.updateSettings();
    this.#api.render();
  }

  alternarBucle() {
    if (this.#bucleInicio === null || this.#bucleFin === null) {
      this.#actualizarBotonBucle();
      return;
    }
    this.#bucleDeseado = !this.#bucleDeseado;
    this.#api.isLooping = false;
    this.#actualizarBotonBucle();
  }

  setClick(activo) {
    this.#clicActivo = activo;
    this.#avisar();
  }

  limpiarOcultas() {
    this.#ocultas = new Set();
  }

  toggleMute(indice) {
    const pista = this.#api.score.tracks[indice];
    const silenciar = !this.#silenciadas.has(indice);
    if (silenciar) this.#silenciadas.add(indice); else this.#silenciadas.delete(indice);
    this.#api.changeTrackMute([pista], silenciar);
  }

  toggleSolo(indice) {
    const pista = this.#api.score.tracks[indice];
    const activar = !this.#solistas.has(indice);
    if (activar) this.#solistas.add(indice); else this.#solistas.delete(indice);
    this.#api.changeTrackSolo([pista], activar);
  }

  toggleVisible(indice) {
    const siguiente = new Set(this.#ocultas);
    if (siguiente.has(indice)) siguiente.delete(indice); else siguiente.add(indice);
    const visibles = this.#api.score.tracks.filter((_, j) => !siguiente.has(j));
    if (visibles.length === 0) return;   // siempre queda al menos una pista
    this.#ocultas = siguiente;
    this.#api.renderTracks(visibles);
  }

  setVolume(indice, valor) {
    this.#api.changeTrackVolume([this.#api.score.tracks[indice]], valor);
  }

  // Se llama desde el metrónomo: la velocidad de la partitura sigue al BPM
  setBpm(bpm) {
    this.#api.playbackSpeed = bpm / this.#tempoBase;
  }

  // modo: 'Clásica' | 'Tablatura' | 'Combinada' (ViewMode.rawValue)
  setMode(modo) {
    let perfil = window.alphaTab.StaveProfile.Score;
    if (modo === 'Tablatura') perfil = window.alphaTab.StaveProfile.Tab;
    else if (modo === 'Combinada') perfil = window.alphaTab.StaveProfile.ScoreTab;
    this.#api.settings.display.staveProfile = perfil;
    this.#api.updateSettings();
    this.#api.render();
  }

  // ---- Conexión con alphaTab ----

  #conectar() {
    const api = this.#api;

    api.playerReady.on(() => {
      // Calentamiento silencioso: arranca y para el motor para que el primer Reproducir esté listo
      this.#silencioso = true;
      api.playPause();
      api.playPause();
      setTimeout(() => { this.#silencioso = false; }, 300);
    });

    api.playerStateChanged.on(() => this.#avisar());
    api.playedBeatChanged.on((beat) => {
      this.#enviarCompas(beat);
      if (!beat) return;
      const clic = this.#clicDeBeat(beat);
      if (clic && this.#api.playerState === 1) {
        const ultimo = this.#registro[this.#registro.length - 1];
        const nuevo = { compas: beat.voice.bar.index + 1, pulso: clic.indice + 1, tipo: clic.tipo };
        if (!ultimo || ultimo.compas !== nuevo.compas || ultimo.pulso !== nuevo.pulso) {
          this.#registro.push(nuevo);
          if (this.#registro.length > 1000) this.#registro.shift();
        }
      }
      if (clic && this.#clicActivo && this.#api.playerState === 1) {
        if (!this.#avisoPrimerPulso) {
          console.info('Metrónomo: primer pulso detectado en la partitura', clic);
          this.#avisoPrimerPulso = true;
        }
        window.dispatchEvent(new CustomEvent('clicPartitura', { detail: clic }));
      }
      const compasActual = beat.voice.bar.index;
      if (this.#api.playerState === 1 && this.#barTocada >= 0 && compasActual < this.#barTocada) {
        this.#seguimientoInstantaneo = true;
      }
      this.#barTocada = compasActual;
    });

    api.beatMouseDown.on((beat) => {
      if (beat) {
        this.#barCursor = beat.voice.bar.index;
        // Número de compás tal como lo enumera la partitura (índice + 1)
        window.dispatchEvent(new CustomEvent('compasSeleccionado', { detail: { numero: this.#barCursor + 1 } }));
      }
      // Si la partitura está sonando, el reinicio se aplica al soltar el ratón (después del salto de alphaTab)
      if (beat && api.playerState === 1) {
        const idx = beat.voice.bar.index;
        this.#reinicioPendiente = {
          compas: idx,
          indice: (this.#offsetCompas[idx] ?? 0) + this.#indiceInicioCompas(beat.voice.bar.masterBar),
        };
      }
      this.#enviarCompas(beat);
      if (!this.#esPerfilTab() || !beat) return;
      this.#arrastreTab = beat.voice.bar.index;
      this.#ultimoCompasRaton = this.#arrastreTab;
    });
    api.beatMouseMove.on((beat) => {
      if (this.#arrastreTab !== null && beat) this.#ultimoCompasRaton = beat.voice.bar.index;
    });

    api.scoreLoaded.on((score) => this.#alCargar(score));
    api.playbackRangeHighlightChanged.on((e) => this.#alCambiarRango(e));

    // Diagnóstico: posición de reproducción (fuente alternativa a playedBeatChanged)
    api.playerPositionChanged.on(() => this.#registrarPosicion());

    api.playerFinished.on(() => {
      window.dispatchEvent(new CustomEvent('registroPulsos', { detail: [...this.#registro] }));
      if (!this.#bucleDeseado || !this.#rangoActual) return;
      this.#controlador.finVuelta();
    });

    this.#alRaton = (e) => {
      this.#aplicarReinicio();
      this.#aplicarRangoPendiente();
      this.#soltarRatonTab(e);
    };
    this.#alTecla = (e) => this.#teclas(e);
    document.addEventListener('mouseup', this.#alRaton);
    document.addEventListener('keydown', this.#alTecla);
  }

  #avisar() {
    if (this.#silencioso) return;
    const reproduciendo = this.#api.playerState === 1;
    if (reproduciendo) this.#iniciarSeguimiento();
    else this.#detenerSeguimiento();
    const sonando = this.#clicActivo && reproduciendo;
    if (sonando === this.#enviando) return;
    this.#enviando = sonando;
    const datos = sonando ? this.#posicionPulso() : { pulso: 0, espera: 0 };
    window.dispatchEvent(new CustomEvent('reproduccionPartitura', {
      detail: { sonando, pulso: datos.pulso, espera: datos.espera },
    }));
  }

  #iniciarSeguimiento() {
    if (this.#frameSeguimiento !== null) return;
    this.#ultimoFrameSeguimiento = null;
    this.#frameSeguimiento = requestAnimationFrame((tiempo) => this.#seguirCompasActivo(tiempo));
  }

  #detenerSeguimiento() {
    if (this.#frameSeguimiento !== null) cancelAnimationFrame(this.#frameSeguimiento);
    this.#frameSeguimiento = null;
    this.#ultimoFrameSeguimiento = null;
  }

  #seguirCompasActivo(tiempo) {
    this.#frameSeguimiento = null;
    if (this.#api.playerState !== 1 || !this.#elemento.isConnected) {
      this.#detenerSeguimiento();
      return;
    }

    // AlphaTab resalta el compás que está sonando. Mantener su centro cerca
    // del centro visible evita saltos entre sistemas y funciona con Score y TAB.
    const compasActivo = this.#elemento.querySelector('.at-cursor-bar, .at-cursor-beat');
    if (compasActivo) {
      const visor = this.#elemento.getBoundingClientRect();
      const compas = compasActivo.getBoundingClientRect();
      const centroVisible = visor.top + this.#elemento.clientHeight / 2;
      const centroCompas = compas.top + compas.height / 2;
      const diferencia = centroCompas - centroVisible;
      if (this.#seguimientoInstantaneo) {
        this.#elemento.scrollTop += diferencia;
        this.#seguimientoInstantaneo = false;
        this.#ultimoFrameSeguimiento = tiempo;
        this.#frameSeguimiento = requestAnimationFrame((siguiente) => this.#seguirCompasActivo(siguiente));
        return;
      }
      const segundos = this.#ultimoFrameSeguimiento === null
        ? 0
        : Math.min((tiempo - this.#ultimoFrameSeguimiento) / 1000, 0.05);
      const paso = 180 * segundos;

      if (Math.abs(diferencia) > 1 && paso > 0) {
        const anterior = this.#elemento.scrollTop;
        this.#elemento.scrollTop += Math.sign(diferencia) * Math.min(Math.abs(diferencia), paso);
        if (this.#elemento.scrollTop === anterior) {
          this.#ultimoFrameSeguimiento = tiempo;
          this.#frameSeguimiento = requestAnimationFrame((siguiente) => this.#seguirCompasActivo(siguiente));
          return;
        }
      }
    }

    this.#ultimoFrameSeguimiento = tiempo;
    this.#frameSeguimiento = requestAnimationFrame((siguiente) => this.#seguirCompasActivo(siguiente));
  }

  // Pulso global (índice en la lista de toda la partitura) y espera hasta el siguiente
  #posicionPulso() {
    if (!this.#api.score || !this.#api.score.masterBars.length) return { pulso: 0, espera: 0 };
    const { pulso, pos, idx } = this.#localizar(this.#api.tickPosition);
    const espera = Math.max(0, pulso - pos);
    return { pulso: (this.#offsetCompas[idx] ?? 0) + pulso, espera };
  }

  // Compás a partir del beat que suena o se selecciona; solo se envía si cambia
  #enviarCompas(beat) {
    if (!beat) return;
    this.#barActual = beat.voice.bar.index;
    const m = beat.voice.bar.masterBar;
    const clave = m.timeSignatureNumerator + '/' + m.timeSignatureDenominator;
    if (clave !== this.#compasEnviado) {
      this.#compasEnviado = clave;
      window.dispatchEvent(new CustomEvent('compasPartitura', { detail: { compas: clave } }));
    }
  }

  // Lista global de pulsos en orden de reproducción (con repeticiones y finales)
  #construirMapa(score) {
    const lista = [];
    const offsets = [];
    const bars = score.masterBars;
    for (const i of ordenReproduccion(bars)) {
      const m = bars[i];
      if (offsets[i] === undefined) offsets[i] = lista.length;
      const info = infoCompas(m.timeSignatureNumerator, m.timeSignatureDenominator);
      for (let j = 0; j < info.pulsos; j++) {
        lista.push({ tipo: info.acentos[j] ?? 'debil', factor: info.factor, enBarra: j, barra: i });
      }
    }
    this.#mapaPulsos = lista;
    this.#offsetCompas = offsets;
    window.dispatchEvent(new CustomEvent('mapaPulsosPartitura', { detail: lista }));
  }

  #alCargar(score) {
    // Si el XML no trae marca de tempo, el BPM lo marca el metrónomo (panel)
    const tieneTempo = (score.masterBars[0]?.tempoAutomations?.length ?? 0) > 0;
    this.#tempoBase = tieneTempo ? (score.tempo || TEMPO_POR_DEFECTO) : TEMPO_POR_DEFECTO;
    this.#api.playbackSpeed = 1;
    this.#barActual = 0;
    this.#bucleInicio = null;
    this.#bucleFin = null;
    this.#limpiarResaltado();
    this.#actualizarBotonBucle();

    if (tieneTempo) {
      window.dispatchEvent(new CustomEvent('tempoPartitura', { detail: { tempo: this.#tempoBase } }));
    } else {
      this.setBpm(this.#controlador.metronomo?.bpm ?? TEMPO_POR_DEFECTO);
    }

    this.#construirMapa(score);

    this.#silenciadas.clear();
    this.#solistas.clear();
    const tieneTablatura = score.tracks.some((track) => track.staves.some((staff) => {
      const afinacion = staff.stringTuning?.tunings;
      const afinacionAlternativa = staff.tuning?.tunings ?? staff.tuning;
      const nombreAfinacion = staff.stringTuning?.name ?? staff.tuning?.name;
      const datosInstrumento = [track.name, track.shortName, staff.name, nombreAfinacion,
        track.playbackInfo?.programName, track.instrument?.name].filter(Boolean).join(' ');
      const instrumentoDeCuerda = /guitar|guitarr|gitarr|bass|bajo|ukulele|ukelele|mandolin|mandolina|lute|la[uú]d/i.test(datosInstrumento);
      const tieneAfinacion = Number(afinacion?.length ?? 0) > 0
        || Number(afinacionAlternativa?.length ?? 0) > 0
        || (typeof nombreAfinacion === 'string' && nombreAfinacion.trim().length > 0);
      return staff.isStringed === true || tieneAfinacion || instrumentoDeCuerda;
    }));
    this.#controlador.actualizarPistas(
      score.tracks.map((t, i) => t.name || `Pista ${i + 1}`),
      tieneTablatura,
    );

    this.#compasEnviado = '';
    this.#barTocada = -1;
    const primero = score.tracks[0].staves[0].bars[0].voices[0].beats[0];
    this.#enviarCompas(primero);
  }

  // Si el tiempo que empieza a sonar es un pulso del compás, devuelve su índice y su tipo; si no, null
  #clicDeBeat(beat) {
    if (typeof beat.playbackStart !== 'number') {
      if (!this.#avisoPulsos) {
        console.warn('Metrónomo: beat.playbackStart no está disponible; no se pueden detectar pulsos');
        this.#avisoPulsos = true;
      }
      return null;
    }
    const bar = beat.voice.bar;
    if (bar.voices && bar.voices[0] && bar.voices[0] !== beat.voice) return null;
    const m = bar.masterBar;
    const info = infoCompas(m.timeSignatureNumerator, m.timeSignatureDenominator);
    // Clasificación en Pulsos.js; en compases compuestos cada pulso agrupa tres corcheas.
    return clasificarPulso({
      inicioCompas: this.#inicioDeCompas(bar.index),
      playbackStart: beat.playbackStart,
      unidad: (TICKS_POR_REDONDA / m.timeSignatureDenominator) * info.subdivision,
      numerador: info.pulsos,
      acentosMedios: true,
    });
  }

  #inicioDeCompas(indice) {
    return this.#api.tickCache.getMasterBarStart(this.#api.score.masterBars[indice]);
  }

  #marcarIgnorado() {
    this.#ignorarResaltado = true;
    setTimeout(() => { this.#ignorarResaltado = false; }, 0);
  }

  #esPerfilTab() {
    return this.#api.settings.display.staveProfile === window.alphaTab.StaveProfile.Tab;
  }

  // Selección con el ratón: alphaTab marca el rango y el bucle se actualiza solo
  #alCambiarRango(e) {
    if (this.#ignorarResaltado) return;
    if (this.#esPerfilTab()) return;
    if (!e?.startBeat || !e?.endBeat) {
      this.#rangoPendiente = null;
      return;
    }
    this.#rangoPendiente = {
      inicio: e.startBeat.voice.bar.index,
      fin: e.endBeat.voice.bar.index,
      beat: e.startBeat,
    };
  }

  // En tablatura alphaTab no devuelve un rango válido: se calcula al soltar el ratón
  // Reinicia la reproducción en el primer tiempo del compás clicado, tras soltar el ratón
  #aplicarReinicio() {
    if (this.#reinicioPendiente === null) return;
    const r = this.#reinicioPendiente;
    this.#reinicioPendiente = null;
    setTimeout(() => {
      this.#barActual = r.compas;
      this.#api.tickPosition = this.#inicioDeCompas(r.compas);
      // Reanclaje forzado del metrónomo al primer pulso global de ese compás
      window.dispatchEvent(new CustomEvent('reproduccionPartitura', { detail: { sonando: true, pulso: r.indice, espera: 0 } }));
    }, 30);
  }

  #aplicarRangoPendiente() {
    if (!this.#rangoPendiente) return;
    const rango = this.#rangoPendiente;
    this.#rangoPendiente = null;
    this.#bucleInicio = Math.min(rango.inicio, rango.fin);
    this.#bucleFin = Math.max(rango.inicio, rango.fin);
    this.#actualizarBucle(false);
    this.#barCursor = this.#bucleInicio;
    this.#barActual = this.#bucleInicio;
    this.#api.tickPosition = this.#inicioDeCompas(this.#bucleInicio);
    this.#enviarCompas(rango.beat);
  }

  #soltarRatonTab(e) {
    if (!this.#esPerfilTab() || this.#arrastreTab === null) return;
    const a = this.#arrastreTab;
    this.#arrastreTab = null;

    let beat = null;
    const superficie = this.#elemento.querySelector('.at-surface');
    if (superficie && this.#api.boundsLookup) {
      const r = superficie.getBoundingClientRect();
      beat = this.#api.boundsLookup.getBeatAtPos(e.clientX - r.left, e.clientY - r.top);
    }
    const b = beat ? beat.voice.bar.index : this.#ultimoCompasRaton;
    if (a === b) return;   // un clic sin arrastre no crea bucle

    this.#bucleInicio = Math.min(a, b);
    this.#bucleFin = Math.max(a, b);
    this.#actualizarBucle(true);
    this.#barCursor = this.#bucleInicio;
    this.#barActual = this.#bucleInicio;
    this.#api.tickPosition = this.#inicioDeCompas(this.#bucleInicio);

    const staves = this.#api.score.tracks[0].staves;
    const primero = staves[staves.length - 1].bars[this.#bucleInicio].voices[0].beats[0];
    this.#enviarCompas(primero);
  }

  #resaltarBucle() {
    const staves = this.#api.score.tracks[0].staves;
    const staff = this.#esPerfilTab() ? staves[staves.length - 1] : staves[0];
    const barras = staff.bars;
    const primera = barras[this.#bucleInicio].voices[0].beats[0];
    const beatsUltima = barras[this.#bucleFin].voices[0].beats;
    const ultima = beatsUltima[beatsUltima.length - 1];
    this.#marcarIgnorado();
    this.#api.highlightPlaybackRange(primera, ultima);
  }

  #limpiarResaltado() {
    this.#marcarIgnorado();
    this.#api.clearPlaybackRangeHighlight();
  }

  // Resaltado propio del tramo en tablatura. En el HTML original no llegaba a llamarse; se conserva sin usar.
  #limpiarPersonal() {
    this.#elemento.querySelectorAll('.at-tramo').forEach((el) => el.remove());
  }

  #actualizarBotonBucle() {
    const marcado = this.#bucleInicio !== null && this.#bucleFin !== null;
    this.#controlador.bucleMarcado = marcado;
    this.#controlador.bucleActivo = marcado && this.#bucleDeseado;
  }

  #actualizarBucle(conResaltado = true) {
    const api = this.#api;
    if (this.#bucleInicio === null || this.#bucleFin === null || this.#bucleFin < this.#bucleInicio) {
      api.playbackRange = null;
      api.isLooping = false;
      this.#limpiarPersonal();
      this.#limpiarResaltado();
      this.#actualizarBotonBucle();
      return;
    }

    const bars = api.score.masterBars;
    const startTick = this.#inicioDeCompas(this.#bucleInicio);
    let endTick;
    if (this.#bucleFin + 1 < bars.length) {
      endTick = this.#inicioDeCompas(this.#bucleFin + 1);
    } else {
      const ultimo = bars[this.#bucleFin];
      endTick = this.#inicioDeCompas(this.#bucleFin)
        + ultimo.timeSignatureNumerator * (TICKS_POR_REDONDA / ultimo.timeSignatureDenominator);
    }

    api.playbackRange = { startTick, endTick };
    api.isLooping = false;
    this.#bucleDeseado = true;
    this.#rangoActual = { startTick, endTick };
    if (conResaltado) this.#resaltarBucle();
    this.#actualizarBotonBucle();
  }

  #fijarInicioBucle() {
    this.#bucleInicio = this.#barActual;
    if (this.#bucleFin !== null && this.#bucleFin < this.#bucleInicio) this.#bucleFin = null;
    this.#actualizarBucle();
  }

  #fijarFinBucle() {
    this.#bucleFin = this.#barActual;
    if (this.#bucleInicio === null) this.#bucleInicio = this.#barActual;
    this.#actualizarBucle();
  }

  #borrarBucle() {
    this.#bucleInicio = null;
    this.#bucleFin = null;
    this.#actualizarBucle();
  }

  // Atajos de la partitura. Las flechas y el espacio los gestiona ContentView.
  #teclas(e) {
    if (!this.visible || !this.#api.score) return;
    const t = e.target.tagName;
    if (t === 'INPUT' || t === 'SELECT' || t === 'TEXTAREA') return;
    switch (e.key) {
      case 'a': case 'A': this.#fijarInicioBucle(); break;
      case 'b': case 'B': this.#fijarFinBucle(); break;
      case 'l': case 'L': this.alternarBucle(); break;
      case 'Escape': this.#borrarBucle(); break;
    }
  }
}
