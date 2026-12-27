const { app, BrowserWindow, ipcMain, dialog, shell, safeStorage, clipboard, Menu } = require('electron');
const path = require('node:path'), fs = require('node:fs/promises'), { randomUUID } = require('node:crypto'), { pathToFileURL } = require('node:url');
const video = require('./lib/video'), buffer = require('./lib/buffer'), ia = require('./lib/ia'), actualizar = require('./lib/actualizar'), whisper = require('./lib/whisper');

// Solo para pruebas en desarrollo: --datos=carpeta --prueba=archivo.js
const opcion = (n) => (app.isPackaged ? '' : app.commandLine.getSwitchValue(n));
if (opcion('datos')) app.setPath('userData', path.resolve(opcion('datos')));
const dir = (...p) => path.join(app.getPath('userData'), 'estudio', ...p);
const ENLACES = {
  buffer: 'https://buffer.com/signup', bufferCanales: 'https://publish.buffer.com/settings/channels',
  bufferClave: 'https://publish.buffer.com/settings/api', gemini: 'https://aistudio.google.com/apikey',
  whisper: 'https://console.groq.com/keys', facebookPagina: 'https://www.facebook.com/pages/create', facebookInstagram: 'https://www.facebook.com/settings/?tab=linked_instagram',
};
let ventana;

const idSeguro = (id) => { if (!/^[\w-]{1,64}$/.test(id)) throw new Error('Identificador inválido'); return id; };

async function escribir(archivo, contenido) {
  await fs.writeFile(archivo + '.tmp', contenido);
  await fs.rename(archivo + '.tmp', archivo);
}
async function leerJSON(archivo) {
  try { return JSON.parse(await fs.readFile(archivo, 'utf8')); } catch (e) {
    if (e.code === 'ENOENT') return null;
    await fs.copyFile(archivo, archivo + '.danado-' + Date.now()).catch(() => {});
    return archivo.endsWith('.anterior') ? null : leerJSON(archivo + '.anterior');
  }
}
// Las claves se guardan cifradas con el llavero del sistema y nunca vuelven a la pantalla.
async function claves() {
  const c = (await leerJSON(dir('claves.json'))) || {};
  return Object.fromEntries(Object.entries(c).map(([k, v]) => {
    try { return [k, safeStorage.decryptString(Buffer.from(v, 'base64'))]; } catch { return [k, null]; }
  }));
}
// cada cuenta de Buffer guarda su clave aparte: buffer, buffer-ab12...
const CLAVE = /^(buffer(-[a-z0-9]{1,12})?|gemini|whisper)$/;
async function clienteBuffer(cual = 'buffer') {
  const c = (await claves())[cual];
  if (!c) throw new Error('Falta conectar esa cuenta de Buffer en la sección Cuentas.');
  return buffer.crear(c);
}

