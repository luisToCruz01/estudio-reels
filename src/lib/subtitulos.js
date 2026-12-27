// De las palabras que oyó Whisper a subtítulos con su horario.
(function (raiz) {
  const limpiar = (t) => t.toLowerCase().normalize('NFD').replace(/[^\p{L}\p{N}]/gu, '');

  /** Palabras con horario. Recupera los signos y mayúsculas del texto completo cuando coinciden. */
  function palabras({ words, segments, text }) {
    if (!words?.length) { // sin horario por palabra: se reparte cada frase según su largo
      return (segments || []).flatMap((s) => {
        const l = s.text.trim().split(/\s+/).filter(Boolean), total = l.reduce((a, p) => a + p.length + 1, 0);
        let t = s.start;
        return l.map((p) => { const d = ((s.end - s.start) * (p.length + 1)) / total; const r = { t: p, a: t, b: t + d }; t += d; return r; });
      });
    }
    const fichas = (text || '').trim().split(/\s+/); let i = 0;
    return words.filter((w) => w.word.trim()).map((w) => {
      let t = w.word.trim();
      for (let k = i; k < Math.min(i + 4, fichas.length); k++) if (limpiar(fichas[k]) === limpiar(t) && limpiar(t)) { t = fichas[k]; i = k + 1; break; }
      return { t, a: w.start, b: Math.max(w.end, w.start + 0.05) };
    });
  }

  /** Junta palabras en subtítulos. max: palabras por subtítulo, o 0 para frases cortas. */
  function agrupar(lista, max = 0) {
    const grupos = [];
    for (const p of lista) {
      const g = grupos[grupos.length - 1], previa = g?.[g.length - 1];
      const corta = !g || p.a - previa.b > 0.7 || /[.?!…]["»”]?$/.test(previa.t)
        || (max ? g.length >= max : [...g, p].map((x) => x.t).join(' ').length > 28);
      if (corta) grupos.push([p]); else g.push(p);
    }
    return grupos.map((g, i) => {
      const fin = g[g.length - 1].b, sig = grupos[i + 1]?.[0].a ?? Infinity;
      // si la pausa es corta se queda en pantalla hasta el siguiente, para que no parpadee
      return { t: g.map((x) => x.t).join(' '), desde: g[0].a, hasta: Math.max(g[0].a + 0.1, sig - fin < 0.5 ? sig : fin + 0.25) };
    });
  }

  const api = { palabras, agrupar };
  if (typeof module !== 'undefined') module.exports = api; else raiz.Subtitulos = api;
})(this);
