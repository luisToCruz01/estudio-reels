const test = require('node:test'), assert = require('node:assert'), fs = require('node:fs'), os = require('node:os'), path = require('node:path');
const { migrar, estadoDe, sumarMetricas } = require('../src/lib/datos'), { ajustar, largo } = require('../src/lib/redes');
const { palabras, agrupar } = require('../src/lib/subtitulos'), { transcribir } = require('../src/lib/whisper'), { enTramos } = require('../src/lib/texto');
let n = 0; const id = () => 'id' + ++n;

test('los datos de la versión 1 pasan a la primera cuenta sin perder nada', () => {
  const viejo = { videos: [{ id: 'v' }], textos: [{ id: 't' }], captions: [], hashtags: '#a', ideas: [{ id: 'i' }], fuentesPropias: [{ id: 'f' }], perfil: 'yo', favFuentes: ['Inter'],
    canal: { id: 'c', name: 'ella', service: 'instagram' }, cancion: { id: '9', title: 'Tema' }, audioPropio: { id: 'a', nombre: 'mi tema', dur: 100, desde: 40 },
    reels: [{ id: 'r1', estado: 'programado', bufferId: 'b1' }, { id: 'r2', estado: 'propuesto', audio: { id: 'a', desde: 5 } }, { id: 'r3', estado: 'elegido' }] };
  const g = migrar(structuredClone(viejo), id), c = g.cuentas[0];
  assert.equal(g.activa, c.id); assert.equal(c.nombre, '@ella'); assert.equal(c.perfil, 'yo'); assert.deepEqual(c.favFuentes, ['Inter']); assert.equal(g.fuentesPropias.length, 1);
  assert.deepEqual(c.canciones[0].audio, { id: 'a', dur: 100 }); assert.equal(c.canciones[0].desde, 40); assert.equal(c.canciones[0].instagram.id, '9');
  assert.ok(c.reels.every((r) => r.cancionId === c.canciones[0].id)); assert.equal(c.reels[0].envios.c.postId, 'b1'); assert.equal(c.reels[2].envios, undefined);
  assert.equal(c.canal, undefined); assert.deepEqual(migrar(structuredClone(g), id), g, 'volver a leerlos no cambia nada');
});
test('empieza con una cuenta vacía', () => { const g = migrar(null, id); assert.equal(g.cuentas.length, 1); assert.deepEqual(g.cuentas[0].videos, []); });
test('el estado del reel resume el de cada red', () => {
  const e = (...l) => estadoDe(Object.fromEntries(l.map((x, i) => [i, typeof x === 'string' ? { estado: x } : x])));
  assert.equal(e(), null); assert.equal(e('publicado', 'programado'), 'programado'); assert.equal(e('publicado', 'publicado'), 'publicado');
  assert.equal(e('programado', 'error'), 'error'); assert.equal(e('error', 'error'), 'elegido'); assert.equal(e({ estado: 'error', postId: 'x' }), 'error'); assert.equal(e('error', 'revisar'), 'revisar');
});
test('suma los resultados de las redes', () => {
  assert.deepEqual(sumarMetricas({ a: { metricas: { views: 10, reactions: 1, averageTimeWatched: 3 } }, b: { metricas: { views: 90, likes: 4, averageTimeWatched: 8 } }, c: {} }),
    { views: 100, reactions: 5, comments: 0, shares: 0, saves: 0, averageTimeWatched: 8 });
  assert.equal(sumarMetricas({ a: {} }), undefined);
});
test('acorta el caption sin pasarse ni partir palabras', () => {
  const t = 'Primera frase. ' + 'palabra '.repeat(100);
  assert.equal(ajustar('corto', 'twitter'), 'corto'); assert.ok(largo(ajustar(t, 'twitter')) <= 280); assert.match(ajustar(t, 'twitter'), /palabra…$/);
  assert.equal(ajustar('a'.repeat(200) + '.\n\n' + 'b'.repeat(200), 'bluesky'), 'a'.repeat(200) + '.');
  assert.ok(largo(ajustar('😀'.repeat(400), 'twitter')) <= 280);
});
const w = (word, start, end) => ({ word, start, end });
test('los subtítulos recuperan signos, cortan en pausas y no se enciman', () => {
  const p = palabras({ text: '¿Cómo estás? Muy bien, gracias.', words: [w('Cómo', 0, 0.3), w('estás', 0.3, 0.7), w('Muy', 0.9, 1.1), w('bien', 1.1, 1.4), w('gracias', 3, 3.5)] });
  assert.deepEqual(p.map((x) => x.t), ['¿Cómo', 'estás?', 'Muy', 'bien,', 'gracias.']);
  const g = agrupar(p);
  assert.deepEqual(g.map((x) => x.t), ['¿Cómo estás?', 'Muy bien,', 'gracias.']);
  assert.equal(g[0].hasta, 0.9); assert.equal(g[1].hasta, 1.65);
  assert.equal(agrupar(p, 1).length, 5);
  assert.deepEqual(palabras({ segments: [{ text: ' uno dos', start: 1, end: 3 }] }).map((x) => x.t), ['uno', 'dos']);
});
test('los tramos cubren todo el video, con huecos vacíos', () => {
  const c = (t, desde, hasta) => ({ t, desde, hasta });
  const t = enTramos([c('a', 1, 2), c('b', 1.5, 3), c('c', 9, 12)], 0.5, 10);
  assert.deepEqual(t.map((x) => [x.desde, x.hasta, x.cajas.map((k) => k.t).join('')]), [[0.5, 1, ''], [1, 1.5, 'a'], [1.5, 2, 'ab'], [2, 3, 'b'], [3, 9, ''], [9, 10, 'c']]);
});
test('Whisper recibe el audio con horario por palabra y prueba otro modelo si falla', async () => {
  const f = path.join(os.tmpdir(), 'x-voz.mp3'); fs.writeFileSync(f, 'abc'); const modelos = [];
  const r = await transcribir('k', f, 'es', async (u, o) => {
    modelos.push(o.body.get('model')); assert.deepEqual(o.body.getAll('timestamp_granularities[]'), ['word', 'segment']); assert.equal(o.body.get('language'), 'es');
    return modelos.length === 1 ? { status: 503, ok: false } : { status: 200, ok: true, json: async () => ({ text: 'hola' }) };
  });
  assert.equal(r.text, 'hola'); assert.equal(modelos.length, 2);
  await assert.rejects(transcribir('k', f, '', async () => ({ status: 401, ok: false })), /no aceptó la clave/);
  await assert.rejects(transcribir('k', f, '', async () => ({ status: 429, ok: false })), /límite gratis/);
  fs.unlinkSync(f);
});
