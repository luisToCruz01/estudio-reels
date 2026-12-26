// Sorteo de reels: código puro, sin IA. Reparte videos, textos, captions, fuentes
// y fondos lo más parejo posible, sin repetir nunca la misma pareja video + texto.
(function (raiz) {
  const norm = (t) => (t || '').trim().toLowerCase();
  const GENERAL = 'general';

  function captionsPara(texto, captions) {
    const mismo = captions.filter((c) => norm(c.tema) === norm(texto.tema));
    return mismo.length ? mismo : captions.filter((c) => norm(c.tema) === GENERAL);
  }

  // elige al azar entre los de menor puntaje
  function menor(lista, puntaje, azar) {
    let mejor = Infinity, grupo = [];
    for (const x of lista) {
      const p = puntaje(x);
      if (p < mejor) { mejor = p; grupo = [x]; } else if (p === mejor) grupo.push(x);
    }
    return grupo[Math.floor(azar() * grupo.length)];
  }

  function contar(lista, clave) {
    const m = new Map();
    for (const x of lista) m.set(x[clave], (m.get(x[clave]) || 0) + 1);
    return m;
  }

  /**
   * @param {object} o videos, textos, captions, fuentes[], fondos[], previos[], cantidad,
   *                   cabe(videoId, texto, fuente) opcional, azar opcional
   * @returns {{reels: object[], avisos: string[]}}
   */
  function sortear(o) {
    const azar = o.azar || Math.random;
    const cabe = o.cabe || (() => true);
    const previos = o.previos || [];
    const avisos = [];
    const sinCaption = o.textos.filter((t) => !captionsPara(t, o.captions).length);
    if (sinCaption.length) {
      const temas = [...new Set(sinCaption.map((t) => t.tema || 'sin tema'))].join(', ');
      avisos.push(`Hay textos sin caption de su tema (${temas}). Agrega uno de ese tema o uno "general".`);
    }
    const textos = o.textos.filter((t) => !sinCaption.includes(t));
    const usadas = new Set(previos.map((r) => r.videoId + '|' + r.textoId));
    const nV = contar(previos, 'videoId'), nT = contar(previos, 'textoId'), nC = contar(previos, 'captionId');
    const nF = contar(previos, 'fuente'), nB = contar(previos, 'fondo');
    const mas = (m, k) => m.set(k, (m.get(k) || 0) + 1);
    const reels = [];
    let noCabe = 0;
    const separar = Math.min(3, o.videos.length - 1);
    const recientes = previos.slice(-separar).map((r) => r.videoId);
    let ultimo = previos[previos.length - 1] || {};

    while (reels.length < o.cantidad) {
      const parejas = [];
      for (const v of o.videos) for (const t of textos) if (!usadas.has(v.id + '|' + t.id)) parejas.push({ v, t });
      if (!parejas.length) break;
      const cerca = separar > 0 ? recientes.slice(-separar) : [];
      const { v, t } = menor(parejas, (p) =>
        (cerca.includes(p.v.id) ? 1000 : 0) + (p.t.id === ultimo.textoId ? 500 : 0) + (nV.get(p.v.id) || 0) * 3 + (nT.get(p.t.id) || 0) * 4, azar);
      usadas.add(v.id + '|' + t.id);
      const rota = (lista, cuenta, previo) => menor(lista, (x) => (cuenta.get(x) || 0) + (x === previo && lista.length > 1 ? 1000 : 0), azar);
      let fuente = rota(o.fuentes, nF, ultimo.fuente);
      if (!cabe(v.id, t, fuente)) {
        const otra = o.fuentes.find((f) => cabe(v.id, t, f));
        if (!otra) { noCabe++; continue; }
        fuente = otra;
      }
      const c = menor(captionsPara(t, o.captions), (x) => nC.get(x.id) || 0, azar);
      const reel = { videoId: v.id, textoId: t.id, captionId: c.id, fuente, fondo: rota(o.fondos, nB, ultimo.fondo) };
      mas(nV, v.id); mas(nT, t.id); mas(nC, c.id); mas(nF, reel.fuente); mas(nB, reel.fondo);
      recientes.push(v.id); reels.push(reel); ultimo = reel;
    }
    if (noCabe) avisos.push(`${noCabe} combinaciones se saltaron porque el texto no cabe en las zonas permitidas.`);
    if (reels.length < o.cantidad) avisos.push(`Salieron ${reels.length} de ${o.cantidad}: no quedan más parejas de video y texto sin repetir.`);
    return { reels, avisos };
  }

  function armarCaption(caption, texto, hashtags) {
    const frase = (texto?.cajas || []).filter((c) => !c.aparte).map((c) => c.t.replace(/^\s*-\s*/, '').trim()).join('\n');
    const cuerpo = (caption?.cuerpo || '').replaceAll('{texto}', frase).trim();
    return [cuerpo, (hashtags || '').trim()].filter(Boolean).join('\n\n');
  }

  // Reparte fechas: desde un día, cada N días, a una hora (hora local de la computadora).
  function repartirFechas(cantidad, desde, cadaDias, hora, ocupadas = []) {
    const [h, m] = hora.split(':').map(Number);
    const [a, me, d] = desde.split('-').map(Number);
    const tomadas = new Set(ocupadas.map((x) => new Date(x).getTime()));
    const fechas = [];
    for (let i = 0; fechas.length < cantidad && i < 5000; i++) {
      const f = new Date(a, me - 1, d + i * cadaDias, h, m);
      if (!tomadas.has(f.getTime()) && f.getTime() > Date.now()) fechas.push(f.toISOString());
    }
    return fechas;
  }

  const api = { sortear, armarCaption, repartirFechas, captionsPara };
  if (typeof module !== 'undefined') module.exports = api; else raiz.Sorteo = api;
})(this);
