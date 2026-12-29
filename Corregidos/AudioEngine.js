// AudioEngine.swift → AudioEngine.js (captura del micrófono para el afinador)
// AVCaptureDevice.requestAccess → navigator.mediaDevices.getUserMedia.
// installTap → ScriptProcessorNode (obsoleto).
export class AudioEngine {
  constructor() {
    this.onBuffer = null; // (muestras: Float32Array, sampleRate: number) => void
    this.flujo = null;
    this.contexto = null;
    this.fuente = null;
    this.procesador = null;
    this.silencio = null;
  }

  async start() {
    try {
      this.flujo = await navigator.mediaDevices.getUserMedia({ audio: true });
      this.contexto = new AudioContext();
      this.fuente = this.contexto.createMediaStreamSource(this.flujo);

      // TODO MIGRACIÓN: ScriptProcessorNode está obsoleto; sustituir por AudioWorklet si el navegador deja de soportarlo.
      this.procesador = this.contexto.createScriptProcessor(4096, 1, 1);
      this.procesador.onaudioprocess = (evento) => {
        const datos = evento.inputBuffer.getChannelData(0).slice();
        this.onBuffer?.(datos, this.contexto.sampleRate);
      };

      // Salida a volumen 0: evita que el micrófono suene por los altavoces.
      this.silencio = this.contexto.createGain();
      this.silencio.gain.value = 0;

      this.fuente.connect(this.procesador);
      this.procesador.connect(this.silencio);
      this.silencio.connect(this.contexto.destination);
    } catch (error) {
      this.stop();
      throw error;
    }
  }

  stop() {
    this.procesador?.disconnect();
    this.fuente?.disconnect();
    this.silencio?.disconnect();
    this.flujo?.getTracks().forEach((pista) => pista.stop());
    this.contexto?.close();
    this.flujo = null;
    this.contexto = null;
  }
}
