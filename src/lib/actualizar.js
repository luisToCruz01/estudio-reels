// Actualización desde las versiones publicadas en GitHub. El actualizador normal de
// Electron exige una firma de pago de Apple, así que aquí se reemplaza la app completa.
const fs = require('node:fs/promises'), path = require('node:path'), { createHash } = require('node:crypto');
const { execFile, spawn } = require('node:child_process'), { promisify } = require('node:util');
const correr = promisify(execFile);
const API = 'https://api.github.com/repos/luisToCruz01/estudio-reels/releases/latest';
const ORIGEN = 'https://github.com/luisToCruz01/estudio-reels/releases/download/';

// > 0 si a es más nueva que b
function comparar(a, b) {
  const [x, y] = [a, b].map((v) => v.replace(/^v/, '').split('.').map(Number));
  for (let i = 0; i < 3; i++) if ((x[i] || 0) !== (y[i] || 0)) return (x[i] || 0) - (y[i] || 0);
  return 0;
}

async function buscar(actual, arq, pedir = fetch) {
  let r;
  try { r = await pedir(API, { headers: { Accept: 'application/vnd.github+json', 'User-Agent': 'estudio-reels' }, signal: AbortSignal.timeout(20000) }); } catch { throw new Error('No se pudo buscar la actualización. Revisa tu internet.'); }
  if (!r.ok) throw new Error('GitHub no respondió bien. Intenta en unos minutos.');
  const j = await r.json(), version = String(j.tag_name).replace(/^v/, '');
  if (!/^\d+\.\d+\.\d+$/.test(version)) throw new Error('La versión publicada no se reconoce.');
  if (comparar(version, actual) <= 0) return { hay: false, version };
  const a = j.assets.find((x) => x.name === `Estudio-Reels-${arq}.dmg`);
  if (!a || !/^sha256:[0-9a-f]{64}$/.test(a.digest || '') || !a.browser_download_url.startsWith(ORIGEN)) throw new Error('La versión nueva todavía no está completa. Intenta más tarde.');
  return { hay: true, version, notas: String(j.body || '').split('\n\n')[0].slice(0, 400), url: a.browser_download_url, bytes: a.size, sha: a.digest.slice(7) };
}

async function descargar(nueva, destino, alAvanzar = () => {}, pedir = fetch) {
  const f = await fs.open(destino, 'w'), hash = createHash('sha256');
  let n = 0;
  try {
    const r = await pedir(nueva.url, { signal: AbortSignal.timeout(30 * 6e4) });
    if (!r.ok) throw new Error('descarga');
    for await (const t of r.body) { await f.write(t); hash.update(t); n += t.length; alAvanzar(n / nueva.bytes); }
  } catch { throw new Error('Se cortó la descarga. Intenta otra vez.'); } finally { await f.close(); }
  if (hash.digest('hex') !== nueva.sha) { await fs.rm(destino, { force: true }); throw new Error('La descarga llegó dañada. Intenta otra vez.'); }
}

// Saca la app del instalador y comprueba que es la esperada. No toca la app instalada.
async function preparar(dmg, carpeta, version) {
  const montaje = path.join(carpeta, 'montaje'), nueva = path.join(carpeta, 'nueva.app');
  await fs.rm(nueva, { recursive: true, force: true });
  await fs.mkdir(montaje, { recursive: true });
  await correr('hdiutil', ['attach', dmg, '-nobrowse', '-readonly', '-noautoopen', '-mountpoint', montaje]);
  try { await correr('ditto', [path.join(montaje, 'Estudio Reels.app'), nueva]); } finally { await correr('hdiutil', ['detach', montaje, '-force']).catch(() => {}); }
  await correr('codesign', ['--verify', '--deep', '--strict', nueva]);
  const dato = async (k) => (await correr('plutil', ['-extract', k, 'raw', path.join(nueva, 'Contents', 'Info.plist')])).stdout.trim();
  if (await dato('CFBundleIdentifier') !== 'com.estudioreels.app' || await dato('CFBundleShortVersionString') !== version) throw new Error('El instalador no corresponde a esta app.');
  return nueva;
}

// Espera a que la app cierre, la cambia y la abre. Si algo falla deja la anterior
// y abre el instalador para arrastrarla a mano.
const GUION = `#!/bin/sh
PID="$1"; NUEVA="$2"; ACTUAL="$3"; ANTERIOR="$4"; DMG="$5"
i=0
while kill -0 "$PID" 2>/dev/null; do
  i=$((i+1)); [ $i -gt 300 ] && exit 1
  sleep 0.2
done
rm -rf "$ANTERIOR"
if mv "$ACTUAL" "$ANTERIOR"; then
  if mv "$NUEVA" "$ACTUAL"; then
    open "$ACTUAL"
    rm -f "$DMG"
    exit 0
  fi
  rm -rf "$ACTUAL"
  mv "$ANTERIOR" "$ACTUAL"
fi
open "$DMG"
`;
async function cambiar({ pid, nueva, actual, dmg, carpeta }) {
  const guion = path.join(carpeta, 'cambiar.sh');
  await fs.writeFile(guion, GUION, { mode: 0o755 });
  const p = spawn('/bin/sh', [guion, String(pid), nueva, actual, path.join(carpeta, 'anterior.app'), dmg], { detached: true, stdio: 'ignore', cwd: carpeta });
  await new Promise((ok, mal) => { p.once('spawn', ok); p.once('error', mal); });
  p.unref();
}
module.exports = { comparar, buscar, descargar, preparar, cambiar };
