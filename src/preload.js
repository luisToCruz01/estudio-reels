const { contextBridge, ipcRenderer } = require('electron');
const llamar = (canal) => async (...a) => {
  const r = await ipcRenderer.invoke(canal, ...a);
  return r; // { valor } o { error, dudoso }
};
const canales = ['leer', 'guardar', 'elegirVideos', 'importar', 'borrarVideo', 'crearVideo', 'exportar', 'guardarClave',
  'canales', 'buscarCancion', 'enviar', 'cancelar', 'publicaciones', 'sugerir', 'agregarFuente', 'elegirAudios', 'importarAudio', 'transcribir', 'buscarActualizacion', 'instalarActualizacion', 'abrir', 'copiar'];
contextBridge.exposeInMainWorld('puente', {
  ...Object.fromEntries(canales.map((c) => [c, llamar(c)])),
  alAvanzar: (f) => ipcRenderer.on('avance', (_, d) => f(d)),
});
