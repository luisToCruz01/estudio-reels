// Recorrido completo dentro de Electron con videos generados (incluye HEVC HDR como el del iPhone).
// npx electron . --datos=carpeta_temporal --prueba=test/recorrido.js
const { execFileSync, spawnSync } = require('node:child_process'), fs = require('node:fs'), path = require('node:path'), assert = require('node:assert');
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
    // editor: abre, guarda un diseño a mano y el video sale recortado
    await js(`abrirEditor(D.reels[0]); !!document.querySelector('.editor-reel .marco')`);
    await js(`document.querySelector('.fila-texto').click()`);
    assert.equal(await js(`/null|undefined|NaN/.test(document.querySelector('.props').innerText)`), false, 'texto basura en el panel');
    await js(`ir('crear')`);
    assert.equal(await js('D.reels[0].diseno === undefined'), true, 'abrir el editor no debe cambiar el reel');
    await js(`(async () => { const r = D.reels[0]; r.diseno = { inicio: 0.5, fin: 1.5, cajas: cajasDe(r).map((c, i) => ({ ...c, rot: 20, alinea: 'left', desde: i, hasta: i + 0.8 })) }; await fabricar(r); delete r.diseno; })()`);
    assert.ok(Math.abs((await info(path.join(tmp, 'estudio', 'salidas', ids[0] + '.mp4'))).dur - 1) < 0.15, 'recorte');
    // audio propio: 10 s de silencio, luego un tono; el fragmento desde 12 s debe sonar y desde 0 no
    const cancion = path.join(tmp, 'cancion.mp3');
    execFileSync(ff, ['-y', '-v', 'error', '-f', 'lavfi', '-i', "aevalsrc='if(gte(t,10),0.5*sin(2*PI*440*t),0)':d=20:s=44100", cancion]);
    const a = await acciones.importarAudio(cancion);
    assert.ok(Math.abs(a.dur - 20) < 0.3 && fs.existsSync(path.join(tmp, 'estudio', 'audios', a.id + '.png')));
    const volumen = (id) => { const r = spawnSync(ff, ['-hide_banner', '-i', path.join(tmp, 'estudio', 'salidas', id + '.mp4'), '-af', 'volumedetect', '-vn', '-f', 'null', '-']); return +/max_volume: ([-\d.]+)/.exec(r.stderr)[1]; };
    for (const sonido of [false, true]) {
      await js(`(async () => { D.sonido = ${sonido}; D.audioPropio = ${JSON.stringify(a)}; D.reels[0].audio = { id: D.audioPropio.id, desde: 12 }; for (const r of D.reels) await fabricar(r); })()`);
      const [con, sin] = ids.map(volumen);
      assert.ok(con > -12, `el fragmento no suena (${con})`);
      if (!sonido) assert.ok(sin < -60, `el fragmento equivocado (${sin})`);
      for (const id of ids) assert.ok(Math.abs((await info(path.join(tmp, 'estudio', 'salidas', id + '.mp4'))).dur - 2) < 0.2);
    }
    await acciones.guardarClave('gemini', 'clave-prueba');
    assert.ok((await acciones.leer()).claves.gemini, 'la clave no se pudo guardar cifrada');
    console.log('RECORRIDO OK'); codigo = 0;
  } catch (e) { console.log('RECORRIDO FALLO', e.stack); }
  app.exit(codigo);
};
