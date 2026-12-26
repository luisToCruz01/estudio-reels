// Único paso con IA: sugerir textos y captions con Gemini.
const URL_IA = 'https://generativelanguage.googleapis.com/v1beta/openai/chat/completions';
const MODELOS = ['gemini-3.5-flash-lite', 'gemini-2.5-flash', 'gemini-3.1-flash-lite'];
const MINIMO_METRICAS = 20;

const frase = (t) => t.cajas.map((c) => c.t).join(' / ');

function puntuar(m) {
  // compartidos y guardados pesan más que un "me gusta"
  return (m.views || 0) + 20 * (m.shares || 0) + 15 * (m.saves || 0) + 5 * (m.comments || 0) + 2 * (m.reactions || 0) + 10 * (m.averageTimeWatched || 0);
}

function armarPedido({ perfil, tema, cantidad, textos, captions, ideas, reels }) {
  const publicados = new Set(reels.filter((r) => r.estado === 'publicado').map((r) => r.textoId));
  const conMotivo = (i) => i.texto + (i.motivo ? ` (motivo: ${i.motivo})` : '');
  const gustan = [...ideas.filter((i) => i.voto === 1).map(conMotivo), ...textos.filter((t) => publicados.has(t.id)).map(frase)];
  const noGustan = ideas.filter((i) => i.voto === -1).map(conMotivo);
  const medidos = reels.filter((r) => r.metricas && r.metricas.views > 0)
    .map((r) => ({ t: textos.find((t) => t.id === r.textoId), m: r.metricas })).filter((x) => x.t)
    .sort((a, b) => puntuar(b.m) - puntuar(a.m));
  const linea = (x) => `${frase(x.t)} [vistas ${x.m.views || 0}, compartidos ${x.m.shares || 0}, guardados ${x.m.saves || 0}, segundos vistos ${Math.round(x.m.averageTimeWatched || 0)}]`;
  const bloque = (titulo, l) => (l.length ? `\n${titulo}:\n${l.map((x) => '• ' + x).join('\n')}\n` : '');
  const usarMetricas = medidos.length >= MINIMO_METRICAS;
  return [
    'Escribes textos para reels de Instagram en español. Cada idea tiene un texto corto que va sobre el video y un caption que lo desarrolla.',
    perfil ? `\nSobre la creadora y su público:\n${perfil}\n` : '',
    bloque('Textos que ya usa (imita su voz, no los repitas)', textos.slice(-25).map(frase)),
    bloque('Ejemplos de sus captions', captions.slice(-4).map((c) => c.cuerpo.slice(0, 900))),
    bloque('Le gustaron o los publicó', gustan.slice(-25)),
    bloque('No le gustaron (evita ese estilo)', noGustan.slice(-25)),
    usarMetricas ? bloque('Los que mejor funcionaron (dales mucho peso)', medidos.slice(0, 6).map(linea)) : '',
    usarMetricas ? bloque('Los que peor funcionaron', medidos.slice(-4).map(linea)) : '',
    `\nPropón ${cantidad} ideas nuevas y distintas entre sí${tema ? ` sobre el tema "${tema}"` : ''}.`,
    'Reglas: el texto tiene máximo 20 palabras. Si es un diálogo, separa cada voz con un salto de línea y empieza cada una con "- ". El caption repite la frase al inicio, usa párrafos cortos y no lleva hashtags. No inventes datos ni prometas resultados.',
    'Responde solo JSON: {"ideas":[{"texto":"","caption":"","tema":"","por_que":"una frase corta"}]}',
  ].join('\n');
}

function leerRespuesta(t) {
  const j = JSON.parse(t.slice(t.indexOf('{'), t.lastIndexOf('}') + 1));
  return j.ideas.filter((i) => typeof i.texto === 'string' && i.texto.trim() && typeof i.caption === 'string')
    .map((i) => ({ texto: i.texto.trim(), caption: i.caption.trim(), tema: String(i.tema || '').trim(), porQue: String(i.por_que || '').trim() }));
}

async function sugerir(clave, datos, pedir = fetch) {
  let ultimo = '';
  for (const model of MODELOS) {
    try {
      const r = await pedir(URL_IA, {
        method: 'POST', signal: AbortSignal.timeout(45000),
        headers: { Authorization: `Bearer ${clave}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({ model, messages: [{ role: 'user', content: armarPedido(datos) }], response_format: { type: 'json_object' } }),
      });
      if (!r.ok) {
        const cuerpo = await r.text();
        if (r.status === 401 || r.status === 403 || (r.status === 400 && /api.?key/i.test(cuerpo))) return { error: 'Gemini no aceptó la clave. Revísala en Cuentas.' };
        ultimo = r.status === 429 ? 'se alcanzó el límite gratis por ahora' : `error ${r.status}`;
        continue;
      }
      const ideas = leerRespuesta((await r.json()).choices[0].message.content);
      if (ideas.length) return { ideas };
      ultimo = 'respuesta vacía';
    } catch { ultimo = 'no respondió a tiempo o llegó incompleto'; }
  }
  return { error: `Gemini no pudo ahora: ${ultimo}. Intenta en unos minutos.` };
}
module.exports = { sugerir, armarPedido, leerRespuesta, MINIMO_METRICAS };
