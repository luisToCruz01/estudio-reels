// Acomoda y dibuja los textos sobre un lienzo de 1080x1920. La vista previa y el
// video final usan este mismo código, así que lo que se ve es lo que se publica.
(function (raiz) {
  const AN = 1080, AL = 1920;
  const cruza = (a, b) => a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;
  const aPx = (z) => ({ x: z.x * AN, y: z.y * AL, w: z.w * AN, h: z.h * AL });

  function poner(ctx, fuente, tam) {
    ctx.font = `${tam}px "${fuente.id}", "Apple Color Emoji", "Segoe UI Emoji", sans-serif`;
    ctx.letterSpacing = `${(fuente.espacio || 0) * tam}px`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'alphabetic';
  }

  function partir(ctx, t, max) {
    const lineas = [];
    for (const parrafo of t.split('\n')) {
      let linea = '';
      for (const p of parrafo.trim().split(/\s+/)) {
        if (ctx.measureText(p).width > max) return null; // una palabra sola no cabe
        const prueba = linea ? linea + ' ' + p : p;
        if (ctx.measureText(prueba).width <= max) linea = prueba; else { lineas.push(linea); linea = p; }
      }
      if (linea) lineas.push(linea);
    }
    return lineas;
  }

  function medir(ctx, cajas, fuente, tam, ancho) {
    poner(ctx, fuente, tam);
    const padX = tam * 0.34, padY = tam * 0.2, alto = tam * 1.12, hueco = tam * 0.5;
    let y = 0, w = 0;
    const bloques = [];
    for (const c of cajas) {
      const lineas = partir(ctx, c.t, ancho - padX * 2);
      if (!lineas || !lineas.length) return null;
      const anchos = lineas.map((l) => ctx.measureText(l).width + padX * 2);
      const h = lineas.length * alto + padY * 2;
      bloques.push({ y, h, t: c.t, aparte: !!c.aparte, ancho, desde: c.desde || 0 });
      w = Math.max(w, ...anchos);
      y += h + hueco;
    }
    return { bloques, w, h: y - hueco, tam, padY, alto };
  }

  // Busca el tamaño más grande que cabe en una zona permitida sin tocar las prohibidas.
  function acomodarGrupo(ctx, cajas, fuente, zonas, maxTam, evitar) {
    const no = [...(zonas.no || []).map(aPx), ...evitar];
    for (let tam = Math.round(maxTam * (fuente.escala || 1)); tam >= 34; tam -= 3) {
      for (const z of (zonas.ok || []).map(aPx)) {
        const m = medir(ctx, cajas, fuente, tam, z.w);
        if (!m || m.h > z.h) continue;
        const cx = [z.x + z.w / 2, z.x + m.w / 2, z.x + z.w - m.w / 2];
        const libre = z.h - m.h;
        // primero centrado en la zona, luego hacia arriba y abajo
        for (const f of [0.5, 0.35, 0.65, 0.2, 0.8, 0, 1]) for (const c of cx) {
          const r = { x: c - m.w / 2, y: z.y + libre * f, w: m.w, h: m.h };
          if (!no.some((n) => cruza(r, n))) return { ...m, cx: c, y: r.y, rect: r };
        }
      }
    }
    return null;
  }

  /** Devuelve los grupos ya ubicados, o null si el texto no cabe. */
  function acomodar(ctx, texto, fuente, zonas) {
    const cajas = texto.cajas.filter((c) => c.t.trim());
    const juntas = cajas.filter((c) => !c.aparte), aparte = cajas.filter((c) => c.aparte);
    const grupos = [], ocupados = [];
    for (const [lista, max] of [[juntas, 67], [aparte, 46]]) {
      if (!lista.length) continue;
      const g = acomodarGrupo(ctx, lista, fuente, zonas, max, ocupados);
      if (!g) return null;
      grupos.push(g);
      ocupados.push({ x: g.rect.x - 20, y: g.rect.y - 40, w: g.rect.w + 40, h: g.rect.h + 80 });
    }
    return grupos.length ? grupos : null;
  }

  // Colores de un fondo del catálogo en el formato de una caja editable.
  function estiloDe(fondo) {
    const m = /^rgba\((\d+),(\d+),(\d+),([\d.]+)\)$/.exec(fondo.caja || '');
    const hex = m ? '#' + m.slice(1, 4).map((n) => (+n).toString(16).padStart(2, '0')).join('') : fondo.caja;
    return { color: fondo.texto, caja: hex || null, cajaOp: m ? +m[4] : 1, sombra: !!fondo.sombra, contorno: fondo.contorno || null };
  }
  const BASE = { alinea: 'center', rot: 0, op: 1, radio: 0.2, inter: 1.12, grosor: 0.14, mayus: false, desde: 0, hasta: null };

  /** Convierte el acomodo automático en cajas sueltas: x, y es el centro de cada una. */
  function deGrupos(grupos, fuente, fondo) {
    return grupos.flatMap((g) => g.bloques.map((b) => ({
      ...BASE, ...estiloDe(fondo), t: b.t, aparte: b.aparte, x: g.cx, y: g.y + b.y + b.h / 2, tam: g.tam, ancho: b.ancho,
      fuente: fuente.id, espacio: fuente.espacio || 0, desde: b.desde,
    })));
  }

  // Igual que partir, pero si una palabra no cabe la corta en letras.
  function partirSiempre(ctx, t, max) {
    return t.split('\n').flatMap((p) => {
      if (!p.trim()) return [''];
      const l = partir(ctx, p, max);
      if (l) return l;
      const lineas = ['']; let n = 0;
      for (const letra of new Intl.Segmenter('es').segment(p.trim())) {
        if (lineas[n] && ctx.measureText(lineas[n] + letra.segment).width > max) lineas[++n] = '';
        lineas[n] += letra.segment;
      }
      return lineas;
    });
  }

  function medirCaja(ctx, c) {
    poner(ctx, { id: c.fuente, espacio: c.espacio }, c.tam);
    const padX = c.tam * 0.34, padY = c.tam * 0.2, alto = c.tam * c.inter;
    const lineas = partirSiempre(ctx, c.mayus ? c.t.toLocaleUpperCase('es') : c.t, Math.max(c.tam * 0.5, c.ancho - padX * 2));
    const anchos = lineas.map((l) => (l ? ctx.measureText(l).width + padX * 2 : 0));
    // una línea vacía en medio no debe partir la caja
    anchos.forEach((a, i) => { if (!a) anchos[i] = Math.max(anchos[i - 1] || 0, padX * 4); });
    return { lineas, anchos, padX, padY, alto, w: Math.max(...anchos), h: lineas.length * alto + padY * 2 };
  }

  const lado = (alinea, w, an) => (alinea === 'left' ? -w / 2 : alinea === 'right' ? w / 2 - an : -an / 2);

  // Silueta de las líneas pegadas, con esquinas redondas hacia afuera y hacia adentro.
  function silueta(ctx, m, alinea, radio) {
    const w = m.anchos.slice(), y = -m.h / 2, junta = alinea === 'center' ? 4 : 2;
    for (let pasada = 0; pasada < w.length; pasada++)
      for (let i = 1; i < w.length; i++)
        if (w[i] !== w[i - 1] && Math.abs(w[i] - w[i - 1]) < Math.max(radio * junta, 2)) w[i] = w[i - 1] = Math.max(w[i], w[i - 1]);
    const tramos = [];
    w.forEach((an, i) => {
      const a = y + (i ? m.padY + i * m.alto : 0), b = y + (i === w.length - 1 ? m.padY * 2 : m.padY) + (i + 1) * m.alto;
      const u = tramos[tramos.length - 1];
      if (u && u.an === an) u.b = b; else tramos.push({ an, a, b });
    });
    // la línea más ancha manda en el borde entre dos
    for (let i = 1; i < tramos.length; i++) {
      const corte = tramos[i].an > tramos[i - 1].an ? tramos[i].a - m.padY : tramos[i].a + m.padY;
      tramos[i].a = tramos[i - 1].b = corte;
    }
    const izq = (t) => lado(alinea, m.w, t.an), p = [];
    for (const t of tramos) p.push([izq(t) + t.an, t.a], [izq(t) + t.an, t.b]);
    for (const t of tramos.slice().reverse()) p.push([izq(t), t.b], [izq(t), t.a]);
    const inicio = izq(tramos[0]) + tramos[0].an / 2;
    ctx.beginPath();
    ctx.moveTo(inicio, tramos[0].a);
    for (let i = 0; i < p.length; i++) {
      const s = p[(i + 1) % p.length], q = p[i];
      ctx.arcTo(q[0], q[1], i === p.length - 1 ? inicio : s[0], s[1], radio);
    }
    ctx.closePath();
  }

  const visible = (c, t) => c.desde <= t && (c.hasta === null || t < c.hasta);

  function dibujarCaja(ctx, c) {
    if (!c.t.trim()) return;
    const m = medirCaja(ctx, c);
    ctx.save();
    ctx.translate(c.x, c.y);
    ctx.rotate((c.rot * Math.PI) / 180);
    if (c.caja) {
      silueta(ctx, m, c.alinea, Math.min(c.radio * c.tam, m.alto / 2));
      ctx.globalAlpha = c.op * c.cajaOp; ctx.fillStyle = c.caja; ctx.fill();
    }
    ctx.globalAlpha = c.op;
    ctx.fillStyle = c.color;
    const f = ctx.measureText('Hxg'), asc = f.fontBoundingBoxAscent, desc = f.fontBoundingBoxDescent;
    if (c.sombra) { ctx.shadowColor = 'rgba(0,0,0,.9)'; ctx.shadowBlur = c.tam * 0.3; ctx.shadowOffsetY = c.tam * 0.05; }
    m.lineas.forEach((l, i) => {
      const base = -m.h / 2 + m.padY + i * m.alto + (m.alto + asc - desc) / 2;
      const x = lado(c.alinea, m.w, m.anchos[i]) + m.anchos[i] / 2;
      if (c.contorno) { ctx.strokeStyle = c.contorno; ctx.lineWidth = c.tam * c.grosor; ctx.lineJoin = 'round'; ctx.strokeText(l, x, base); }
      ctx.fillText(l, x, base);
      if (c.sombra) ctx.fillText(l, x, base);
    });
    ctx.restore();
  }

  /** Dibuja las cajas visibles en el segundo t (o todas, sin t). */
  function dibujarCajas(ctx, cajas, t) {
    for (const c of cajas) if (t === undefined || visible(c, t)) dibujarCaja(ctx, c);
  }
  const dibujar = (ctx, grupos, fuente, fondo) => dibujarCajas(ctx, deGrupos(grupos, fuente, fondo));

  /** Agrupa cajas seguidas con el mismo horario: cada grupo será una imagen sobre el video. */
  function enCapas(cajas) {
    const capas = [];
    for (const c of cajas.filter((x) => x.t.trim())) {
      const u = capas[capas.length - 1];
      if (u && u.desde === c.desde && u.hasta === c.hasta) u.cajas.push(c); else capas.push({ desde: c.desde, hasta: c.hasta, cajas: [c] });
    }
    return capas;
  }

  /** Para muchos textos seguidos (subtítulos): qué se ve en cada tramo, sin huecos ni encimados. */
  function enTramos(cajas, inicio, fin) {
    const l = cajas.filter((c) => c.t.trim());
    const cortes = [...new Set([inicio, fin, ...l.flatMap((c) => [c.desde, c.hasta ?? fin])].filter((t) => t >= inicio && t <= fin))].sort((a, b) => a - b);
    const tramos = [];
    for (let i = 0; i < cortes.length - 1; i++) {
      const visibles = l.filter((c) => visible(c, cortes[i])), u = tramos[tramos.length - 1];
      if (u && u.cajas.length === visibles.length && u.cajas.every((c, k) => c === visibles[k])) u.hasta = cortes[i + 1];
      else tramos.push({ desde: cortes[i], hasta: cortes[i + 1], cajas: visibles });
    }
    return tramos;
  }

  const api = { AN, AL, BASE, acomodar, dibujar, deGrupos, dibujarCajas, medirCaja, estiloDe, enCapas, enTramos, visible, cruza };
  if (typeof module !== 'undefined') module.exports = api; else raiz.Texto = api;
})(this);
