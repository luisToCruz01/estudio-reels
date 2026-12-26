const test = require('node:test'), assert = require('node:assert'), fs = require('node:fs'), os = require('node:os'), path = require('node:path'), { createHash } = require('node:crypto');
const { comparar, buscar, descargar } = require('../src/lib/actualizar');
const datos = Buffer.from('contenido'), sha = createHash('sha256').update(datos).digest('hex');
const release = (extra = {}) => ({ tag_name: 'v1.10.0', body: 'Novedad.\n\nResto', assets: [{ name: 'Estudio-Reels-arm64.dmg', size: datos.length, digest: 'sha256:' + sha, browser_download_url: 'https://github.com/luisToCruz01/estudio-reels/releases/download/v1.10.0/Estudio-Reels-arm64.dmg', ...extra }] });
const con = (j) => async () => new Response(JSON.stringify(j));
test('compara versiones por número, no por letra', () => {
  assert.ok(comparar('1.10.0', '1.9.9') > 0); assert.equal(comparar('v1.2.0', '1.2.0'), 0); assert.ok(comparar('1.1.9', '1.2.0') < 0);
});
test('encuentra la versión nueva de su procesador', async () => {
  const r = await buscar('1.2.0', 'arm64', con(release())); assert.ok(r.hay); assert.equal(r.version, '1.10.0'); assert.equal(r.notas, 'Novedad.');
  assert.equal((await buscar('1.10.0', 'arm64', con(release()))).hay, false);
  await assert.rejects(buscar('1.2.0', 'x64', con(release())), /completa/);
});
test('rechaza un archivo sin huella o de otro sitio', async () => {
  await assert.rejects(buscar('1.2.0', 'arm64', con(release({ digest: null }))), /completa/);
  await assert.rejects(buscar('1.2.0', 'arm64', con(release({ browser_download_url: 'https://otro.com/x.dmg' }))), /completa/);
});
test('guarda la descarga buena y borra la dañada', async () => {
  const f = path.join(os.tmpdir(), 'er-prueba.dmg'), n = { url: 'x', bytes: datos.length, sha };
  await descargar(n, f, undefined, async () => new Response(datos)); assert.deepEqual(fs.readFileSync(f), datos);
  await assert.rejects(descargar(n, f, undefined, async () => new Response('otro')), /dañada/); assert.ok(!fs.existsSync(f));
});
