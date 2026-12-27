const test = require('node:test'), assert = require('node:assert');
const { sortear, armarCaption, repartirFechas } = require('../src/lib/sorteo');
const lista = (n, p, extra = {}) => Array.from({ length: n }, (_, i) => ({ id: p + i, ...extra }));
const base = () => ({
  videos: lista(10, 'v'),
  textos: lista(20, 't').map((t, i) => ({ ...t, tema: i % 2 ? 'ex' : 'Navidad', cajas: [{ t: 'x' }] })),
  captions: [{ id: 'c0', tema: 'ex' }, { id: 'c1', tema: 'navidad' }, { id: 'c2', tema: 'navidad' }],
  fuentes: ['A', 'B'], fondos: ['1', '2', '3'], cantidad: 40,
});

test('hace 40 sin repetir pareja, con tema correcto y fondos espaciados', () => {
  const o = base(); const { reels, avisos } = sortear(o);
  assert.equal(reels.length, 40); assert.deepEqual(avisos, []);
  assert.equal(new Set(reels.map((r) => r.videoId + r.textoId)).size, 40);
  reels.forEach((r, i) => {
    const t = o.textos.find((x) => x.id === r.textoId), c = o.captions.find((x) => x.id === r.captionId);
    assert.equal(t.tema.toLowerCase(), c.tema.toLowerCase());
    for (let k = 1; k <= 3 && i - k >= 0; k++) assert.notEqual(r.videoId, reels[i - k].videoId);
    if (i) { assert.notEqual(r.textoId, reels[i - 1].textoId); assert.notEqual(r.fuente, reels[i - 1].fuente); assert.notEqual(r.fondo, reels[i - 1].fondo); }
  });
  for (const v of o.videos) assert.ok(Math.abs(reels.filter((r) => r.videoId === v.id).length - 4) <= 1, 'reparto disparejo');
});
test('respeta lo ya creado y avisa cuando se acaban las parejas', () => {
  const o = { ...base(), videos: lista(2, 'v'), textos: base().textos.slice(0, 2), cantidad: 10 };
  o.previos = [{ videoId: 'v0', textoId: 't0' }];
  const { reels, avisos } = sortear(o);
  assert.equal(reels.length, 3); assert.match(avisos[0], /3 de 10/);
  assert.ok(!reels.some((r) => r.videoId === 'v0' && r.textoId === 't0'));
});
test('avisa si un tema no tiene caption y usa "general" si existe', () => {
  const o = { ...base(), captions: [{ id: 'c', tema: 'ex' }], cantidad: 5 };
  const r = sortear(o); assert.match(r.avisos[0], /Navidad/);
  assert.ok(r.reels.every((x) => Number(x.textoId.slice(1)) % 2 === 1));
  assert.deepEqual(sortear({ ...o, captions: [{ id: 'g', tema: 'General' }] }).avisos, []);
});
test('salta lo que no cabe', () => {
  const r = sortear({ ...base(), cabe: (v) => v !== 'v0', cantidad: 30 });
  assert.equal(r.reels.length, 30); assert.ok(!r.reels.some((x) => x.videoId === 'v0'));
});
test('videos y canciones respetan el tema del texto', () => {
  const o = { ...base(), cantidad: 60 };
  o.videos = [{ id: 'nav', temas: ['navidad'] }, { id: 'ex', temas: ['Ex'] }, { id: 'libre' }, { id: 'libre2', temas: [] }];
  o.canciones = [{ id: 'm1', temas: ['EX'] }, { id: 'm2', temas: ['ex', 'otro'] }, { id: 'm3', temas: [] }];
  const { reels } = sortear(o); assert.ok(reels.length >= 50);
  for (const r of reels) {
    const tema = o.textos.find((t) => t.id === r.textoId).tema;
    assert.notEqual(r.videoId, tema === 'ex' ? 'nav' : 'ex');
    assert.ok(tema === 'ex' ? ['m1', 'm2'].includes(r.cancionId) : r.cancionId === 'm3');
  }
  const n = (k) => reels.filter((r) => r.cancionId === k).length; assert.ok(Math.abs(n('m1') - n('m2')) <= 1);
});
test('avisa si un tema no tiene video o canción', () => {
  const r = sortear({ ...base(), videos: [{ id: 'v', temas: ['ex'] }], canciones: [{ id: 'm', temas: ['Navidad'] }], cantidad: 3 });
  assert.match(r.avisos[0], /sin un video.*Navidad/); assert.match(r.avisos[1], /sin una canción.*ex/);
  assert.equal(r.reels.length, 3); assert.ok(r.reels.every((x) => x.cancionId === undefined));
});
test('funciona sin nada y con un solo video', () => {
  assert.equal(sortear({ ...base(), videos: [] }).reels.length, 0);
  assert.equal(sortear({ ...base(), videos: lista(1, 'v'), cantidad: 5 }).reels.length, 5);
});
test('arma el caption con la frase y los hashtags', () => {
  const t = { cajas: [{ t: '- Hola' }, { t: '- Adiós' }, { t: 'abajo', aparte: true }] };
  assert.equal(armarCaption({ cuerpo: '{texto}\n\nCuerpo' }, t, '#a #b'), 'Hola\nAdiós\n\nCuerpo\n\n#a #b');
});
test('reparte fechas sin chocar', () => {
  const a = repartirFechas(3, '2099-01-01', 2, '18:30');
  assert.equal(new Date(a[1]) - new Date(a[0]), 2 * 864e5);
  const b = repartirFechas(3, '2099-01-01', 2, '18:30', [a[1]]);
  assert.ok(!b.includes(a[1])); assert.equal(b.length, 3);
});
