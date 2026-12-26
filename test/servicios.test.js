const test = require('node:test'), assert = require('node:assert'), fs = require('node:fs'), os = require('node:os'), path = require('node:path');
const { crear } = require('../src/lib/buffer'), ia = require('../src/lib/ia');
const canal = { id: 'c1', type: 'business', organizacion: 'o1' };
const cancion = { id: '99', title: 'Mi canción', duration: 180000, type: 'music', displayArtist: 'Artista' };
const resp = (d, status = 200) => ({ status, ok: status < 400, json: async () => d, text: async () => JSON.stringify(d) });

test('arma un reel automático con la canción de Instagram', () => {
  const e = crear('k').entrada({ canal, assetId: 'a1', caption: 'hola', fecha: '2099-01-01T00:00:00.000Z', cancion });
  assert.equal(e.schedulingType, 'automatic'); assert.equal(e.mode, 'customScheduled');
  assert.equal(e.metadata.instagram.audio.audioId, '99'); assert.equal(e.metadata.instagram.audio.audioVolume, 100);
  assert.deepEqual(e.assets, [{ video: { id: 'a1' } }]);
});
test('con audio propio, la canción de Instagram no se oye pero queda enlazada', () => {
  const a = crear('k').entrada({ canal, assetId: 'a1', cancion, audioPropio: true }).metadata.instagram.audio;
  assert.equal(a.audioId, '99'); assert.equal(a.audioVolume, 1); assert.equal(a.videoVolume, 100);
});
test('un perfil personal se programa como aviso y sin canción', () => {
  const e = crear('k').entrada({ canal: { ...canal, type: 'profile' }, assetId: 'a', cancion });
  assert.equal(e.schedulingType, 'notification'); assert.equal(e.metadata.instagram.audio, undefined);
});
test('sube el archivo con los encabezados que pide Buffer', async () => {
  const f = path.join(os.tmpdir(), 'x-reel.mp4'); fs.writeFileSync(f, 'abc'); let visto;
  const id = await crear('k', async (u, o) => { visto = { u, o }; return resp({ id: 'as1' }, 201); }).subir(f, 'org');
  fs.unlinkSync(f);
  assert.equal(id, 'as1'); assert.equal(visto.o.headers['Upload-Length'], '3');
  assert.match(visto.o.headers['Upload-Metadata'], /filename \S+,organizationId b3Jn/);
});
test('si la red falla al crear la publicación, queda como dudoso', async () => {
  const b = crear('k', async () => { throw new Error('corte'); });
  await assert.rejects(b.programar({ canal, assetId: 'a' }), (e) => e.dudoso === true);
  await assert.rejects(b.canales(), (e) => e.dudoso === false);
});
test('un rechazo de Buffer muestra su mensaje y no es dudoso', async () => {
  const b = crear('k', async () => resp({ data: { createPost: { __typename: 'LimitReachedError', message: 'límite' } } }));
  await assert.rejects(b.programar({ canal, assetId: 'a' }), (e) => /límite/.test(e.message) && !e.dudoso);
});
test('detecta cuando Instagram no está conectado por Facebook', async () => {
  const b = crear('k', async () => resp({ data: { searchInstagramAudioCatalog: { __typename: 'ChannelRefreshRequired', message: '' } } }));
  assert.equal((await b.buscarCancion('c1', 'x')).facebook, false);
});

const datosIA = (n) => {
  const textos = Array.from({ length: n }, (_, i) => ({ id: 't' + i, cajas: [{ t: 'frase ' + i }] }));
  return { textos, captions: [], tema: 'ex', cantidad: 3, ideas: [{ texto: 'cursi', voto: -1, motivo: 'suena falso' }],
    reels: textos.map((t, i) => ({ textoId: t.id, estado: 'publicado', metricas: { views: 100 + i } })) };
};
test('la IA usa gustos siempre y métricas solo con 20 videos', () => {
  const pocos = ia.armarPedido(datosIA(5)), muchos = ia.armarPedido(datosIA(20));
  assert.match(pocos, /suena falso/); assert.match(pocos, /Le gustaron o los publicó/);
  assert.doesNotMatch(pocos, /mejor funcionaron/); assert.match(muchos, /mejor funcionaron[^•]*• frase 19/);
});
test('prueba el siguiente modelo si uno falla', async () => {
  let n = 0;
  const r = await ia.sugerir('k', datosIA(1), async () => (++n === 1 ? resp({}, 503)
    : resp({ choices: [{ message: { content: '```json\n{"ideas":[{"texto":"a","caption":"b"}]}\n```' } }] })));
  assert.equal(n, 2); assert.equal(r.ideas[0].texto, 'a');
});