let cola = Promise.resolve();
const acciones = {
  async leer() {
    const c = await claves(), datos = await leerJSON(dir('datos.json'));
    // antes de pasar los datos de la 1.x al formato con varias cuentas se guarda una copia
    if (datos && !datos.cuentas) await fs.copyFile(dir('datos.json'), dir('datos-antes-de-2.0.json')).catch(() => {});
    return { datos, base: pathToFileURL(dir()).href, claves: { buffers: Object.keys(c).filter((k) => /^buffer/.test(k)), gemini: !!c.gemini, whisper: !!c.whisper }, version: app.getVersion() };
  },
  guardar(datos) {
    cola = cola.catch(() => {}).then(async () => {
      await fs.copyFile(dir('datos.json'), dir('datos.json.anterior')).catch(() => {});
      await escribir(dir('datos.json'), JSON.stringify(datos));
    });
    return cola;
  },
  async elegirVideos(uno) {
    const r = await dialog.showOpenDialog(ventana, { title: 'Elige tus videos', properties: uno ? ['openFile'] : ['openFile', 'multiSelections'], filters: [{ name: 'Videos', extensions: ['mp4', 'mov', 'm4v', 'avi', 'webm', 'mkv'] }] });
    return r.canceled ? [] : r.filePaths;
  },
  async importar(origen) {
    const id = randomUUID();
    try {
      const i = await video.importar(origen, dir('videos', id + '.mp4'), dir('videos', id + '.jpg'), (p) => ventana?.webContents.send('avance', { origen, p }));
      return { id, nombre: path.parse(origen).name, dur: i.dur, audio: i.audio };
    } catch (e) { await acciones.borrarVideo(id); throw e; }
  },
  async borrarVideo(id) {
    for (const x of ['.mp4', '.jpg']) await fs.rm(dir('videos', idSeguro(id) + x), { force: true });
  },
  async elegirAudios(uno) {
    const r = await dialog.showOpenDialog(ventana, { title: 'Elige tus canciones', properties: uno ? ['openFile'] : ['openFile', 'multiSelections'], filters: [{ name: 'Audio', extensions: ['mp3', 'm4a', 'wav', 'aac', 'aif', 'aiff', 'flac', 'ogg', 'mp4', 'mov'] }] });
    return r.canceled ? [] : r.filePaths;
  },
  async importarAudio(origen) {
    const id = randomUUID();
    try {
      const i = await video.importarAudio(origen, dir('audios', id + '.m4a'), dir('audios', id + '.png'));
      return { id, nombre: path.parse(origen).name, dur: i.dur };
    } catch (e) { for (const x of ['.m4a', '.png']) await fs.rm(dir('audios', id + x), { force: true }); throw e; }
  },
  async transcribir(videoId, idioma) {
    const c = (await claves()).whisper;
    if (!c) throw new Error('Falta la clave de Whisper en la sección Cuentas.');
    const voz = dir('salidas', idSeguro(videoId) + '-voz.mp3');
    try {
      await video.extraerVoz(dir('videos', videoId + '.mp4'), voz);
      return await whisper.transcribir(c, voz, idioma);
    } finally { await fs.rm(voz, { force: true }); }
  },
  async crearVideo({ id, videoId, capas, subs, sonido, dur, inicio, audio, musica }) {
    idSeguro(id);
    const pngs = [], sueltos = [];
    try {
      for (const [i, c] of capas.entries()) {
        const png = dir('salidas', `${id}-${i}.png`);
        await fs.writeFile(png, Buffer.from(c.png));
        pngs.push({ desde: c.desde, hasta: c.hasta, png });
      }
      let lista = null;
      if (subs?.length) {
        // las imágenes se listan por nombre, junto a la lista, para no depender de la ruta
        lista = dir('salidas', id + '-subs.txt'); sueltos.push(lista);
        const lineas = ['ffconcat version 1.0'];
        for (const s of subs) {
          const nombre = `${id}-sub-${Number(s.n)}.png`;
          if (s.png) { sueltos.push(dir('salidas', nombre)); await fs.writeFile(dir('salidas', nombre), Buffer.from(s.png)); }
          lineas.push(`file ${nombre}`, `duration ${s.dur.toFixed(3)}`);
        }
        await fs.writeFile(lista, lineas.join('\n') + '\n');
      }
      return await video.crear({ subs: lista, alAvanzar: (p) => ventana?.webContents.send('avance', { origen: id, p }), base: dir('videos', idSeguro(videoId) + '.mp4'), capas: pngs, salida: dir('salidas', id + '.mp4'), sonido, dur, inicio, audio,
        musica: musica && { archivo: dir('audios', idSeguro(musica.id) + '.m4a'), desde: musica.desde, volumen: musica.volumen } });
    } finally { for (const p of [...pngs.map((x) => x.png), ...sueltos]) await fs.rm(p, { force: true }); }
  },
  async exportar({ id, nombre, caption }) {
    const carpeta = path.join(app.getPath('videos'), 'Estudio Reels');
    await fs.mkdir(carpeta, { recursive: true });
    const limpio = nombre.normalize('NFC').replace(/[^\p{L}\p{N} _-]/gu, '').trim().slice(0, 60) || 'reel';
    const destino = path.join(carpeta, `${limpio} ${idSeguro(id).slice(0, 4)}.mp4`);
    await fs.copyFile(dir('salidas', id + '.mp4'), destino);
    clipboard.writeText(caption);
    shell.showItemInFolder(destino);
    return destino;
  },
  async guardarClave(nombre, valor) {
    if (!CLAVE.test(nombre)) throw new Error('Clave desconocida');
    const c = (await leerJSON(dir('claves.json'))) || {};
    if (valor) {
      if (!safeStorage.isEncryptionAvailable()) throw new Error('El llavero de la computadora no está disponible y no puedo guardar la clave de forma segura.');
      c[nombre] = safeStorage.encryptString(valor.trim()).toString('base64');
    } else delete c[nombre];
    await escribir(dir('claves.json'), JSON.stringify(c));
  },
  async canales(cual) { return (await (await clienteBuffer(cual)).canales()).map((c) => ({ ...c, buffer: cual })); },
  async buscarCancion(canal, texto) { return (await clienteBuffer(canal.buffer)).buscarCancion(canal.id, texto); },
  async enviar({ id, ...o }) {
    const b = await clienteBuffer(o.canal.buffer);
    const assetId = await b.subir(dir('salidas', idSeguro(id) + '.mp4'), o.canal.organizacion);
    return b.programar({ ...o, assetId });
  },
  async cancelar(id, cual) { return (await clienteBuffer(cual)).cancelar(id); },
  async publicaciones(canal) { return (await clienteBuffer(canal.buffer)).publicaciones(canal); },
  async sugerir(datos) {
    const c = (await claves()).gemini;
    if (!c) throw new Error('Falta la clave de Gemini en la sección Cuentas.');
    const r = await ia.sugerir(c, datos);
    if (r.error) throw new Error(r.error);
    return r.ideas;
  },
  async agregarFuente() {
    const r = await dialog.showOpenDialog(ventana, { title: 'Elige una fuente', properties: ['openFile'], filters: [{ name: 'Fuentes', extensions: ['ttf', 'otf', 'woff', 'woff2'] }] });
    if (r.canceled) return null;
    const ext = path.extname(r.filePaths[0]).toLowerCase(), id = 'propia-' + randomUUID().slice(0, 8);
    await fs.copyFile(r.filePaths[0], dir('fuentes', id + ext));
    return { id, nombre: path.parse(r.filePaths[0]).name.slice(0, 40), grupo: 'propias', espacio: 0, archivo: id + ext };
  },
  async buscarActualizacion() {
    const r = await actualizar.buscar(app.getVersion(), process.arch);
    // en desarrollo o fuera de Mac se avisa, pero no se reemplaza nada
    return { ...r, actual: app.getVersion(), puede: app.isPackaged && process.platform === 'darwin' };
  },
  async instalarActualizacion() {
    if (!app.isPackaged || process.platform !== 'darwin') throw new Error('Esta copia no se actualiza desde aquí.');
    const actual = path.resolve(app.getPath('exe'), '..', '..', '..');
    if (!actual.endsWith('.app') || actual.includes('/AppTranslocation/') || actual.startsWith('/Volumes/')) throw new Error('Mueve primero Estudio Reels a la carpeta Aplicaciones, ábrela desde ahí y vuelve a intentar.');
    const n = await actualizar.buscar(app.getVersion(), process.arch);
    if (!n.hay) return false;
    const carpeta = dir('actualizacion'), dmg = path.join(carpeta, 'nueva.dmg');
    await fs.mkdir(carpeta, { recursive: true });
    await actualizar.descargar(n, dmg, (p) => ventana?.webContents.send('avance', { origen: 'actualizacion', p }));
    let nueva;
    try { nueva = await actualizar.preparar(dmg, carpeta, n.version); } catch (e) { await shell.openPath(dmg); throw new Error('No pude cambiarla sola. Te abrí el instalador: arrastra Estudio Reels a Aplicaciones y elige Reemplazar.'); }
    await cola.catch(() => {});
    await actualizar.cambiar({ pid: process.pid, nueva, actual, dmg, carpeta });
    setTimeout(() => app.quit(), 300);
    return true;
  },
  async abrir(cual) { if (Object.hasOwn(ENLACES, cual)) await shell.openExternal(ENLACES[cual]); },
  async copiar(t) { clipboard.writeText(String(t)); },
};
for (const [canal, f] of Object.entries(acciones)) {
  ipcMain.handle(canal, async (_, ...a) => {
    try { return { valor: await f(...a) }; } catch (e) { return { error: e.message, dudoso: !!e.dudoso }; }
  });
}

