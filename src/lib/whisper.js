// Transcripción con Whisper en Groq (cuenta gratis). Solo se envía el audio, nunca el video.
const fs = require('node:fs/promises');
const URL_WHISPER = 'https://api.groq.com/openai/v1/audio/transcriptions';
const MODELOS = ['whisper-large-v3', 'whisper-large-v3-turbo'];

async function transcribir(clave, archivo, idioma, pedir = fetch) {
  const audio = await fs.readFile(archivo);
  if (audio.length > 25 * 1024 * 1024) throw new Error('El audio es demasiado largo para la cuenta gratis de Whisper. Usa un video más corto.');
  let ultimo = '';
  for (const model of MODELOS) {
    const f = new FormData();
    f.append('file', new Blob([audio], { type: 'audio/mpeg' }), 'voz.mp3');
    f.append('model', model); f.append('response_format', 'verbose_json'); f.append('temperature', '0');
    f.append('timestamp_granularities[]', 'word'); f.append('timestamp_granularities[]', 'segment');
    if (idioma) f.append('language', idioma);
    let r;
    try { r = await pedir(URL_WHISPER, { method: 'POST', signal: AbortSignal.timeout(180000), headers: { Authorization: `Bearer ${clave}` }, body: f }); }
    catch { ultimo = 'no respondió. Revisa tu internet'; continue; }
    if (r.status === 401 || r.status === 403) throw new Error('Groq no aceptó la clave de Whisper. Revísala en Cuentas.');
    if (!r.ok) { ultimo = r.status === 429 ? 'llegaste al límite gratis por ahora. Son unas 2 horas de audio al día' : `error ${r.status}`; continue; }
    try { return await r.json(); } catch { ultimo = 'la respuesta llegó incompleta'; }
  }
  throw new Error(`Whisper no pudo ahora: ${ultimo}. Intenta en unos minutos.`);
}
module.exports = { transcribir };
