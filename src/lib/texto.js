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
      bloques.push({ y, h, lineas, anchos, desde: c.desde || 0 });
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

  // Silueta de las líneas pegadas, con esquinas redondas hacia afuera y hacia adentro.
  function silueta(ctx, cx, y, anchos, alto, padY, radio) {
    const w = anchos.slice();
    for (let pasada = 0; pasada < w.length; pasada++)
      for (let i = 1; i < w.length; i++)
        if (w[i] !== w[i - 1] && Math.abs(w[i] - w[i - 1]) < radio * 4) w[i] = w[i - 1] = Math.max(w[i], w[i - 1]);
    const tramos = [];
    w.forEach((an, i) => {
      const a = y + (i ? padY + i * alto : 0), b = y + (i === w.length - 1 ? padY * 2 : padY) + (i + 1) * alto;
      const u = tramos[tramos.length - 1];
      if (u && u.an === an) u.b = b; else tramos.push({ an, a, b });
    });
    // la caja más ancha manda en el borde entre dos líneas
    for (let i = 1; i < tramos.length; i++) {
      const corte = tramos[i].an > tramos[i - 1].an ? tramos[i].a - padY : tramos[i].a + padY;
      tramos[i].a = tramos[i - 1].b = corte;
    }
    const p = [];
    for (const t of tramos) p.push([cx + t.an / 2, t.a], [cx + t.an / 2, t.b]);
    for (const t of tramos.slice().reverse()) p.push([cx - t.an / 2, t.b], [cx - t.an / 2, t.a]);
    ctx.beginPath();
    ctx.moveTo(cx, tramos[0].a);
    for (let i = 0; i < p.length; i++) {
      const s = p[(i + 1) % p.length], q = p[i];
      ctx.arcTo(q[0], q[1], i === p.length - 1 ? cx : s[0], s[1], radio);
    }
    ctx.closePath();
  }

  /** Dibuja lo visible en el segundo `t`. Con soloDesde dibuja solo esa capa. */
  function dibujar(ctx, grupos, fuente, fondo, { t = Infinity, soloDesde = null } = {}) {
    for (const g of grupos) {
      for (const b of g.bloques) {
        if (soloDesde !== null ? b.desde !== soloDesde : b.desde > t) continue;
        ctx.save();
        poner(ctx, fuente, g.tam);
        const y = g.y + b.y;
        if (fondo.caja) {
          silueta(ctx, g.cx, y, b.anchos, g.alto, g.padY, g.tam * 0.2);
          ctx.fillStyle = fondo.caja; ctx.fill();
        }
        ctx.fillStyle = fondo.texto;
        if (fondo.sombra) { ctx.shadowColor = 'rgba(0,0,0,.9)'; ctx.shadowBlur = g.tam * 0.3; ctx.shadowOffsetY = g.tam * 0.05; }
        b.lineas.forEach((l, i) => {
          const m = ctx.measureText('Hxg');
          const asc = m.fontBoundingBoxAscent, desc = m.fontBoundingBoxDescent;
          const base = y + g.padY + i * g.alto + (g.alto + asc - desc) / 2;
          if (fondo.contorno) { ctx.strokeStyle = fondo.contorno; ctx.lineWidth = g.tam * 0.14; ctx.lineJoin = 'round'; ctx.strokeText(l, g.cx, base); }
          ctx.fillText(l, g.cx, base);
          if (fondo.sombra) ctx.fillText(l, g.cx, base);
        });
        ctx.restore();
      }
    }
  }

  const api = { AN, AL, acomodar, dibujar, cruza };
  if (typeof module !== 'undefined') module.exports = api; else raiz.Texto = api;
})(this);