function abrirVentana() {
  ventana = new BrowserWindow({
    width: 1320, height: 860, minWidth: 980, minHeight: 640, backgroundColor: '#f4f2ee', show: !opcion('prueba'),
    webPreferences: { preload: path.join(__dirname, 'preload.js'), contextIsolation: true, sandbox: true, backgroundThrottling: false },
  });
  ventana.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
  ventana.webContents.on('will-navigate', (e) => e.preventDefault());
  ventana.on('closed', () => { ventana = null; });
  return ventana.loadFile(path.join(__dirname, 'ui', 'index.html'));
}

if (!app.requestSingleInstanceLock()) app.quit();
else {
  app.on('second-instance', () => { if (ventana) { ventana.restore(); ventana.focus(); } });
  app.whenReady().then(async () => {
    for (const c of ['videos', 'salidas', 'fuentes', 'audios']) await fs.mkdir(dir(c), { recursive: true });
    Menu.setApplicationMenu(Menu.buildFromTemplate([
      ...(process.platform === 'darwin' ? [{ role: 'appMenu' }] : []), { role: 'editMenu' }, { role: 'viewMenu' }, { role: 'windowMenu' }]));
    await abrirVentana();
    app.on('activate', () => { if (!ventana) abrirVentana(); });
    if (opcion('prueba')) require(path.resolve(opcion('prueba')))({ app, ventana, acciones });
  });
  app.on('window-all-closed', () => { if (process.platform !== 'darwin') app.quit(); });
  app.on('will-quit', video.detener);
}
