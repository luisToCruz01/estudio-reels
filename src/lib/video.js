// Todo lo que se hace con ffmpeg.
const { spawn } = require('node:child_process');
const fs = require('node:fs/promises');
const { sep } = require('node:path');
const FF = require('ffmpeg-static').replace('app.asar' + sep, 'app.asar.unpacked' + sep);
const activos = new Set();

function correr(args, { alAvanzar, total } = {}) {
  return new Promise((ok, mal) => {
    const p = spawn(FF, ['-hide_banner', '-nostdin', '-y', ...args]);
    activos.add(p);
    let log = '';
    p.stderr.on('data', (d) => {
      log = (log + d).slice(-12000);
      const m = /time=(\d+):(\d+):([\d.]+)/.exec(String(d));
      if (m && total && alAvanzar) alAvanzar(Math.min(1, (m[1] * 3600 + m[2] * 60 + +m[3]) / total));
    });
    p.on('error', (e) => { activos.delete(p); mal(e); });
    p.on('close', (c) => {
      activos.delete(p);
      if (c === 0) ok(); else mal(new Error('El video no se pudo procesar. ' + log.trim().split('\n').slice(-3).join(' ').slice(0, 300)));
    });
  });
}

async function info(archivo) {
  const texto = await new Promise((ok) => {
    const p = spawn(FF, ['-hide_banner', '-nostdin', '-i', archivo]);
    let t = '';
    p.stderr.on('data', (x) => (t += x)); p.on('close', () => ok(t)); p.on('error', () => ok(''));
  });
  const d = /Duration: (\d+):(\d+):([\d.]+)/.exec(texto);
  return {
    video: /Stream .*Video:/.test(texto), audio: /Stream .*Audio:/.test(texto),
    hdr: /arib-std-b67|smpte2084/.test(texto), dur: d ? d[1] * 3600 + d[2] * 60 + +d[3] : 0,
  };
}

// Copia normalizada: 1080x1920, 30 cuadros, H.264, colores normales aunque venga en HDR del iPhone.
async function importar(origen, destino, miniatura, alAvanzar) {
  const i = await info(origen);
  if (!i.video || !i.dur) throw new Error('Ese archivo no es un video que se pueda leer.');
  const hdr = i.hdr ? 'zscale=t=linear:npl=203,format=gbrpf32le,zscale=p=bt709,tonemap=hable:desat=0,zscale=t=bt709:m=bt709:r=tv,' : '';
  await correr(['-i', origen, '-map', '0:v:0', '-map', '0:a:0?', '-vf',
    `${hdr}scale=1080:1920:force_original_aspect_ratio=increase,crop=1080:1920,setsar=1,fps=30,format=yuv420p`,
    '-c:v', 'libx264', '-preset', 'veryfast', '-crf', '16', '-c:a', 'aac', '-b:a', '192k', '-ar', '48000', '-movflags', '+faststart', destino],
  { alAvanzar, total: i.dur });
  await correr(['-ss', String(Math.min(1, i.dur / 2)), '-i', destino, '-frames:v', '1', '-vf', 'scale=360:-2', miniatura]);
  return { dur: (await info(destino)).dur, audio: i.audio };
}

// Guarda una copia del audio y el dibujo de su onda para elegir el fragmento.
async function importarAudio(origen, destino, onda) {
  const i = await info(origen);
  if (!i.audio || !i.dur) throw new Error('Ese archivo no tiene un audio que se pueda leer.');
  await correr(['-i', origen, '-map', '0:a:0', '-vn', '-c:a', 'aac', '-b:a', '256k', '-ar', '48000', '-ac', '2', '-movflags', '+faststart', destino]);
  await correr(['-i', destino, '-filter_complex', 'showwavespic=s=1200x140:colors=#08707f|#08707f:split_channels=0', '-frames:v', '1', onda]);
  return { dur: (await info(destino)).dur };
}

// Solo la voz, liviana, para enviarla a transcribir.
const extraerVoz = (origen, destino) => correr(['-i', origen, '-map', '0:a:0', '-vn', '-ac', '1', '-ar', '16000', '-c:a', 'libmp3lame', '-b:a', '48k', destino]);

// Instagram acepta hasta 300 MB y 25 Mbps
const tope = (dur) => Math.round(Math.min(16000, (270 * 8 * 1024) / Math.max(1, dur)));

// capas: [{ desde, png }] ya dibujadas a 1080x1920. musica: { archivo, desde, volumen } opcional
// subs: archivo con la lista de imágenes de los subtítulos y cuánto dura cada una (una sola entrada para todos)
async function crear({ base, capas, subs, salida, sonido, dur, inicio = 0, audio, musica, alAvanzar }) {
  const args = ['-ss', String(Math.max(0, Number(inicio) || 0)), '-i', base];
  for (const c of capas) args.push('-i', c.png);
  if (subs) args.push('-f', 'concat', '-safe', '0', '-i', subs);
  const nAudio = capas.length + (subs ? 2 : 1);
  const usaAudio = sonido && audio;
  if (musica) args.push('-ss', String(Math.max(0, Number(musica.desde) || 0)), '-i', musica.archivo);
  else if (!usaAudio) args.push('-f', 'lavfi', '-i', 'anullsrc=r=48000:cl=stereo');
  let f = '', previo = '0:v';
  capas.forEach((c, i) => {
    const a = Number(c.desde) || 0, b = c.hasta === null || c.hasta === undefined ? 1e6 : Number(c.hasta);
    f += `[${previo}][${i + 1}:v]overlay=0:0:enable='gte(t,${a})*lt(t,${b})'[v${i}];`;
    previo = `v${i}`;
  });
  if (subs) { f += `[${capas.length + 1}:v]format=rgba[s];[${previo}][s]overlay=0:0:eof_action=repeat[vs];`; previo = 'vs'; }
  f += `[${previo}]format=yuv420p[v]`;
  let pista = usaAudio ? '0:a:0' : `${nAudio}:a`;
  if (musica) {
    // entrada y salida suaves para que el corte no suene a golpe
    f += `;[${nAudio}:a]aresample=48000,volume=${musica.volumen ?? 1},apad,atrim=0:${dur},afade=t=in:d=0.05,afade=t=out:st=${Math.max(0, dur - 0.4)}:d=0.4[m]`;
    if (usaAudio) f += ';[0:a:0][m]amix=inputs=2:duration=longest:normalize=0,alimiter=limit=0.95[a]';
    pista = usaAudio ? '[a]' : '[m]';
  }
  const tmp = salida + '.parcial.mp4';
  await correr([...args, '-filter_complex', f, '-map', '[v]', '-map', pista, '-t', String(dur),
    '-c:v', 'libx264', '-preset', 'fast', '-crf', '18', '-maxrate', `${tope(dur)}k`, '-bufsize', `${tope(dur) * 2}k`,
    '-profile:v', 'high', '-c:a', 'aac', '-b:a', '128k', '-movflags', '+faststart', tmp], { alAvanzar, total: dur });
  await fs.rename(tmp, salida);
  return salida;
}
module.exports = { importar, importarAudio, extraerVoz, crear, info, detener: () => activos.forEach((p) => p.kill()) };
