// Solo Mac, después de empaquetar: instala una versión vieja, la abre y la actualiza con el .dmg recién creado.
const { execFileSync: x, spawn } = require('node:child_process'), fs = require('node:fs'), path = require('node:path'), os = require('node:os'), assert = require('node:assert');
const { preparar, cambiar } = require('../src/lib/actualizar'), { version } = require('../package.json');
const pausa = (ms) => new Promise((r) => setTimeout(r, ms));
(async () => {
  const dmg0 = path.resolve('dist', fs.readdirSync('dist').find((f) => f.endsWith('.dmg')));
  const t = fs.mkdtempSync(path.join(os.homedir(), 'prueba-')), actual = path.join(t, 'Estudio Reels.app'), carpeta = path.join(t, 'act'), dmg = path.join(carpeta, 'nueva.dmg');
  const plist = path.join(actual, 'Contents', 'Info.plist'), ver = () => x('plutil', ['-extract', 'CFBundleShortVersionString', 'raw', plist]).toString().trim();
  const vivos = () => { try { return x('pgrep', ['-f', actual + '/Contents/MacOS/']).toString().trim().split('\n').map(Number); } catch { return []; } };
  const vieja = async () => {
    fs.rmSync(actual, { recursive: true, force: true }); fs.mkdirSync(carpeta, { recursive: true }); fs.copyFileSync(dmg0, dmg);
    x('ditto', [await preparar(dmg, carpeta, version), actual]);
    x('plutil', ['-replace', 'CFBundleShortVersionString', '-string', '0.0.1', plist]); x('codesign', ['--force', '--deep', '--sign', '-', actual]);
    assert.equal(ver(), '0.0.1');
  };
  await vieja();
  const p = spawn(path.join(actual, 'Contents/MacOS/Estudio Reels'), { stdio: 'ignore' }); await pausa(6000);
  assert.equal(p.exitCode, null, 'la app vieja no abrió');
  await assert.rejects(preparar(dmg, carpeta, '9.9.9'), /no corresponde/);
  await cambiar({ pid: p.pid, nueva: await preparar(dmg, carpeta, version), actual, dmg, carpeta });
  await pausa(1500); assert.equal(ver(), '0.0.1', 'no debe cambiarla mientras está abierta');
  p.kill();
  for (let i = 0; i < 60 && !(ver() === version && vivos().length); i++) await pausa(500);
  assert.equal(ver(), version); await pausa(4000); assert.ok(vivos().length && !vivos().includes(p.pid), 'la app nueva no se abrió');
  x('codesign', ['--verify', '--deep', '--strict', actual]); vivos().forEach((n) => { try { process.kill(n); } catch {} });
  await pausa(2000);
  // si no se puede poner la nueva, la anterior sigue en su sitio
  await vieja(); await cambiar({ pid: 999999, nueva: path.join(t, 'no-existe.app'), actual, dmg, carpeta });
  await pausa(4000); assert.equal(ver(), '0.0.1', 'se perdió la app anterior');
  console.log('ACTUALIZACION OK'); process.exit(0);
})().catch((e) => { console.error(e); process.exit(1); });
