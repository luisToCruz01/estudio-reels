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
    for (const v of ['videos', 'textos', 'captions', 'canciones', 'estilos', 'crear', 'subtitulos', 'calendario', 'ideas', 'cuentas']) assert.ok(await js(`ir('${v}'); !!document.querySelector('main h1')`), v);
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
      await js(`(async () => { D.sonido = ${sonido}; D.canciones = [{ id: 'm', nombre: 'x', temas: [], desde: 0, audio: ${JSON.stringify(a)}, instagram: null }]; D.reels.forEach((r) => { r.cancionId = 'm'; }); D.reels[0].audio = { id: D.canciones[0].audio.id, desde: 12 }; for (const r of D.reels) await fabricar(r); })()`);
      const [con, sin] = ids.map(volumen);
      assert.ok(con > -12, `el fragmento no suena (${con})`);
      if (!sonido) assert.ok(sin < -60, `el fragmento equivocado (${sin})`);
      for (const id of ids) assert.ok(Math.abs((await info(path.join(tmp, 'estudio', 'salidas', id + '.mp4'))).dur - 2) < 0.2);
    }
    // subtítulos: 40 seguidos sobre un video con voz; el color de la caja dice cuál se ve en cada momento
    await js('D.sonido = false; D.reels.forEach((r) => { r.cancionId = null; })');
    const largo = path.join(tmp, 'largo.mp4');
    execFileSync(ff, ['-y', '-v', 'error', '-f', 'lavfi', '-i', 'color=c=black:s=540x960:r=30:d=20', '-f', 'lavfi', '-i', 'sine=d=20', '-shortest', '-pix_fmt', 'yuv420p', largo]);
    const hv = { ...(await acciones.importar(largo)), hablado: true, zonas: { ok: [], no: [] } };
    const palabras = Array.from({ length: 40 }, (_, i) => ({ word: 'p' + i, start: i * 0.5, end: i * 0.5 + 0.4 }));
    await acciones.guardarClave('whisper', 'clave-prueba');
    const real = global.fetch; let enviados = 0;
    global.fetch = async (u, o) => { enviados = o.body.get('file').size; return { ok: true, status: 200, json: async () => ({ text: '', words: palabras }) }; };
    await js(`(async () => { const v = ${JSON.stringify(hv)}; D.videos.push(v); D.reels.push({ id: 'habla', videoId: v.id, hablado: true, estado: 'borrador', cancionId: null, volumen: 0.15 }); await transcribir(D.reels.at(-1)); })()`);
    global.fetch = real;
    assert.ok(enviados > 50000 && enviados < 400000, 'audio enviado a Whisper: ' + enviados);
    await js(`(async () => { const r = D.reels.at(-1); r.diseno.cajas = cajasSubs(r, por('videos', r.videoId).palabras, 1).map((c, i) => ({ ...c, t: 'MMMMMMMMMM', caja: i % 2 ? '#ff0000' : '#0000ff', color: i % 2 ? '#ff0000' : '#0000ff' })); r.diseno.inicio = 1; await fabricar(r); })()`);
    const salida = path.join(tmp, 'estudio', 'salidas', 'habla.mp4');
    assert.ok(Math.abs((await info(salida)).dur - 19) < 0.2); assert.ok(volumen('habla') > -30, 'la voz se perdió');
    for (const seg of [0.1, 0.4, 0.6, 7.1, 7.4, 18.1, 18.4, 18.6]) {
      const px = execFileSync(ff, ['-v', 'error', '-ss', String(seg), '-i', salida, '-frames:v', '1', '-vf', 'crop=100:40:490:1310,scale=1:1', '-f', 'rawvideo', '-pix_fmt', 'rgb24', '-']);
      const rojo = Math.floor((seg + 1) / 0.5 + 1e-6) % 2 === 1; // cuál toca en ese segundo
      assert.ok(rojo ? px[0] > 180 && px[2] < 80 : px[2] > 180 && px[0] < 80, `subtítulo equivocado en ${seg}: ${[...px]}`);
    }
    assert.equal(fs.readdirSync(path.join(tmp, 'estudio', 'salidas')).filter((x) => /sub/.test(x)).length, 0, 'quedaron archivos temporales');
    await js(`ir('subtitulos'); abrirEditor(D.reels.at(-1)); !!document.querySelector('.subs-lista .sub')`);
    assert.equal(await js(`document.querySelectorAll('.sub').length`), 40);
    // cambiar el estilo de uno cambia todos, y corregir el texto solo uno
    await js(`(() => { const i = document.querySelectorAll('.sub input')[3]; i.value = 'corregido'; i.dispatchEvent(new Event('input')); i.dispatchEvent(new Event('change')); [...document.querySelectorAll('.props button')].find((b) => b.textContent === 'Estilo').click(); [...document.querySelectorAll('.props button')].find((b) => b.textContent === 'MAYÚSCULAS').click(); })()`);
    assert.deepEqual(await js(`(() => { const c = D.reels.at(-1).diseno.cajas; return [c[3].t, c.every((x) => x.mayus), new Set(c.map((x) => x.desde)).size]; })()`), ['corregido', true, 40]);
    await js(`ir('subtitulos')`);
    // dos cuentas de trabajo y dos redes, con Buffer simulado: falla una red y se reintenta solo esa
    const pedidos = []; let fallar = true; const posts = {};
    global.fetch = async (u, o) => {
      const r = (d, status = 200) => ({ ok: true, status, json: async () => d });
      if (String(u).includes('uploads.')) return r({ id: 'as' }, 201);
      const { query, variables: x } = JSON.parse(o.body);
      if (query.includes('account {')) return r({ data: { account: { organizations: [{ id: 'o', limits: { scheduledPosts: 10 } }] } } });
      if (query.includes('channels(') && o.headers.Authorization.endsWith('segunda')) return r({ data: { channels: [{ id: 'yt', name: 'tres', service: 'youtube', type: 'channel' }] } });
      if (query.includes('channels(')) return r({ data: { channels: [{ id: 'ig', name: 'una', service: 'instagram', type: 'business' }, { id: 'tt', name: 'dos', service: 'tiktok', type: 'account' }, { id: 'wa', name: 'no', service: 'whatsapp', type: 'account' }] } });
      if (query.includes('createPost')) {
        if (x.i.channelId === 'tt' && fallar) return r({ data: { createPost: { __typename: 'X', message: 'rechazado' } } });
        assert.equal(o.headers.Authorization.endsWith('segunda'), x.i.channelId === 'yt', 'clave de otra cuenta');
        pedidos.push(x.i); const id = 'p' + pedidos.length; (posts[x.i.channelId] ||= []).push({ id, status: 'scheduled', dueAt: x.i.dueAt }); return r({ data: { createPost: { post: { id } } } });
      }
      if (query.includes('deletePost')) return r({ data: { deletePost: { __typename: 'DeletePostSuccess' } } });
      return r({ data: { posts: { edges: (posts[x.c[0]] || []).map((node) => ({ node })), pageInfo: {} } } });
    };
    await acciones.guardarClave('buffer', 'clave-prueba');
    await js(`(async () => { claves.buffers = ['buffer']; await traerCanales(); confirmar = async () => true; ir('cuentas'); })()`);
    assert.deepEqual(await js('G.canales.map((c) => c.service)'), ['instagram', 'tiktok']);
    await js(`(async () => { D.destinos = ['ig', 'tt']; G.avisoTelefono = { ig: true }; const r = D.reels[0]; r.estado = 'elegido'; r.fecha = new Date(Date.now() + 864e5).toISOString(); ir('calendario'); await programar([r]); })()`);
    assert.deepEqual(await js('[D.reels[0].estado, D.reels[0].envios.ig.estado, D.reels[0].envios.tt.estado]'), ['error', 'programado', 'error']);
    assert.equal(pedidos[0].schedulingType, 'notification');
    fallar = false;
    // se cambia de cuenta: el reel de la otra se envía igual y la nueva empieza vacía
    await js(`(async () => { const otra = Datos.nuevaCuenta('otra', { nombre: 'Otra' }); G.cuentas.push(otra); const r = D.reels[0]; usarCuenta('otra'); await reintentar(r); })()`);
    assert.deepEqual(await js('[D.nombre, D.reels.length, D.videos.length, G.cuentas[0].reels[0].estado, G.cuentas[0].reels[0].error === undefined]'), ['Otra', 0, 0, 'programado', true]);
    assert.deepEqual(pedidos.map((x) => x.channelId), ['ig', 'tt']);
    for (const v of ['videos', 'canciones', 'crear', 'subtitulos', 'calendario', 'ideas', 'cuentas']) assert.equal(await js(`ir('${v}'); /undefined|NaN|\bnull\b/.test(document.body.innerText)`), false, 'texto basura en ' + v);
    // segunda cuenta de Buffer: usa su propia clave, no admite repetidas y se puede quitar
    assert.match(await js(`conectarBuffer('clave-repetida').then(() => '', (e) => e.message)`), /ya está conectada/);
    await js(`(async () => { await conectarBuffer('segunda'); const r = G.cuentas[0].reels[1]; usarCuenta(G.cuentas[0].id); r.estado = 'elegido'; r.destinos = ['yt', 'tt']; r.fecha = new Date(Date.now() + 9e7).toISOString(); await programar([r]); ir('cuentas'); })()`);
    assert.deepEqual(await js(`[D.reels[1].estado, G.canales.map((c) => c.id).join(), document.querySelectorAll('main .item .ok').length]`), ['programado', 'ig,tt,yt', 2]);
    assert.equal(pedidos.find((p) => p.channelId === 'yt').metadata.youtube.type, 'short');
    assert.equal((await acciones.leer()).claves.buffers.length, 2);
    assert.match(await js(`quitarBuffer(claves.buffers[1]).then(() => '', (e) => e.message)`), /Cancélalos/);
    await js(`(async () => { for (const c of G.cuentas) for (const r of c.reels) for (const e of Object.values(r.envios || {})) e.estado = 'publicado'; await quitarBuffer(claves.buffers[1]); })()`);
    assert.deepEqual(await js('G.canales.map((c) => c.id)'), ['ig', 'tt']); assert.equal((await acciones.leer()).claves.buffers.length, 1);
    global.fetch = real;
    await js('guardar()');
    assert.equal((await acciones.leer()).datos.cuentas.length, 2); assert.ok(fs.existsSync(path.join(tmp, 'estudio', 'datos-antes-de-2.0.json')));
    await acciones.guardarClave('gemini', 'clave-prueba');
    assert.ok((await acciones.leer()).claves.gemini, 'la clave no se pudo guardar cifrada');
    console.log('RECORRIDO OK'); codigo = 0;
  } catch (e) { console.log('RECORRIDO FALLO', e.stack); }
  app.exit(codigo);
};
