// Forma de los datos guardados. Cada cuenta tiene lo suyo (videos, textos, canciones, reels,
// ideas y perfil). Los canales de Buffer y las fuentes propias son comunes a todas.
(function (raiz) {
  const CUENTA = {
    nombre: 'Mi cuenta', videos: [], textos: [], captions: [], canciones: [], hashtags: '', reels: [], ideas: [],
    favFuentes: ['LibreCaslonCondensed'], favFondos: ['blanco'], destinos: [], sonido: false, perfil: '',
  };
  const RAIZ = { v: 2, cuentas: [], activa: null, canales: [], fuentesPropias: [], tableros: {}, avisoTelefono: {} };
  const nuevaCuenta = (id, extra = {}) => ({ ...structuredClone(CUENTA), id, ...extra });

  /** Lee los datos de cualquier versión. Los de la 1.x pasan a ser la primera cuenta. */
  function migrar(datos, id) {
    if (datos?.cuentas?.length) {
      const g = { ...structuredClone(RAIZ), ...datos, cuentas: datos.cuentas.map((c) => ({ ...structuredClone(CUENTA), ...c })) };
      if (!g.cuentas.some((c) => c.id === g.activa)) g.activa = g.cuentas[0].id;
      return g;
    }
    const { canal, cancion, audioPropio, fuentesPropias = [], ...resto } = datos || {};
    const c = nuevaCuenta(id(), resto);
    if (canal) { c.nombre = '@' + canal.name; c.destinos = [canal.id]; }
    if (audioPropio || cancion) {
      c.canciones = [{ id: id(), nombre: audioPropio?.nombre || cancion.title, temas: [], desde: audioPropio?.desde || 0,
        audio: audioPropio ? { id: audioPropio.id, dur: audioPropio.dur } : null, instagram: cancion || null }];
    }
    for (const r of c.reels) {
      if (c.canciones[0] && r.cancionId === undefined) r.cancionId = c.canciones[0].id;
      if (canal && !r.envios && ['cola', 'enviando', 'programado', 'publicado', 'revisar', 'error'].includes(r.estado)) {
        r.destinos = [canal.id];
        r.envios = { [canal.id]: { estado: r.estado, postId: r.bufferId, error: r.error, enlace: r.enlace, metricas: r.metricas } };
      }
      delete r.bufferId;
    }
    return { ...structuredClone(RAIZ), cuentas: [c], activa: c.id, canales: canal ? [canal] : [], fuentesPropias };
  }

  /** Estado general de un reel según lo que pasó en cada red. */
  function estadoDe(envios) {
    const l = Object.values(envios || {}).map((e) => e.estado);
    if (!l.length) return null;
    for (const e of ['enviando', 'revisar']) if (l.includes(e)) return e;
    // si falló en todas antes de llegar a Buffer, vuelve a estar sin enviar
    if (l.includes('error')) return Object.values(envios).every((e) => e.estado === 'error' && !e.postId) ? 'elegido' : 'error';
    for (const e of ['cola', 'programado']) if (l.includes(e)) return e;
    return 'publicado';
  }

  /** Suma los resultados de todas las redes. El tiempo visto es el de la red con más vistas. */
  function sumarMetricas(envios) {
    const l = Object.values(envios || {}).map((e) => e.metricas).filter(Boolean);
    if (!l.length) return undefined;
    const total = {};
    for (const k of ['views', 'reactions', 'comments', 'shares', 'saves']) total[k] = l.reduce((a, m) => a + (m[k] || (k === 'reactions' && m.likes) || 0), 0);
    total.averageTimeWatched = l.reduce((a, m) => ((m.views || 0) > (a.views || 0) ? m : a), l[0]).averageTimeWatched || 0;
    return total;
  }

  const api = { CUENTA, nuevaCuenta, migrar, estadoDe, sumarMetricas };
  if (typeof module !== 'undefined') module.exports = api; else raiz.Datos = api;
})(this);
