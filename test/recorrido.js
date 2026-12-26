// Recorrido completo dentro de Electron con videos generados (incluye HEVC HDR como el del iPhone).
// npx electron . --datos=carpeta_temporal --prueba=test/recorrido.js
const { execFileSync } = require('node:child_process'), fs = require('node:fs'), path = require('node:path'), assert = require('node:assert');
module.exports = async ({ app, ventana, acciones }) => {
  const ff = require('ffmpeg-static'), tmp = app.getPath('userData'), info = require('../src/lib/video').info;
  const js = (c) => ventana.webContents.executeJavaScript(c, true);
  let codigo = 1;
  try {
    const normal = path.join(tmp, 'normal.mp4'), hdr = path.join(tmp, 'hdr.mov');
    execFileSync(ff, ['-y', '-v', 'error', '-f', 'lavfi', '-i', 'testsrc2=s=1280x720:r=30:d=2', '-pix_fmt', 'yuv420p', normal]);
    execFileSync(ff, ['-y', '-v', 'error', '-f', 'lavfi', '-i', 'testsrc2=s=720x1280:r=30:d=2', '-f', 'lavfi', '-i', 'sine=d=2', '-vf', 'format=yuv420p10le', '-c:v', 'libx265', '-tag:v', 'hvc1',
      '-x265-params', 'log-level=error:colorprim=bt2020:transfer=arib-std-b67:colormatrix=bt2020nc', '-color_primaries', 'bt2020', '-color_trc', 'arib-std-b67', '-colorspace', 'bt2020nc', '-shortest', hdr]);
    assert.ok((await info(hdr)).hdr, 'el video HDR de prueba no se reconoce');
    const videos = [];
    for (const f of [normal, hdr]) videos.push({ ...(await acciones.importar(f)), zonas: { ok: [{ x: 0.05, y: 0.1, w: 0.9, h: 0.5 }], no: [{ x: 0.3, y: 0.25, w: 0.4, h: 0.1 }] } });
    await acciones.guardar({ videos, textos: [{ id: 't', tema: 'a', cajas: [{ t: '¿Acentos y ñ? 💪🏽' }, { t: 'segunda', aparte: true, desde: 1 }] }], captions: [{ id: 'c', tema: 'A', cuerpo: '{texto}' }] });
    ventana.webContents.reload();
    for (let i = 0; i < 100 && !(await js('window.listo === true').catch(() => false)); i++) await new Promise((r) => setTimeout(r, 200));
    assert.equal(await js('document.fonts.size'), 17, 'faltan fuentes');
    for (const v of ['videos', 'textos', 'captions', 'estilos', 'crear', 'calendario', 'ideas', 'cuentas']) assert.ok(await js(`ir('${v}'); !!document.querySelector('main h1')`), v);
    const ids = await js(`(async () => { cantidad = 5; await crearReels(); for (const r of D.reels) await fabricar(r); return D.reels.map((r) => r.id); })()`);
    assert.equal(ids.length, 2);
    for (const id of ids) { const i = await info(path.join(tmp, 'estudio', 'salidas', id + '.mp4')); assert.ok(i.video && i.audio && !i.hdr && Math.abs(i.dur - 2) < 0.2, JSON.stringify(i)); }
    await acciones.guardarClave('gemini', 'clave-prueba');
    assert.ok((await acciones.leer()).claves.gemini, 'la clave no se pudo guardar cifrada');
    console.log('RECORRIDO OK'); codigo = 0;
  } catch (e) { console.log('RECORRIDO FALLO', e.stack); }
  app.exit(codigo);
};
