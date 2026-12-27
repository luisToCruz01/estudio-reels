/* global Texto, h, boton, por, fuentes, fuenteDe, fondoDe, cajasDe, urlVideo, guardar, seguro, avisar, confirmar, pintar, elegirFragmento, desdeDe, cancionDe, volumenDe, cajasSubs, POR_SUB, base, FONDOS, D, id, lienzo, ir, vista:writable */
// Editor visual de un reel. Cada cambio se guarda solo; se puede deshacer y rehacer.
let editor = null, conSonido = true;
const HEX = /^#[0-9a-f]{6}$/i;
const COLORES = ['#ffffff', '#000000', '#f6ead7', '#f7c6d4', '#d3263a', '#6d1a36', '#d9ccf2', '#0a8397', '#ffd84d', '#1e8a4c'];
const limitar = (x, a, b) => Math.min(b, Math.max(a, x));
const redondo = (x, n = 1) => Math.round(x * 10 ** n) / 10 ** n;

function cerrarEditor() { editor?.cerrar(); editor = null; }

function abrirEditor(reel) {
  const v = por('videos', reel.videoId);
  if (!v) return avisar('El video de fondo ya no está.', true);
  const original = reel.diseno ? structuredClone(reel.diseno) : null;
  const inicial = () => {
    const cajas = reel.diseno ? structuredClone(reel.diseno.cajas) : cajasDe(reel)
      // si no cabía solo, se empieza con las cajas apiladas en el centro
      || por('textos', reel.textoId).cajas.map((c, i, l) => nueva({ t: c.t, aparte: !!c.aparte, desde: c.desde || 0, tam: 46, y: 960 + (i - (l.length - 1) / 2) * 260 }));
    return { inicio: reel.diseno?.inicio || 0, fin: reel.diseno?.fin ?? null, cajas: cajas.map((c) => ({ ...c, id: c.id || id() })) };
  };
  function nueva(extra) {
    const f = fuenteDe(reel.fuente);
    return { ...Texto.BASE, ...Texto.estiloDe(fondoDe(reel.fondo)), id: id(), t: 'Escribe aquí', x: 540, y: 960, tam: 67, ancho: 900, fuente: f.id, espacio: f.espacio || 0, ...extra };
  }
  let d = inicial(), sel = null, zonas = false, guias = [], raf = 0;
  const historia = [JSON.stringify(d)]; let paso = 0;
  const actual = () => d.cajas.find((c) => c.id === sel) || null;
  const fin = () => Math.min(v.dur, d.fin ?? v.dur);

  // ---------- guardar, deshacer y rehacer ----------
  // los subtítulos comparten estilo y lugar: lo que cambia en uno cambia en todos
  let juntos = true;
  function igualarSubs() {
    const q = actual();
    if (!juntos || !q?.sub) return;
    const { id: _, t: _t, desde: _d, hasta: _h, ...estilo } = q;
    for (const o of d.cajas) if (o.sub && o !== q) Object.assign(o, estilo);
  }
  function anotar() {
    igualarSubs();
    const s = JSON.stringify(d);
    if (s === historia[paso]) return;
    historia.splice(paso + 1); historia.push(s); if (historia.length > 100) historia.shift();
    paso = historia.length - 1;
    persistir();
  }
  function persistir() {
    reel.diseno = structuredClone(d);
    seguro(guardar)(); botones();
  }
  function saltar(n) {
    if (!historia[paso + n]) return;
    paso += n; d = JSON.parse(historia[paso]); if (!actual()) sel = null;
    persistir(); todo();
  }

  // ---------- lienzo ----------
  const vid = h('video', { src: urlVideo(v.id, 'mp4'), muted: true, playsInline: true, preload: 'auto' });
  const c = h('canvas', { width: 1080, height: 1920 }), x = c.getContext('2d');
  const asas = ['no', 'ne', 'so', 'se', 'o', 'e', 'giro'].map((k) => h('i', { class: 'asa ' + k, 'data-asa': k }));
  const marco = h('div', { class: 'marco', hidden: true }, asas);
  const escenario = h('div', { class: 'escena lienzo' }, vid, c, marco);
  const escala = () => (c.getBoundingClientRect().width || 1) / 1080;

  function dibujar() {
    x.clearRect(0, 0, 1080, 1920);
    if (zonas) for (const [l, col] of [[v.zonas.ok, '30,170,90'], [v.zonas.no, '215,45,45']]) for (const r of l) { x.fillStyle = `rgba(${col},.28)`; x.fillRect(r.x * 1080, r.y * 1920, r.w * 1080, r.h * 1920); }
    if (zonas) { x.fillStyle = 'rgba(0,0,0,.35)'; x.fillRect(0, 1536, 1080, 384); }
    const t = vid.currentTime;
    Texto.dibujarCajas(x, d.cajas, t);
    const s = actual();
    if (s && !Texto.visible(s, t)) { x.save(); x.globalAlpha = 0.35; Texto.dibujarCajas(x, [s]); x.restore(); }
    x.strokeStyle = '#ff3ea5'; x.lineWidth = 3;
    for (const [eje, p] of guias) { x.beginPath(); if (eje === 'x') { x.moveTo(p, 0); x.lineTo(p, 1920); } else { x.moveTo(0, p); x.lineTo(1080, p); } x.stroke(); }
    ponerMarco();
  }
  function ponerMarco() {
    const s = actual(); marco.hidden = !s;
    if (!s) return;
    const m = Texto.medirCaja(lienzo, s), k = escala();
    Object.assign(marco.style, { width: m.w * k + 'px', height: m.h * k + 'px', left: (s.x - m.w / 2) * k + 'px', top: (s.y - m.h / 2) * k + 'px', transform: `rotate(${s.rot}deg)` });
  }
  const punto = (e) => { const r = c.getBoundingClientRect(), k = r.width / 1080; return { x: (e.clientX - r.left) / k, y: (e.clientY - r.top) / k }; };
  function debajo(p) {
    return d.cajas.findLast((q) => {
      if (!Texto.visible(q, vid.currentTime) && q.id !== sel) return false;
      const m = Texto.medirCaja(lienzo, q), a = (-q.rot * Math.PI) / 180, dx = p.x - q.x, dy = p.y - q.y;
      return Math.abs(dx * Math.cos(a) - dy * Math.sin(a)) <= m.w / 2 + 8 && Math.abs(dx * Math.sin(a) + dy * Math.cos(a)) <= m.h / 2 + 8;
    });
  }
  // sigue al puntero hasta soltar
  function arrastrar(e, mover) {
    e.preventDefault();
    const el = e.currentTarget; el.setPointerCapture(e.pointerId);
    el.onpointermove = mover;
    el.onpointerup = el.onpointercancel = () => { el.onpointermove = el.onpointerup = el.onpointercancel = null; guias = []; anotar(); todo(); };
  }
  c.onpointerdown = (e) => {
    raiz.focus({ preventScroll: true });
    const p = punto(e), q = debajo(p);
    if (!q) { sel = null; return todo(); }
    sel = q.id; pausar(); todo();
    const de = { x: q.x, y: q.y };
    arrastrar(e, (ev) => {
      const n = punto(ev), m = Texto.medirCaja(lienzo, q);
      q.x = limitar(de.x + n.x - p.x, 0, 1080); q.y = limitar(de.y + n.y - p.y, 0, 1920);
      guias = [];
      if (!ev.altKey) { // se pega al centro, a los márgenes y a los otros textos (Alt lo evita)
        const ejes = { x: [[540, 0], [60, -m.w / 2], [1020, m.w / 2], ...d.cajas.filter((o) => o !== q).map((o) => [o.x, 0])], y: [[960, 0], ...d.cajas.filter((o) => o !== q).map((o) => [o.y, 0])] };
        for (const eje of ['x', 'y']) for (const [linea, borde] of ejes[eje]) if (Math.abs(q[eje] + borde - linea) < 14) { q[eje] = linea - borde; guias.push([eje, linea]); break; }
      }
      dibujar();
    });
  };
  c.ondblclick = (e) => { if (debajo(punto(e))) enfocarTexto(); };
  asas.forEach((asa) => {
    asa.onpointerdown = (e) => {
      e.stopPropagation(); raiz.focus({ preventScroll: true }); pausar();
      const q = actual(), k = asa.dataset.asa, p = punto(e), de = { ...q }, m0 = Texto.medirCaja(lienzo, q);
      const dist = (n) => Math.hypot(n.x - q.x, n.y - q.y), a = (q.rot * Math.PI) / 180;
      arrastrar(e, (ev) => {
        const n = punto(ev);
        if (k === 'giro') {
          let g = de.rot + ((Math.atan2(n.y - q.y, n.x - q.x) - Math.atan2(p.y - q.y, p.x - q.x)) * 180) / Math.PI;
          g = ((g + 540) % 360) - 180;
          const recto = Math.round(g / 45) * 45;
          q.rot = Math.abs(g - recto) < 4 ? recto : Math.round(g);
        } else if (k === 'o' || k === 'e') { // ancho: el lado contrario se queda quieto
          const s = k === 'e' ? 1 : -1, delta = s * ((n.x - p.x) * Math.cos(a) + (n.y - p.y) * Math.sin(a));
          q.ancho = limitar(m0.w + delta, de.tam * 1.6, 1080);
          const w = q.ancho - m0.w;
          q.x = de.x + (s * w * Math.cos(a)) / 2; q.y = de.y + (s * w * Math.sin(a)) / 2;
        } else { // esquinas: agranda todo
          const f = limitar(dist(n) / Math.max(1, dist(p)), 16 / de.tam, 300 / de.tam);
          q.tam = redondo(de.tam * f); q.ancho = de.ancho * f;
        }
        dibujar(); sincronizarPanel();
      });
    };
  });

  // ---------- reproducción ----------
  // suena lo mismo que llevará el reel: el fragmento de la canción y, si se eligió, el sonido del video
  const cancion = cancionDe(reel), voz = D.sonido || reel.hablado;
  const son = cancion?.audio ? h('audio', { src: `${base}/audios/${cancion.audio.id}.m4a`, preload: 'auto', volume: volumenDe(reel) }) : null;
  const hayAudio = !!son || (voz && v.audio);
  const lugar = () => desdeDe(reel) + Math.max(0, vid.currentTime - d.inicio);
  function sonar() {
    vid.muted = !(conSonido && voz);
    if (!son) return;
    if (vid.paused || !conSonido) return son.pause();
    const t = lugar();
    if (t >= son.duration) return son.pause();
    if (Math.abs(son.currentTime - t) > 0.15) son.currentTime = t;
    if (son.paused) son.play().catch(() => {});
  }
  function cuadro() {
    if (vid.currentTime >= fin() - 0.02 || vid.ended) { vid.currentTime = d.inicio; if (vid.ended) vid.play(); }
    sonar(); dibujar(); aguja(); raf = requestAnimationFrame(cuadro);
  }
  function pausar() { cancelAnimationFrame(raf); vid.pause(); son?.pause(); bPlay.textContent = 'Reproducir'; }
  function reproducir() {
    if (!vid.paused) return pausar();
    if (vid.currentTime < d.inicio || vid.currentTime >= fin() - 0.05) vid.currentTime = d.inicio;
    vid.play(); bPlay.textContent = 'Pausar'; cuadro();
  }
  vid.onseeked = vid.onloadeddata = () => { dibujar(); aguja(); };

  // ---------- línea de tiempo ----------
  const largas = reel.hablado && v.dur > 30, dentro = h('div', { class: 'dentro', style: largas ? `width:${Math.round(v.dur * 26)}px` : '' }), lineas = h('div', { class: 'pistas' }, dentro), palo = h('b', { class: 'palo' }), reloj = h('span', { class: 'suave' });
  const regla = h('input', { type: 'range', min: 0, max: v.dur, step: 0.01, value: 0, 'aria-label': 'Momento del video', oninput: () => { pausar(); vid.currentTime = +regla.value; } });
  function aguja() {
    const t = vid.currentTime; regla.value = t; palo.style.left = (t / v.dur) * 100 + '%';
    if (largas) { const p = (t / v.dur) * dentro.clientWidth; if (p < lineas.scrollLeft || p > lineas.scrollLeft + lineas.clientWidth - 40) lineas.scrollLeft = p - 60; }
    reloj.textContent = `${redondo(Math.max(0, t - d.inicio)).toFixed(1)} de ${redondo(fin() - d.inicio).toFixed(1)} s`;
  }
  function pista(nombre, a, b, clase, alCambiar, alTocar) {
    const barra = h('div', { class: 'tramo ' + clase }, h('i'), h('span', {}, nombre), h('i'));
    const poner = () => { barra.style.left = (a / v.dur) * 100 + '%'; barra.style.width = ((b - a) / v.dur) * 100 + '%'; };
    poner();
    barra.onpointerdown = (e) => {
      const cual = e.target === barra.firstChild ? 'a' : e.target === barra.lastChild ? 'b' : 'todo';
      pausar(); alTocar?.();
      const w = barra.parentNode.getBoundingClientRect().width, x0 = e.clientX, de = [a, b];
      if (cual === 'todo' && clase.includes('video')) return;
      arrastrar(e, (ev) => {
        const dt = ((ev.clientX - x0) / w) * v.dur;
        if (cual === 'a') a = limitar(de[0] + dt, 0, b - 0.5);
        else if (cual === 'b') b = limitar(de[1] + dt, a + 0.5, v.dur);
        else { a = limitar(de[0] + dt, 0, v.dur - (de[1] - de[0])); b = a + de[1] - de[0]; }
        a = redondo(a, 2); b = redondo(b, 2); poner(); alCambiar(a, b);
        vid.currentTime = cual === 'b' ? Math.max(a, b - 0.05) : a;
      });
    };
    return h('div', { class: 'pista' }, barra);
  }
  function pintarPistas() {
    const barra = (q) => pista(q.t.replace(/\s+/g, ' ').slice(0, 60) || 'Texto vacío', Math.min(q.desde, v.dur - 0.1), Math.min(v.dur, q.hasta ?? v.dur), q.id === sel ? 'activa' : '',
      (a, b) => { q.desde = a < 0.05 ? 0 : a; q.hasta = b >= v.dur - 0.05 ? null : b; }, () => { sel = q.id; pintarPanel(); dibujar(); });
    // todos los subtítulos van en una sola pista
    const subs = d.cajas.filter((q) => q.sub).map((q) => barra(q).firstChild);
    dentro.replaceChildren(...[
      pista('Video', d.inicio, fin(), 'video', (a, b) => { d.inicio = a; d.fin = b >= v.dur - 0.05 ? null : b; }),
      subs.length ? h('div', { class: 'pista subs' }, subs) : null, ...d.cajas.filter((q) => !q.sub).map(barra), palo].filter(Boolean));
  }

  // ---------- panel de propiedades ----------
  const panel = h('div', { class: 'props' });
  let refrescos = [];
  const sincronizarPanel = () => refrescos.forEach((f) => f());
  const enfocarTexto = () => { const a = panel.querySelector('textarea'); a?.focus(); a?.select(); };
  function deslizar(nombre, clave, min, max, step, { ver = (n) => n, leer = (n) => n } = {}) {
    const q = actual(), n = h('input', { type: 'number', min, max, step, 'aria-label': nombre + ', valor' }), r = h('input', { type: 'range', min, max, step, 'aria-label': nombre });
    const poner = () => { const q2 = actual(); if (!q2) return; const val = redondo(ver(q2[clave]), step < 1 ? 2 : 0); r.value = val; if (document.activeElement !== n) n.value = val; };
    const cambia = (e) => { if (e.target.value === '') return; q[clave] = leer(limitar(+e.target.value, min, max)); poner(); dibujar(); };
    for (const e of [n, r]) { e.oninput = cambia; e.onchange = () => { anotar(); n.value = r.value; }; }
    refrescos.push(poner); poner();
    return h('div', { class: 'desliza' }, h('span', {}, nombre), r, n);
  }
  function colores(nombre, clave, extra) {
    const q = actual(), cambia = (col, fijo) => { q[clave] = col; dibujar(); if (fijo) { anotar(); pintarPanel(); } };
    return h('div', { class: 'grupo' }, h('strong', {}, nombre), h('div', { class: 'fila colores' }, extra,
      COLORES.map((k) => h('button', { type: 'button', class: 'color', style: `background:${k}`, title: k, 'aria-label': `${nombre} ${k}`, 'aria-pressed': String(q[clave] === k), onclick: () => cambia(k, true) })),
      h('input', { type: 'color', value: HEX.test(q[clave] || '') ? q[clave] : '#ffffff', 'aria-label': `${nombre}, otro color`, title: 'Otro color', oninput: (e) => cambia(e.target.value), onchange: (e) => cambia(e.target.value, true) })));
  }
  const opcion = (texto, activo, f) => boton(texto, () => { f(); anotar(); todo(); }, 'm', { 'aria-pressed': String(!!activo) });
  function mover(q, a) { const i = d.cajas.indexOf(q), j = a === 'frente' ? d.cajas.length - 1 : 0; d.cajas.splice(i, 1); d.cajas.splice(j, 0, q); }
  function duplicar() { const q = actual(); if (!q) return; const n = { ...structuredClone(q), id: id(), sub: undefined, x: limitar(q.x + 40, 0, 1080), y: limitar(q.y + 60, 0, 1920) }; d.cajas.push(n); sel = n.id; anotar(); todo(); }
  function eliminar() { const q = actual(); if (!q) return; d.cajas = d.cajas.filter((o) => o !== q); sel = null; anotar(); todo(); }
  function agregar() { const n = nueva({ desde: 0 }); d.cajas.push(n); sel = n.id; pausar(); anotar(); todo(); enfocarTexto(); }

  const irA = (o) => { pausar(); vid.currentTime = Math.min(o.desde + 0.01, v.dur); };
  function panelSubs() {
    const subs = d.cajas.filter((o) => o.sub).sort((a, b) => a.desde - b.desde);
    if (!subs.length) return h('p', {}, 'Este video no tiene subtítulos. Créalos desde la sección Subtítulos.');
    const cuantas = h('select', { 'aria-label': 'Palabras por subtítulo', onchange: seguro(async (e) => {
      const n = +e.target.value;
      if (!v.palabras?.length || !await confirmar('Se vuelven a dividir a partir de lo que escribió Whisper, y se pierden tus correcciones de texto. El estilo se conserva. ¿Seguir?', 'Dividir otra vez')) return pintarPanel();
      reel.diseno = structuredClone(d);
      d.cajas = [...d.cajas.filter((o) => !o.sub), ...cajasSubs(reel, v.palabras, n)]; sel = null; anotar(); todo();
    }) }, h('option', { value: '', selected: true, disabled: true }, 'Cambiar'), POR_SUB.map(([n, t]) => h('option', { value: n }, t)));
    return h('div', { class: 'grupo' }, h('strong', {}, `Subtítulos (${subs.length})`), h('p', { class: 'suave', style: 'margin:0' }, 'Corrige aquí lo que Whisper oyó mal. "Estilo" cambia letra, color y lugar de todos.'),
      h('div', { class: 'fila' }, boton('Estilo', () => { const o = subs.find((k) => Texto.visible(k, vid.currentTime)) || subs[0]; sel = o.id; if (!Texto.visible(o, vid.currentTime)) irA(o); todo(); }, 'm p'), h('label', { class: 'check' }, 'Dividir en', cuantas)),
      h('div', { class: 'subs-lista' }, subs.map((o) => h('div', { class: 'sub' }, h('button', { type: 'button', class: 'b m', title: 'Ir a este momento', onclick: () => irA(o) }, `${Math.floor(o.desde / 60)}:${(o.desde % 60).toFixed(1).padStart(4, '0')}`),
        h('input', { value: o.t, 'aria-label': 'Subtítulo', onfocus: () => irA(o), oninput: (e) => { o.t = e.target.value; dibujar(); }, onchange: () => { anotar(); pintarPistas(); aguja(); } }),
        h('button', { type: 'button', class: 'b m quitar', title: 'Eliminar', 'aria-label': 'Eliminar subtítulo', onclick: () => { d.cajas = d.cajas.filter((k) => k !== o); anotar(); todo(); } }, '×')))));
  }

  function pintarPanel() {
    const arriba = panel.scrollTop, q = actual(); refrescos = [];
    if (!q) {
      panel.replaceChildren(h('h2', {}, 'Textos'), h('p', { class: 'suave' }, 'Pulsa un texto en el video para cambiarlo. Arrástralo para moverlo.'),
        h('div', { class: 'lista' }, d.cajas.filter((o) => !o.sub).map((o) => h('button', { type: 'button', class: 'b fila-texto', onclick: () => { sel = o.id; pausar(); if (!Texto.visible(o, vid.currentTime)) vid.currentTime = Math.max(o.desde, d.inicio); todo(); } }, o.t.replace(/\s+/g, ' ').slice(0, 70) || 'Texto vacío'))),
        h('div', { class: 'fila', style: 'margin:14px 0 22px' }, boton('Agregar texto', agregar, 'p')),
        reel.hablado ? panelSubs() : h('label', { class: 'check' }, h('input', { type: 'checkbox', checked: zonas, onchange: (e) => { zonas = e.target.checked; dibujar(); } }), 'Ver zonas permitidas y prohibidas'),
        h('h2', {}, 'Otras opciones'), h('div', { class: 'fila' }, cancion?.audio && boton('Audio de este reel', () => { pausar(); elegirFragmento(cancion, reel); }, 'm'),
          !reel.hablado && boton('Volver al diseño automático', seguro(async () => {
            if (!por('textos', reel.textoId)) throw new Error('El texto original ya no está en tu lista.');
            if (!await confirmar('¿Quitar todos los cambios de este editor? Puedes deshacerlo mientras sigas aquí.', 'Volver al automático')) return;
            delete reel.diseno; d = inicial(); sel = null; anotar(); todo();
          }), 'm')),
        h('p', { class: 'suave', style: 'margin-top:22px;font-size:13px' }, 'Atajos: flechas para mover, Supr para eliminar, espacio para reproducir, Ctrl o Cmd con Z para deshacer y con D para duplicar.'));
      return;
    }
    const area = h('textarea', { rows: 3, value: q.t, 'aria-label': 'Texto', oninput: (e) => { q.t = e.target.value; dibujar(); }, onchange: () => { anotar(); pintarPistas(); aguja(); } });
    const favoritas = fuentes().filter((f) => D.favFuentes.includes(f.id)), resto = fuentes().filter((f) => !D.favFuentes.includes(f.id));
    panel.replaceChildren(...[
      h('div', { class: 'fila fin' }, h('h2', { style: 'margin:0' }, 'Texto'), boton('Cerrar', () => { sel = null; todo(); }, 'm')),
      area,
      q.sub && h('label', { class: 'check' }, h('input', { type: 'checkbox', checked: juntos, onchange: (e) => { juntos = e.target.checked; if (juntos) { anotar(); todo(); } } }), 'Cambiar todos los subtítulos a la vez'),
      h('div', { class: 'fila' }, boton('Duplicar', duplicar, 'm'), boton('Eliminar', eliminar, 'm quitar')),
      h('div', { class: 'grupo' }, h('strong', {}, 'Fuente'), h('div', { class: 'fuentes' }, [...favoritas, ...resto].map((f) =>
        h('button', { type: 'button', style: `font-family:"${f.id}"`, title: f.nombre, 'aria-pressed': String(f.id === q.fuente), onclick: () => { q.fuente = f.id; q.espacio = f.espacio || 0; anotar(); todo(); } }, f.nombre)))),
      h('div', { class: 'grupo' }, deslizar('Tamaño', 'tam', 16, 300, 1), deslizar('Ancho', 'ancho', 80, 1080, 1), deslizar('Entre líneas', 'inter', 0.8, 2, 0.02), deslizar('Entre letras', 'espacio', -10, 40, 1, { ver: (n) => n * 100, leer: (n) => n / 100 })),
      h('div', { class: 'grupo fila' }, [['left', 'Izquierda'], ['center', 'Centro'], ['right', 'Derecha']].map(([k, n]) => opcion(n, q.alinea === k, () => { q.alinea = k; })), opcion('MAYÚSCULAS', q.mayus, () => { q.mayus = !q.mayus; })),
      h('div', { class: 'grupo' }, h('strong', {}, 'Estilos listos'), h('div', { class: 'fila colores' }, FONDOS.map((f) =>
        h('button', { type: 'button', class: 'listo', title: f.nombre, 'aria-label': f.nombre, style: `background:${f.caja || '#8a9a9c'};color:${f.texto};${f.contorno ? '-webkit-text-stroke:1px #000;' : ''}${f.sombra ? 'text-shadow:0 1px 4px #000;' : ''}`, onclick: () => { Object.assign(q, Texto.estiloDe(f)); anotar(); todo(); } }, 'Aa')))),
      colores('Color del texto', 'color'),
      colores('Fondo', 'caja', h('button', { type: 'button', class: 'color sin', title: 'Sin fondo', 'aria-label': 'Sin fondo', 'aria-pressed': String(!q.caja), onclick: () => { q.caja = null; anotar(); todo(); } })),
      q.caja && h('div', {}, deslizar('Opacidad del fondo', 'cajaOp', 5, 100, 1, { ver: (n) => n * 100, leer: (n) => n / 100 }), deslizar('Esquinas', 'radio', 0, 60, 1, { ver: (n) => n * 100, leer: (n) => n / 100 })),
      h('div', { class: 'grupo fila' }, opcion('Sombra', q.sombra, () => { q.sombra = !q.sombra; }), opcion('Contorno', q.contorno, () => { q.contorno = q.contorno ? null : '#000000'; })),
      q.contorno && h('div', {}, colores('Color del contorno', 'contorno'), deslizar('Grosor', 'grosor', 2, 40, 1, { ver: (n) => n * 100, leer: (n) => n / 100 })),
      h('div', { class: 'grupo' }, deslizar('Opacidad', 'op', 5, 100, 1, { ver: (n) => n * 100, leer: (n) => n / 100 }), deslizar('Girar', 'rot', -180, 180, 1)),
      h('div', { class: 'grupo' }, h('strong', {}, 'Posición'), h('div', { class: 'fila' }, boton('Centrar', () => { q.x = 540; anotar(); todo(); }, 'm'),
        [['Arriba', 0.09], ['Medio', 0.5], ['Abajo', 0.78]].map(([n, p]) => boton(n, () => { const m = Texto.medirCaja(lienzo, q); q.y = 1920 * p + (p < 0.5 ? m.h / 2 : p > 0.5 ? -m.h / 2 : 0); anotar(); todo(); }, 'm')),
        d.cajas.length > 1 && [boton('Traer al frente', () => { mover(q, 'frente'); anotar(); todo(); }, 'm'), boton('Enviar atrás', () => { mover(q, 'atras'); anotar(); todo(); }, 'm')])),
      d.cajas.length > 1 && !q.sub ? h('div', { class: 'grupo' }, boton('Usar este estilo en todos los textos', () => {
        for (const o of d.cajas) for (const k of ['fuente', 'espacio', 'inter', 'alinea', 'mayus', 'color', 'caja', 'cajaOp', 'radio', 'sombra', 'contorno', 'grosor', 'op']) o[k] = q[k];
        anotar(); todo(); avisar('Estilo copiado a los demás textos.');
      }, 'm')) : null].filter(Boolean));
    panel.scrollTop = arriba;
  }

  // ---------- armado ----------
  const nombreSonido = () => (!hayAudio ? 'Sin audio' : conSonido ? 'Sonido: sí' : 'Sonido: no');
  const bSonido = boton(nombreSonido(), () => { conSonido = !conSonido; bSonido.textContent = nombreSonido(); sonar(); }, 'm', { disabled: !hayAudio, title: hayAudio ? '' : 'Elige una canción para que el reel lleve audio' });
  const bPlay = boton('Reproducir', reproducir, 'm'), bAtras = boton('Deshacer', () => saltar(-1), 'm'), bAdelante = boton('Rehacer', () => saltar(1), 'm');
  function botones() { bAtras.disabled = paso === 0; bAdelante.disabled = paso === historia.length - 1; }
  const salir = () => ir(editor.volver);
  const raiz = h('div', { class: 'editor-reel', tabindex: '-1' },
    h('div', { class: 'fila fin barra-editor' }, h('div', { class: 'fila' }, h('h1', { style: 'margin:0 8px 0 0' }, 'Editar reel'), bAtras, bAdelante, boton('Agregar texto', agregar, 'm')),
      h('div', { class: 'fila' }, boton('Descartar cambios', seguro(async () => {
        if (historia[paso] !== historia[0] && !await confirmar('¿Descartar todo lo que cambiaste desde que abriste el editor?', 'Descartar cambios')) return;
        clearTimeout(teclas.t); d = JSON.parse(historia[paso]);
        if (original) reel.diseno = original; else delete reel.diseno;
        await guardar(); salir();
      }), 'm'), boton('Listo', salir, 'p'))),
    h('div', { class: 'mesa' }, h('div', { class: 'centro' }, escenario), panel),
    h('div', { class: 'tiempo' }, h('div', { class: 'fila' }, bPlay, bSonido, reloj, h('span', { class: 'suave', style: 'font-size:13px' }, 'Arrastra los bordes para recortar el video o decidir cuándo aparece cada texto.')), regla, lineas));
  function todo() { dibujar(); pintarPanel(); pintarPistas(); aguja(); botones(); }

  function teclas(e) {
    if (vista !== 'editor' || document.querySelector('dialog')) return;
    const cmd = e.ctrlKey || e.metaKey, k = e.key.toLowerCase();
    if (/^(INPUT|TEXTAREA|SELECT)$/.test(e.target.tagName) && !(e.target.type === 'range' && cmd)) return;
    const q = actual(), flecha = { arrowleft: [-1, 0], arrowright: [1, 0], arrowup: [0, -1], arrowdown: [0, 1] }[k];
    if (cmd && k === 'z') saltar(e.shiftKey ? 1 : -1);
    else if (cmd && k === 'y') saltar(1);
    else if (cmd && k === 'd') duplicar();
    else if (cmd) return;
    else if (k === ' ' && e.target.tagName !== 'BUTTON') reproducir();
    else if (k === 'escape') { sel = null; todo(); }
    else if (q && (k === 'delete' || k === 'backspace')) eliminar();
    else if (q && flecha) { const n = e.shiftKey ? 20 : 4; q.x = limitar(q.x + flecha[0] * n, 0, 1080); q.y = limitar(q.y + flecha[1] * n, 0, 1920); dibujar(); clearTimeout(teclas.t); teclas.t = setTimeout(anotar, 400); }
    else return;
    e.preventDefault();
  }
  document.addEventListener('keydown', teclas);
  const medidor = new ResizeObserver(() => { const k = Math.min(escenario.parentNode.clientHeight / 1920, escenario.parentNode.clientWidth / 1080); escenario.style.width = 1080 * k + 'px'; ponerMarco(); });
  const volver = vista === 'editor' ? 'crear' : vista;
  editor = {
    raiz, volver,
    cerrar() { clearTimeout(teclas.t); anotar(); pausar(); medidor.disconnect(); document.removeEventListener('keydown', teclas); vid.removeAttribute('src'); vid.load(); son?.removeAttribute('src'); },
  };
  if (d.inicio) vid.currentTime = d.inicio;
  vista = 'editor'; pintar(); medidor.observe(escenario.parentNode); todo(); raiz.focus();
}
