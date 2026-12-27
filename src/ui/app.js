/* global Estilos, Sorteo, Texto, Datos, Redes, puente, abrirEditor, cerrarEditor, editor, elegirFragmento, elegirTemas, verTemas, borrarSiSobra, vCanciones, vSubtitulos, usarCuenta, nuevaCuenta, quitarCuenta */
const { FUENTES, FONDOS } = Estilos;
const $ = (s) => document.querySelector(s);
const { REDES } = Redes;
// G: todo lo guardado. D: la cuenta de trabajo elegida.
let G = Datos.migrar(null, () => crypto.randomUUID()), D = G.cuentas[0], base = '', claves = { buffers: [] }, vista = 'videos', filtro = 'propuesto', temaIdea = '', importando = [], ocupado = false;
let avisosCrear = [];
const lienzo = document.createElement('canvas').getContext('2d');

// ---------- utilidades ----------
function h(tag, props = {}, ...hijos) {
  const e = document.createElement(tag);
  for (const [k, v] of Object.entries(props || {})) {
    if (v === undefined || v === null || v === false) continue;
    if (k.startsWith('on')) e.addEventListener(k.slice(2), v);
    else if (k === 'class') e.className = v;
    else if (k in e && k !== 'list') e[k] = v; else e.setAttribute(k, v);
  }
  e.append(...hijos.flat(3).filter((x) => x !== null && x !== undefined && x !== false));
  return e;
}
const boton = (t, onclick, clase = '', extra = {}) => h('button', { class: 'b ' + clase, type: 'button', onclick, ...extra }, t);
const id = () => crypto.randomUUID();
const guardar = () => pedir('guardar', G);
const fuentes = () => [...FUENTES, ...G.fuentesPropias];
const fuenteDe = (i) => fuentes().find((f) => f.id === i) || FUENTES[0];
const fondoDe = (i) => FONDOS.find((f) => f.id === i) || FONDOS[0];
// la cuenta a la que pertenece un reel (se puede enviar uno de otra cuenta mientras se trabaja en esta)
const cuentaDe = (r) => (D.reels.includes(r) ? D : G.cuentas.find((c) => c.reels.includes(r)) || D);
const por = (lista, i, c = D) => c[lista].find((x) => x.id === i);
const frase = (t) => (t ? t.cajas.map((c) => c.t).join('\n') : '');
const temas = () => [...new Set([...D.textos.map((x) => x.tema), ...D.captions.map((x) => x.tema), ...D.videos.flatMap((x) => x.temas || []), ...D.canciones.flatMap((x) => x.temas || [])].filter(Boolean))].sort();
const fechaLarga = (f) => new Date(f).toLocaleString('es', { weekday: 'short', day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' });
const paraInput = (f) => { const d = new Date(f); return new Date(d - d.getTimezoneOffset() * 6e4).toISOString().slice(0, 16); };
const urlVideo = (i, ext) => `${base}/videos/${i}.${ext}`;

function avisar(texto, error) {
  const d = h('div', { class: error ? 'error' : '' }, texto);
  $('#avisos').append(d);
  setTimeout(() => d.remove(), error ? 9000 : 4500);
}
async function pedir(accion, ...a) {
  const r = await puente[accion](...a);
  if (r.error) throw Object.assign(new Error(r.error), { dudoso: r.dudoso });
  return r.valor;
}
// ejecuta algo mostrando el error en pantalla
const seguro = (f) => async (...a) => { try { return await f(...a); } catch (e) { avisar(e.message, true); } };
async function trabajando(f) {
  if (ocupado) return avisar('Espera a que termine lo que está en curso.');
  ocupado = true; pintar();
  try { await f(); } catch (e) { avisar(e.message, true); } finally { ocupado = false; pintar(); }
}
async function cambiar(f) { f?.(); await guardar(); pintar(); }
function confirmar(texto, si) {
  return new Promise((ok) => {
    const d = h('dialog', { onclose: () => { d.remove(); ok(d.returnValue === 'si'); } },
      h('p', {}, texto), h('div', { class: 'fila' }, boton(si, () => d.close('si'), 'p'), boton('Cancelar', () => d.close('no'))));
    document.body.append(d); d.showModal();
  });
}
const campoTema = (valor, extra = {}) => h('input', { value: valor || '', list: 'temas', placeholder: 'Ej: amor propio', ...extra });

async function cargarFuente(f) {
  const url = f.archivo ? `${base}/fuentes/${f.archivo}` : `fonts/${f.id}.ttf`;
  const cara = new FontFace(f.id, `url("${url}")`);
  await cara.load(); document.fonts.add(cara);
}

// ---------- vista previa de un reel ----------
// cajas que se dibujan: las editadas a mano o, si no, el acomodo automático. null si no cabe
function cajasDe(reel) {
  if (reel.diseno) return reel.diseno.cajas;
  if (reel.hablado) return [];
  const c = cuentaDe(reel), v = por('videos', reel.videoId, c), t = por('textos', reel.textoId, c), f = fuenteDe(reel.fuente);
  const g = v && t ? Texto.acomodar(lienzo, t, f, v.zonas) : null;
  return g && Texto.deGrupos(g, f, fondoDe(reel.fondo));
}
// tramo del video que se usa
function tramoDe(reel) {
  const total = por('videos', reel.videoId, cuentaDe(reel))?.dur || 0;
  const a = reel.diseno?.inicio || 0, b = Math.min(total, reel.diseno?.fin ?? total);
  return { a, b, dur: b - a };
}
// el texto que lleva el reel, con los cambios hechos en el editor
const textoDe = (reel) => (reel.diseno ? { cajas: reel.diseno.cajas.filter((c) => c.t.trim()) } : por('textos', reel.textoId, cuentaDe(reel)));
// nombre corto para mostrar y para el título en YouTube
const nombreDe = (r) => (r.hablado ? por('videos', r.videoId, cuentaDe(r))?.nombre : frase(textoDe(r)).replace(/(^|\n)\s*-\s*/g, '$1').replace(/\s+/g, ' ').trim()) || 'Reel';

function escena(reel, { video = true } = {}) {
  const c = h('canvas', { width: 540, height: 960 });
  const ctx = c.getContext('2d'); ctx.scale(0.5, 0.5);
  const cajas = cajasDe(reel), tramo = tramoDe(reel);
  const dib = (t) => { ctx.clearRect(0, 0, 1080, 1920); if (cajas) Texto.dibujarCajas(ctx, cajas, t); };
  // con subtítulos, la portada muestra solo el primero
  const primero = cajas?.find((k) => k.sub)?.desde;
  dib(primero);
  const caja = h('div', { class: 'escena' }, h('img', { src: urlVideo(reel.videoId, 'jpg'), alt: '', loading: 'lazy' }), c);
  if (!cajas) caja.append(h('span', { class: 'marca' }, 'El texto no cabe'));
  if (video) {
    let v = null, r = 0;
    const paso = () => { if (!v) return; if (v.currentTime >= tramo.b) v.currentTime = tramo.a; dib(v.currentTime); r = requestAnimationFrame(paso); };
    caja.onmouseenter = () => {
      v = h('video', { src: urlVideo(reel.videoId, 'mp4'), muted: true, loop: true, autoplay: true });
      v.currentTime = tramo.a; c.before(v); paso();
    };
    caja.onmouseleave = () => { cancelAnimationFrame(r); v?.remove(); v = null; dib(primero); };
  }
  return caja;
}
async function fabricar(reel) {
  const C = cuentaDe(reel), v = por('videos', reel.videoId, C), cajas = cajasDe(reel), tramo = tramoDe(reel);
  if (!v) throw new Error('El video de fondo ya no está.');
  if (!cajas) throw new Error('El texto no cabe en las zonas de este video. Edita el reel, cambia la fuente o amplía la zona.');
  const capas = [], subs = [];
  const imagen = async (l) => {
    const c = new OffscreenCanvas(1080, 1920);
    Texto.dibujarCajas(c.getContext('2d'), l);
    return new Uint8Array(await (await c.convertToBlob({ type: 'image/png' })).arrayBuffer());
  };
  if (cajas.some((k) => k.sub)) {
    let vacio = null, n = 0;
    for (const k of Texto.enTramos(cajas.filter((q) => q.sub), tramo.a, tramo.b)) {
      const nada = !k.cajas.length, s = { dur: k.hasta - k.desde, n: nada && vacio !== null ? vacio : n++ };
      if (!nada || vacio === null) s.png = await imagen(k.cajas);
      if (nada) vacio = s.n;
      subs.push(s);
    }
  }
  for (const k of Texto.enCapas(cajas.filter((q) => !q.sub))) {
    const hasta = k.hasta === null ? null : k.hasta - tramo.a;
    if (k.desde >= tramo.b || (hasta !== null && hasta <= 0)) continue;
    capas.push({ desde: Math.max(0, k.desde - tramo.a), hasta, png: await imagen(k.cajas) });
  }
  const cancion = cancionDe(reel), musica = cancion?.audio && { id: cancion.audio.id, desde: desdeDe(reel), volumen: volumenDe(reel) };
  return pedir('crearVideo', { id: reel.id, videoId: v.id, capas, subs, sonido: C.sonido || !!reel.hablado, dur: tramo.dur, inicio: tramo.a, audio: v.audio, musica });
}
const captionDe = (r) => r.caption ?? Sorteo.armarCaption(por('captions', r.captionId, cuentaDe(r)), textoDe(r), cuentaDe(r).hashtags);

// ---------- canción de un reel ----------
const minuto = (s) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;
const cancionDe = (r) => cuentaDe(r).canciones.find((c) => c.id === r.cancionId) || null;
// segundo de la canción donde empieza este reel: el suyo, o el general de esa canción
const desdeDe = (r) => { const c = cancionDe(r); return r.audio && c?.audio && r.audio.id === c.audio.id ? r.audio.desde : c?.desde || 0; };
const volumenDe = (r) => (r.hablado ? r.volumen ?? 0.15 : 1);

// ---------- videos ----------
const zonaLista = (v) => v.zonas.ok.length > 0;
async function importarVideos() {
  const rutas = await pedir('elegirVideos');
  if (!rutas.length) return;
  importando = rutas.map((r) => ({ r, p: 0 })); pintar();
  const nuevos = [], C = D;
  for (const x of [...importando]) {
    try {
      const v = { ...(await pedir('importar', x.r)), temas: [], zonas: { ok: [], no: [] } };
      C.videos.push(v); nuevos.push(v); await guardar();
    } catch (e) { avisar(`${x.r.split(/[\\/]/).pop()}: ${e.message}`, true); }
    importando = importando.filter((y) => y !== x); pintar();
  }
  if (nuevos.length && C === D) editarZonas(nuevos[0]);
}
function vVideos() {
  const lista = D.videos.filter((v) => !v.hablado);
  return [
    h('div', { class: 'cabeza' }, h('div', {}, h('h1', {}, 'Videos de fondo'),
      h('p', { class: 'suave' }, 'Sube tus videos sin texto, marca en cada uno dónde se puede escribir y, si quieres, a qué temas pertenece.')),
    boton('Agregar videos', seguro(importarVideos), 'p', { disabled: importando.length > 0 })),
    importando.map((x) => h('div', { class: 'panel', style: 'margin-bottom:10px' }, h('div', {}, 'Preparando ' + x.r.split(/[\\/]/).pop()),
      h('div', { class: 'barra', 'data-origen': x.r }, h('i', { style: `width:${x.p * 100}%` })))),
    !lista.length && !importando.length ? h('div', { class: 'vacio' }, h('p', {}, 'Todavía no hay videos.'), boton('Agregar videos', seguro(importarVideos), 'p')) :
      h('div', { class: 'videos' }, lista.map((v) => h('div', { class: 'carta' },
        h('div', { class: 'escena' }, h('img', { src: urlVideo(v.id, 'jpg'), alt: v.nombre }), dibujoZonas(v.zonas)),
        h('div', { class: 'cuerpo' }, h('div', { class: 'nombre', title: v.nombre }, v.nombre),
          h('div', { class: zonaLista(v) ? 'ok' : 'mal' }, zonaLista(v) ? 'Zonas listas' : 'Falta marcar zonas'),
          h('div', { class: 'suave temas', title: verTemas(v) }, verTemas(v)),
          h('div', { class: 'fila' }, boton('Marcar zonas', () => editarZonas(v), 'm ' + (zonaLista(v) ? '' : 'p')),
            boton('Temas', () => elegirTemas(v, 'Este video'), 'm'), boton('Quitar', seguro(() => quitarVideo(v)), 'm quitar')))))),
  ];
}
async function quitarVideo(v) {
  if (D.reels.some((r) => r.videoId === v.id && ['elegido', 'cola', 'enviando', 'revisar'].includes(r.estado))) throw new Error('Este video está en el calendario. Quita primero esos reels.');
  if (!await confirmar(`¿Quitar "${v.nombre}" de la app? Tu archivo original no se toca.`, 'Quitar')) return;
  await cambiar(() => {
    D.videos = D.videos.filter((x) => x !== v);
    D.reels = D.reels.filter((r) => r.videoId !== v.id || ['programado', 'publicado'].includes(r.estado));
  });
  await borrarSiSobra(v.id);
}
function dibujoZonas(z, c = h('canvas', { width: 270, height: 480 })) {
  const x = c.getContext('2d'); x.clearRect(0, 0, c.width, c.height);
  for (const [l, col] of [[z.ok, '30,170,90'], [z.no, '215,45,45']]) for (const r of l) {
    x.fillStyle = `rgba(${col},.32)`; x.strokeStyle = `rgb(${col})`; x.lineWidth = 2;
    x.fillRect(r.x * c.width, r.y * c.height, r.w * c.width, r.h * c.height);
    x.strokeRect(r.x * c.width, r.y * c.height, r.w * c.width, r.h * c.height);
  }
  return c;
}
function editarZonas(v) {
  const z = structuredClone(v.zonas);
  let modo = 'ok', ini = null;
  const c = h('canvas', { width: 540, height: 960 });
  const vid = h('video', { src: urlVideo(v.id, 'mp4'), muted: true, loop: true, autoplay: true });
  const barra = h('input', { type: 'range', min: 0, max: v.dur, step: 0.03, 'aria-label': 'Momento del video', oninput: () => { vid.pause(); vid.currentTime = +barra.value; } });
  vid.ontimeupdate = () => { if (!vid.paused) barra.value = vid.currentTime; };
  const muestra = { cajas: [{ t: 'Así se verá un texto de ejemplo sobre tu video' }] };
  const ver = h('input', { type: 'checkbox', onchange: () => dib() });
  function dib(extra) {
    const t = extra ? { ok: modo === 'ok' ? [...z.ok, extra] : z.ok, no: modo === 'no' ? [...z.no, extra] : z.no } : z;
    dibujoZonas(t, c);
    const x = c.getContext('2d');
    x.save(); x.fillStyle = 'rgba(0,0,0,.35)'; x.fillRect(0, 0, 540, 960 * 0.07); x.fillRect(0, 960 * 0.8, 540, 960 * 0.2);
    x.fillStyle = '#fff'; x.font = '15px sans-serif'; x.fillText('Instagram tapa esta parte con sus botones', 14, 960 * 0.8 + 24); x.restore();
    if (ver.checked) {
      const f = fuenteDe(D.favFuentes[0]), g = Texto.acomodar(lienzo, muestra, f, t);
      if (g) { x.save(); x.scale(0.5, 0.5); Texto.dibujar(x, g, f, fondoDe(D.favFondos[0])); x.restore(); }
    }
  }
  const punto = (e) => { const r = c.getBoundingClientRect(); return { x: Math.min(1, Math.max(0, (e.clientX - r.left) / r.width)), y: Math.min(1, Math.max(0, (e.clientY - r.top) / r.height)) }; };
  const rect = (a, b) => ({ x: Math.min(a.x, b.x), y: Math.min(a.y, b.y), w: Math.abs(a.x - b.x), h: Math.abs(a.y - b.y) });
  c.onpointerdown = (e) => { ini = punto(e); c.setPointerCapture(e.pointerId); };
  c.onpointermove = (e) => { if (ini) dib(rect(ini, punto(e))); };
  c.onpointerup = (e) => {
    if (!ini) return;
    const p = punto(e), r = rect(ini, p); ini = null;
    if (r.w > 0.03 && r.h > 0.02) z[modo].push(r);
    else for (const k of ['no', 'ok']) { // un clic borra la zona de encima
      const i = z[k].findLastIndex((q) => p.x >= q.x && p.x <= q.x + q.w && p.y >= q.y && p.y <= q.y + q.h);
      if (i >= 0) { z[k].splice(i, 1); break; }
    }
    dib();
  };
  const bOk = boton('Zona permitida', () => poner('ok')), bNo = boton('Zona prohibida', () => poner('no'));
  function poner(m) { modo = m; bOk.setAttribute('aria-pressed', m === 'ok'); bNo.setAttribute('aria-pressed', m === 'no'); }
  poner('ok');
  const cerrar = async (sig) => {
    if (!z.ok.length) return avisar('Marca al menos una zona permitida (verde).', true);
    v.zonas = z; d.close(); await cambiar();
    if (sig) editarZonas(sig);
  };
  const sig = D.videos.find((x) => x !== v && !x.hablado && !zonaLista(x));
  const d = h('dialog', { onclose: () => d.remove() }, h('div', { class: 'editor' },
    h('div', {}, h('div', { class: 'escena' }, vid, c)),
    h('div', {}, h('h1', {}, 'Zonas de texto'), h('p', { class: 'suave' }, 'Arrastra sobre el video para dibujar. Un clic sobre una zona la borra.'),
      h('div', { class: 'fila', style: 'margin-bottom:14px' }, bOk, bNo),
      h('p', {}, 'Verde: aquí puede ir texto. Rojo: nunca, por ejemplo tu cara.'),
      h('h2', {}, 'Revisa todo el video'), h('p', { class: 'suave' }, 'La cara se mueve. Recorre el video antes de guardar.'), barra,
      h('div', { class: 'fila', style: 'margin:10px 0 18px' }, boton('Reproducir o pausar', () => (vid.paused ? vid.play() : vid.pause()), 'm'),
        boton('Borrar todo', () => { z.ok = []; z.no = []; dib(); }, 'm')),
      h('label', { class: 'check' }, ver, 'Ver un texto de ejemplo'),
      h('div', { class: 'fila', style: 'margin-top:24px' }, boton('Guardar', seguro(() => cerrar()), sig ? '' : 'p'),
        sig && boton('Guardar y seguir con el próximo', seguro(() => cerrar(sig)), 'p'), boton('Cancelar', () => d.close())))));
  document.body.append(d); d.showModal(); dib();
}

// ---------- textos ----------
let borradorTexto = null, borradorCaption = null;
const textoNuevo = (tema = '') => ({ id: null, tema, cajas: [{ t: '' }] });
function vTextos() {
  const b = (borradorTexto ||= textoNuevo());
  const salvar = seguro(async () => {
    const cajas = b.cajas.filter((c) => c.t.trim()).map((c) => ({ t: c.t.trim(), ...(c.aparte ? { aparte: true } : {}), ...(c.desde > 0 ? { desde: +c.desde } : {}) }));
    if (!cajas.length) throw new Error('Escribe el texto primero.');
    if (!b.tema.trim()) throw new Error('Ponle un tema, así se combina con el caption correcto.');
    const t = { id: b.id || id(), tema: b.tema.trim(), cajas };
    await cambiar(() => { const i = D.textos.findIndex((x) => x.id === t.id); if (i >= 0) D.textos[i] = t; else D.textos.push(t); borradorTexto = textoNuevo(t.tema); });
  });
  return [
    h('h1', {}, 'Textos'), h('p', { class: 'suave' }, 'Lo que sale escrito sobre el video. Puede ser una sola caja o varias, como un diálogo.'),
    h('div', { class: 'dos' }, h('div', { class: 'panel' },
      h('label', { class: 'campo' }, 'Tema', campoTema(b.tema, { oninput: (e) => { b.tema = e.target.value; } })),
      b.cajas.map((c, i) => h('div', { class: 'caja' },
        h('textarea', { value: c.t, rows: 2, placeholder: i ? 'Otra caja' : 'Escribe la frase', 'aria-label': `Caja ${i + 1}`, oninput: (e) => { c.t = e.target.value; } }),
        h('div', { class: 'fila', style: 'margin-top:8px;font-size:13px' },
          h('label', { class: 'check' }, h('input', { type: 'checkbox', checked: !!c.aparte, onchange: (e) => { c.aparte = e.target.checked; } }), 'Separada y más pequeña'),
          h('label', { class: 'check' }, 'Aparece en el segundo', h('input', { type: 'number', min: 0, step: 0.5, value: c.desde || 0, style: 'width:62px;padding:3px 6px', oninput: (e) => { c.desde = +e.target.value; } })),
          b.cajas.length > 1 && boton('Quitar', () => { b.cajas.splice(i, 1); pintar(); }, 'm quitar')))),
      h('div', { class: 'fila' }, boton('Agregar otra caja', () => { b.cajas.push({ t: '' }); pintar(); }, 'm'), boton(b.id ? 'Guardar cambios' : 'Guardar texto', salvar, 'p'),
        b.id && boton('Cancelar', () => { borradorTexto = null; pintar(); }, 'm')),
      h('p', { style: 'margin:16px 0 0' }, boton('Pegar varios de una vez', pegarVarios, 'm'))),
    D.textos.length ? porTema(D.textos, (t) => h('div', { class: 'item' }, h('div', { class: 't' }, frase(t)),
      h('div', { class: 'fila' }, boton('Editar', () => { borradorTexto = structuredClone(t); pintar(); }, 'm'), boton('Quitar', seguro(() => quitarPieza('textos', t)), 'm quitar'))))
      : h('div', { class: 'vacio' }, 'Aquí verás tus textos agrupados por tema.')),
  ];
}
const porTema = (lista, f) => h('div', {}, [...new Set(lista.map((x) => x.tema))].sort().map((t, i) => [h('h2', { style: i ? '' : 'margin-top:0' }, t), h('div', { class: 'lista' }, lista.filter((x) => x.tema === t).map(f))]));
async function quitarPieza(lista, x) {
  const clave = lista === 'textos' ? 'textoId' : 'captionId';
  if (D.reels.some((r) => r[clave] === x.id && ['elegido', 'cola', 'enviando', 'revisar'].includes(r.estado))) throw new Error('Está en uso en el calendario. Quita primero esos reels.');
  if (!await confirmar('¿Quitarlo de la lista?', 'Quitar')) return;
  await cambiar(() => {
    D[lista] = D[lista].filter((y) => y !== x);
    D.reels = D.reels.filter((r) => r[clave] !== x.id || ['programado', 'publicado'].includes(r.estado));
  });
}
// Párrafos separados por una línea en blanco. Las líneas que empiezan con "-" son cajas de un diálogo.
function leerVarios(t) {
  return t.split(/\n\s*\n/).map((p) => p.trim()).filter(Boolean).map((p) => {
    const l = p.split('\n').map((x) => x.trim());
    return l.length > 1 && l.every((x) => /^-/.test(x)) ? l.map((x) => ({ t: x })) : [{ t: l.join('\n').replace(/^-\s*(?=\S)/, '') }];
  });
}
function pegarVarios() {
  const area = h('textarea', { rows: 12, style: 'width:560px', placeholder: 'Deja una línea en blanco entre un texto y otro.' }), tema = campoTema('');
  const d = h('dialog', { onclose: () => d.remove() }, h('h1', {}, 'Pegar varios textos'),
    h('p', { class: 'suave' }, 'Una línea en blanco separa un texto de otro. En un diálogo, empieza cada línea con un guion.'),
    h('label', { class: 'campo' }, 'Tema para todos', tema), area,
    h('div', { class: 'fila', style: 'margin-top:14px' }, boton('Agregar', seguro(async () => {
      const l = leerVarios(area.value);
      if (!l.length || !tema.value.trim()) throw new Error('Faltan los textos o el tema.');
      d.close(); await cambiar(() => l.forEach((cajas) => D.textos.push({ id: id(), tema: tema.value.trim(), cajas })));
      avisar(`Agregué ${l.length} textos.`);
    }), 'p'), boton('Cancelar', () => d.close())));
  document.body.append(d); d.showModal();
}

// ---------- captions ----------
function vCaptions() {
  const b = (borradorCaption ||= { id: null, tema: '', cuerpo: '' });
  const area = h('textarea', { rows: 12, value: b.cuerpo, placeholder: 'Escribe el caption', oninput: (e) => { b.cuerpo = e.target.value; } });
  return [
    h('h1', {}, 'Captions'), h('p', { class: 'suave' }, 'La descripción del reel. Cada caption se combina solo con textos de su mismo tema. El tema "general" sirve para todos.'),
    h('div', { class: 'dos' }, h('div', {}, h('div', { class: 'panel' },
      h('label', { class: 'campo' }, 'Tema', campoTema(b.tema, { oninput: (e) => { b.tema = e.target.value; } })),
      h('label', { class: 'campo' }, 'Caption', area),
      h('p', { class: 'suave', style: 'font-size:13px' }, 'Usa {texto} donde quieras repetir la frase que sale en el video.'),
      h('div', { class: 'fila' }, boton('Insertar {texto}', () => { area.setRangeText('{texto}', area.selectionStart, area.selectionEnd, 'end'); b.cuerpo = area.value; area.focus(); }, 'm'),
        boton(b.id ? 'Guardar cambios' : 'Guardar caption', seguro(async () => {
          if (!b.cuerpo.trim() || !b.tema.trim()) throw new Error('Faltan el caption o el tema.');
          const c = { id: b.id || id(), tema: b.tema.trim(), cuerpo: b.cuerpo.trim() };
          await cambiar(() => { const i = D.captions.findIndex((x) => x.id === c.id); if (i >= 0) D.captions[i] = c; else D.captions.push(c); borradorCaption = null; });
        }), 'p'), b.id && boton('Cancelar', () => { borradorCaption = null; pintar(); }, 'm'))),
    h('div', { class: 'panel', style: 'margin-top:16px' }, h('label', { class: 'campo', style: 'margin:0' }, 'Hashtags fijos (van al final de todos)',
      h('textarea', { rows: 2, value: D.hashtags, onchange: seguro(async (e) => { D.hashtags = e.target.value.trim(); await guardar(); avisar('Hashtags guardados.'); }) })))),
    D.captions.length ? porTema(D.captions, (c) => h('div', { class: 'item' }, h('div', { class: 't' }, c.cuerpo),
      h('div', { class: 'fila' }, boton('Editar', () => { borradorCaption = { ...c }; pintar(); }, 'm'), boton('Quitar', seguro(() => quitarPieza('captions', c)), 'm quitar'))))
      : h('div', { class: 'vacio' }, 'Aquí verás tus captions agrupados por tema.')),
  ];
}

// ---------- estilos ----------
function muestra(f, b, nombre, lista, clave) {
  const c = h('canvas', { width: 660, height: 270 }), x = c.getContext('2d');
  const g = Texto.acomodar(lienzo, { cajas: [{ t: 'Hoy me elijo a mí' }] }, f, { ok: [{ x: 0, y: 0, w: 0.6, h: 0.14 }], no: [] });
  if (g) Texto.dibujar(x, g, f, b);
  const fav = D[lista].includes(clave);
  return h('div', { class: 'muestra' }, c, h('div', { class: 'fila' }, h('span', {}, nombre),
    h('button', { class: 'estrella', type: 'button', 'aria-pressed': String(fav), 'aria-label': `Favorito: ${nombre}`, title: fav ? 'Quitar de favoritos' : 'Agregar a favoritos', onclick: seguro(() => cambiar(() => {
      D[lista] = fav ? D[lista].filter((i) => i !== clave) : [...D[lista], clave];
    })) }, fav ? '★' : '☆')));
}
function vEstilos() {
  const fondo = fondoDe(D.favFondos[0]), fte = fuenteDe(D.favFuentes[0]);
  const F = (l) => h('div', { class: 'muestras' }, l.map((f) => muestra(f, fondo, f.nombre, 'favFuentes', f.id)));
  const B = (l) => h('div', { class: 'muestras' }, l.map((b) => muestra(fte, b, b.nombre, 'favFondos', b.id)));
  const favF = fuentes().filter((f) => D.favFuentes.includes(f.id)), favB = FONDOS.filter((b) => D.favFondos.includes(b.id));
  return [
    h('div', { class: 'cabeza' }, h('div', {}, h('h1', {}, 'Fuentes y fondos'), h('p', { class: 'suave' }, 'Marca con la estrella los que te gustan. Al crear reels, la app alterna solo entre tus favoritos. Sin favoritos, alterna entre todos.')),
      boton('Agregar fuente propia', seguro(async () => { const f = await pedir('agregarFuente'); if (!f) return; try { await cargarFuente(f); } catch { throw new Error('Ese archivo de fuente no se pudo leer.'); } await cambiar(() => { G.fuentesPropias.push(f); D.favFuentes.push(f.id); }); }))),
    h('h2', {}, 'Fuentes favoritas'), favF.length ? F(favF) : h('p', { class: 'suave' }, 'Ninguna todavía.'),
    h('h2', {}, 'Fondos favoritos'), favB.length ? B(favB) : h('p', { class: 'suave' }, 'Ninguno todavía.'),
    h('h2', {}, 'Fuentes estilo Instagram'), h('p', { class: 'suave' }, 'Son versiones libres muy parecidas. Instagram no permite sacar las suyas de la app.'), F(FUENTES.filter((f) => f.grupo === 'instagram')),
    h('h2', {}, 'Más fuentes'), F(fuentes().filter((f) => f.grupo !== 'instagram')),
    h('h2', {}, 'Fondos'), B(FONDOS),
  ];
}

// ---------- crear ----------
let cantidad = 20;
function crearReels() {
  const fondos = D.videos.filter((v) => !v.hablado), videos = fondos.filter(zonaLista), falta = [];
  if (!videos.length) falta.push('un video con zonas marcadas');
  if (!D.textos.length) falta.push('un texto');
  if (!D.captions.length) falta.push('un caption');
  if (falta.length) throw new Error('Falta ' + falta.join(', ') + '.');
  const memo = new Map();
  const { reels, avisos } = Sorteo.sortear({
    videos, textos: D.textos, captions: D.captions, canciones: D.canciones, cantidad, previos: D.reels.filter((r) => !r.hablado),
    fuentes: (D.favFuentes.length ? D.favFuentes : fuentes().map((f) => f.id)).filter((f) => fuentes().some((x) => x.id === f)),
    fondos: D.favFondos.length ? D.favFondos : FONDOS.map((f) => f.id),
    cabe: (v, t, f) => { const k = v + t.id + f; if (!memo.has(k)) memo.set(k, !!Texto.acomodar(lienzo, t, fuenteDe(f), por('videos', v).zonas)); return memo.get(k); },
  });
  avisosCrear = [...avisos];
  const sin = fondos.length - videos.length;
  if (sin) avisosCrear.push(`${sin} videos no se usaron porque les falta marcar zonas.`);
  filtro = 'propuesto';
  return cambiar(() => reels.forEach((r) => D.reels.push({ ...r, id: id(), estado: 'propuesto' })));
}
function editarCaption(r) {
  const area = h('textarea', { rows: 18, value: captionDe(r), style: 'width:560px' });
  const largo = h('span', { class: 'suave' });
  const contar = () => { const n = area.value.length + (area.value.match(/\n/g) || []).length; largo.textContent = `${n} de 2200`; largo.className = n > 2200 ? 'mal' : 'suave'; };
  // las redes con menos espacio reciben el caption recortado: se muestra cómo queda
  const cortas = [...new Set(destinosDe(r).map((c) => canalDe(c).service))].filter((s) => s !== 'instagram'), vista2 = h('div');
  const recortes = () => vista2.replaceChildren(...cortas.filter((s) => Redes.ajustar(area.value, s) !== area.value).map((s) => h('details', {}, h('summary', {}, `En ${REDES[s].nombre} sale más corto. Ver cómo queda`), h('p', { class: 't', style: 'white-space:pre-wrap' }, Redes.ajustar(area.value, s)))));
  area.oninput = () => { contar(); recortes(); }; contar(); recortes();
  const d = h('dialog', { onclose: () => d.remove() }, h('h1', {}, 'Caption de este reel'), area, vista2, h('div', { class: 'fila fin', style: 'margin-top:12px' }, largo,
    h('div', { class: 'fila' }, boton('Cancelar', () => d.close()), boton('Guardar', seguro(async () => { d.close(); await cambiar(() => { r.caption = area.value.trim(); }); }), 'p'))));
  document.body.append(d); d.showModal();
}
function vCrear() {
  const cuenta = (e) => D.reels.filter((r) => r.estado === e).length;
  const lista = D.reels.filter((r) => r.estado === filtro);
  const sel = (r, k, ops) => h('select', { 'aria-label': k, value: r[k], onchange: seguro((e) => cambiar(() => {
    r[k] = e.target.value;
    r.diseno?.cajas.forEach((c) => Object.assign(c, k === 'fuente' ? { fuente: r.fuente, espacio: fuenteDe(r.fuente).espacio || 0 } : Texto.estiloDe(fondoDe(r.fondo))));
  })) }, ops.map((o) => h('option', { value: o.id, selected: o.id === r[k] }, o.nombre)));
  return [
    h('div', { class: 'cabeza' }, h('div', {}, h('h1', {}, 'Crear reels'), h('p', { class: 'suave' }, 'La app combina videos, textos y captions sin repetir la misma pareja. Pasa el cursor sobre un reel para verlo.')),
      h('div', { class: 'fila' }, h('label', { class: 'check' }, 'Cantidad', h('input', { type: 'number', min: 1, max: 100, value: cantidad, style: 'width:72px', oninput: (e) => { cantidad = Math.min(100, Math.max(1, Math.round(+e.target.value) || 1)); } })), boton('Crear', seguro(crearReels), 'p'))),
    avisosCrear.map((a) => h('div', { class: 'aviso' }, a)),
    h('div', { class: 'fila fin', style: 'margin-bottom:16px' }, h('div', { class: 'fila' }, [['propuesto', 'Por revisar'], ['elegido', 'Elegidos'], ['descartado', 'Descartados']].map(([k, n]) =>
      boton(`${n} (${cuenta(k)})`, () => { filtro = k; pintar(); }, '', { 'aria-pressed': String(filtro === k) }))),
    filtro === 'elegido' && lista.length > 0 && boton('Poner fechas', () => ir('calendario'), 'p')),
    !lista.length ? h('div', { class: 'vacio' }, filtro === 'propuesto' ? 'Elige una cantidad y pulsa Crear.' : 'Nada por aquí.') :
      h('div', { class: 'reels' }, lista.map((r) => h('div', { class: 'carta' }, escena(r), h('div', { class: 'cuerpo' },
        h('div', { class: 'fila', style: 'flex-wrap:nowrap' }, sel(r, 'fuente', fuentes()), sel(r, 'fondo', FONDOS)),
        D.canciones.length > 0 && h('div', { class: 'fila' }, h('select', { 'aria-label': 'Canción', onchange: seguro((e) => cambiar(() => { r.cancionId = e.target.value || null; delete r.audio; })) }, h('option', { value: '', selected: !cancionDe(r) }, 'Sin canción'), D.canciones.map((c) => h('option', { value: c.id, selected: c.id === r.cancionId }, c.nombre)))),
        h('div', { class: 'fila' }, r.estado !== 'elegido' && boton('Elegir', seguro(() => { if (!cajasDe(r)) throw new Error('El texto no cabe. Pulsa Editar para acomodarlo a mano.'); return cambiar(() => { r.estado = 'elegido'; }); }), 'm p'),
          boton('Editar', () => abrirEditor(r), 'm'),
          boton('Caption', () => editarCaption(r), 'm'),
          cancionDe(r)?.audio && boton('Audio', () => elegirFragmento(cancionDe(r), r), 'm'),
          r.estado !== 'descartado' && boton('Descartar', seguro(() => cambiar(() => { r.estado = 'descartado'; delete r.fecha; })), 'm quitar')))))),
  ];
}

// ---------- calendario ----------
const ESTADOS = { elegido: 'Sin enviar', cola: 'Espera turno', enviando: 'Enviando', programado: 'Programado', publicado: 'Publicado', revisar: 'Revisar en Buffer', error: 'Falló' };
let reparto = null;
const canalDe = (i) => G.canales.find((c) => c.id === i);
const nombreCanal = (c) => (c ? `${REDES[c.service].nombre} ${c.name}` : 'Un canal que ya no está en Buffer');
// dónde se publica un reel: lo elegido en él o lo normal de su cuenta
const destinosDe = (r) => (r.destinos || cuentaDe(r).destinos).filter(canalDe);
const esAviso = (c) => c.service === 'instagram' && (c.type === 'profile' || !!G.avisoTelefono[c.id]);
const todos = () => G.cuentas.flatMap((c) => c.reels);
// pone el estado general de un reel a partir del de cada red
function resumir(r) {
  const e = Datos.estadoDe(r.envios);
  if (!e) return;
  const malos = Object.entries(r.envios).filter(([, x]) => x.error).map(([i, x]) => `${nombreCanal(canalDe(i))}: ${x.error}`);
  if (malos.length) r.error = malos.join('\n'); else delete r.error;
  r.estado = e; r.metricas = Datos.sumarMetricas(r.envios);
  if (e === 'elegido') r.envios = {};
}
async function sincronizar() {
  const llenos = new Map();
  if (!claves.buffers.length) return llenos;
  const reels = todos(), usados = new Set(reels.flatMap((r) => Object.keys(r.envios || {})).filter(canalDe));
  for (const i of usados) {
    let posts;
    // si una cuenta de Buffer falla, las demás siguen; sin saber cuántos tiene en cola no se le envía nada
    try { posts = await pedir('publicaciones', canalDe(i)); } catch (e) { llenos.set(i, Infinity); avisar(`${nombreCanal(canalDe(i))}: ${e.message}`, true); continue; }
    const m = new Map(posts.map((p) => [p.id, p]));
    llenos.set(i, posts.filter((p) => p.status === 'scheduled' || p.status === 'sending').length);
    for (const r of reels) {
      const e = r.envios?.[i], p = e?.postId && m.get(e.postId);
      if (!p) continue;
      if (p.status === 'sent') { e.estado = 'publicado'; delete e.error; }
      if (p.status === 'error') { e.estado = 'error'; e.error = p.error?.message || 'La red lo rechazó'; }
      if (p.dueAt && !Object.values(r.envios).some((x) => x.estado === 'error')) r.fecha = p.dueAt;
      if (p.externalLink) e.enlace = p.externalLink;
      if (p.metrics?.length) e.metricas = Object.fromEntries(p.metrics.map((x) => [x.type, x.value]));
      resumir(r);
    }
  }
  await guardar();
  return llenos;
}
// Envía a Buffer los que esperan turno, de todas las cuentas y por orden de fecha, hasta llenar cada canal.
async function moverCola() {
  const llenos = await sincronizar();
  const espera = (r) => Object.entries(r.envios || {}).filter(([, e]) => e.estado === 'cola');
  for (const r of todos().filter((x) => espera(x).length).sort((a, b) => a.fecha.localeCompare(b.fecha))) {
    if (new Date(r.fecha) < Date.now() + 5 * 6e4) { for (const [, e] of espera(r)) Object.assign(e, { estado: 'error', error: 'La fecha ya pasó. Pon otra.' }); resumir(r); continue; }
    for (const [i, e] of espera(r)) if (!canalDe(i)) Object.assign(e, { estado: 'error', error: 'Conéctalo otra vez en Buffer.' });
    resumir(r);
    const turno = espera(r).filter(([i]) => (llenos.get(i) || 0) < (canalDe(i).limite || 10));
    if (!turno.length) continue;
    const video = por('videos', r.videoId, cuentaDe(r)), cancion = cancionDe(r);
    r.estado = 'enviando'; pintar();
    try { await fabricar(r); } catch (x) {
      for (const [, e] of turno) Object.assign(e, { estado: 'error', error: x.message });
      resumir(r); await guardar(); throw x;
    }
    let bien = 0, falla = null;
    for (const [i, e] of turno) {
      const canal = canalDe(i);
      e.estado = 'enviando'; delete e.error; r.estado = 'enviando'; await guardar();
      try {
        const post = await pedir('enviar', { id: r.id, canal, caption: captionDe(r), fecha: r.fecha, cancion, aviso: esAviso(canal), titulo: nombreDe(r), dur: tramoDe(r).dur || video.dur,
          volumenCancion: cancion?.audio ? 1 : volumenDe(r) * 100, tablero: G.tableros[i] || canal.tableros?.[0]?.serviceId });
        e.postId = post.id; e.estado = 'programado'; e.aviso = esAviso(canal); llenos.set(i, (llenos.get(i) || 0) + 1); bien++;
      } catch (x) {
        e.estado = x.dudoso ? 'revisar' : 'error'; falla ||= x;
        e.error = x.dudoso ? 'Se cortó la conexión al programar. Mira en Buffer si quedó antes de enviarlo otra vez.' : x.message;
      }
      await guardar();
    }
    if (bien) r.caption = captionDe(r);
    resumir(r); await guardar(); pintar();
    if (falla && !bien) throw falla; // no se logró nada: mejor parar que repetir el error con los demás
  }
  await guardar();
}
const programar = (lista) => trabajando(async () => {
  if (!claves.buffers.length || !G.canales.length) { ir('cuentas'); throw new Error('Primero conecta Buffer y tus redes.'); }
  if (lista.some((r) => !r.fecha)) throw new Error('Pon fecha y hora antes de programar.');
  if (lista.some((r) => !destinosDe(r).length)) throw new Error('Elige en qué red se publica cada reel. Lo normal de esta cuenta se marca en Cuentas.');
  const van = lista.flatMap((r) => destinosDe(r).map((i) => ({ r, c: canalDe(i) })));
  if (van.some(({ r, c }) => c.service === 'instagram' && Redes.largo(captionDe(r)) > 2200)) throw new Error('Un caption pasa de 2200 caracteres. Acórtalo primero.');
  if (van.some(({ c }) => c.service === 'pinterest' && !c.tableros?.length)) throw new Error('Tu Pinterest no tiene tableros. Crea uno y pulsa Buscar mis redes en Cuentas.');
  const nuevos = van.filter(({ r }) => !r.hablado), dudas = [];
  if (nuevos.some(({ r }) => !cancionDe(r))) dudas.push('Hay reels sin canción.');
  if (nuevos.some(({ r, c }) => c.service === 'instagram' && !esAviso(c) && cancionDe(r) && !cancionDe(r).instagram)) dudas.push('En Instagram no saldrá el enlace a la canción, porque no está enlazada en Canciones.');
  if (van.some(({ r, c }) => (c.service !== 'instagram' || esAviso(c)) && cancionDe(r) && !cancionDe(r).audio)) dudas.push('Hay canciones sin archivo: fuera de Instagram, esos videos no llevan música.');
  if (dudas.length && !await confirmar(dudas.join(' ') + ' ¿Programar así?', 'Programar así')) return;
  for (const r of lista) {
    r.destinos = destinosDe(r); r.envios ||= {};
    for (const i of r.destinos) if (!r.envios[i]) r.envios[i] = { estado: 'cola' };
    resumir(r);
  }
  await guardar(); await moverCola();
  const q = lista.filter((r) => r.estado === 'cola').length, mal = lista.filter((r) => r.error).length;
  avisar(mal ? 'Algunos no se pudieron programar. Mira el motivo en cada uno.' : q ? `Listo. ${q} esperan turno y se enviarán cuando Buffer tenga espacio y abras la app.` : 'Listo, quedaron programados en Buffer.', mal > 0);
});
// vuelve a poner en cola solo las redes donde falló
const reintentar = seguro(async (r) => {
  if (!r.fecha || new Date(r.fecha) < Date.now() + 5 * 6e4) throw new Error('Pon una fecha y hora nuevas para lo que falló.');
  for (const [i, e] of Object.entries(r.envios)) if (e.estado === 'error') r.envios[i] = { estado: 'cola' };
  resumir(r); await trabajando(moverCola);
});
function vCalendario() {
  const manana = new Date(Date.now() + 864e5);
  reparto ||= { desde: paraInput(manana).slice(0, 10), cada: 2, hora: '18:30' };
  const act = D.reels.filter((r) => ['elegido', 'cola', 'enviando', 'programado', 'revisar', 'error'].includes(r.estado)).sort((a, b) => (a.fecha || '9').localeCompare(b.fecha || '9'));
  const pub = D.reels.filter((r) => r.estado === 'publicado').sort((a, b) => b.fecha.localeCompare(a.fecha));
  const listos = act.filter((r) => r.estado === 'elegido');
  const campo = (k, tipo, extra) => h('input', { type: tipo, value: reparto[k], oninput: (e) => { reparto[k] = e.target.value; }, ...extra });
  const tiene = (r, e) => Object.values(r.envios || {}).some((x) => x.estado === e);
  // antes de enviar: botones para elegir redes. Después: cómo va cada una
  const redes = (r) => (r.estado === 'elegido'
    ? h('div', { class: 'fila redes' }, G.canales.length ? [h('span', { class: 'suave' }, 'Publicar en'), G.canales.map((c) => boton(nombreCanal(c), seguro(() => cambiar(() => {
      const l = destinosDe(r); r.destinos = l.includes(c.id) ? l.filter((i) => i !== c.id) : [...l, c.id];
    })), 'm', { 'aria-pressed': String(destinosDe(r).includes(c.id)), disabled: ocupado }))] : boton('Conectar mis redes', () => ir('cuentas'), 'm'))
    : h('div', { class: 'fila redes' }, Object.entries(r.envios || {}).map(([i, e]) => h('span', { class: 'red ' + (e.error ? 'mal' : ['programado', 'publicado'].includes(e.estado) ? 'ok' : 'suave') }, `${nombreCanal(canalDe(i))}: ${e.aviso && e.estado === 'publicado' ? 'Aviso enviado a tu teléfono' : ESTADOS[e.estado]}`))));
  const evento = (r) => h('div', { class: 'evento' }, escena(r), h('div', {}, h('div', { class: 'nombre' }, nombreDe(r).slice(0, 90)),
    h('div', { class: 'fila', style: 'margin-top:6px' }, r.estado === 'elegido' || r.estado === 'error'
      ? h('input', { type: 'datetime-local', 'aria-label': 'Fecha y hora', value: r.fecha ? paraInput(r.fecha) : '', onchange: seguro((e) => cambiar(() => { r.fecha = e.target.value ? new Date(e.target.value).toISOString() : undefined; if (r.estado === 'elegido') delete r.error; })) })
      : h('span', {}, r.fecha && fechaLarga(r.fecha)), h('span', { class: ['programado', 'publicado'].includes(r.estado) ? 'ok' : ['revisar', 'error'].includes(r.estado) ? 'mal' : 'suave' }, ESTADOS[r.estado])),
    redes(r),
    r.error && h('div', { class: 'mal', style: 'margin-top:5px;font-weight:400;white-space:pre-wrap' }, r.error),
    r.metricas && h('div', { class: 'suave', style: 'margin-top:5px' }, `${r.metricas.views || 0} vistas · ${r.metricas.reactions || 0} me gusta · ${r.metricas.shares || 0} compartidos · ${r.metricas.saves || 0} guardados · ${Math.round((r.metricas.averageTimeWatched || 0) * 10) / 10} s vistos en promedio`)),
  h('div', { class: 'fila' },
    r.estado === 'elegido' && boton('Programar', () => programar([r]), 'm p', { disabled: ocupado || !r.fecha }),
    r.estado !== 'publicado' && por('videos', r.videoId) && boton('Guardar en mi Mac', () => trabajando(async () => { await fabricar(r); await pedir('exportar', { id: r.id, nombre: nombreDe(r), caption: captionDe(r) }); avisar('Video guardado y caption copiado.'); }), 'm', { disabled: ocupado }),
    ['elegido', 'error'].includes(r.estado) && [boton('Editar', () => abrirEditor(r), 'm'), boton('Caption', () => editarCaption(r), 'm'), cancionDe(r)?.audio && boton('Audio', () => elegirFragmento(cancionDe(r), r), 'm')],
    tiene(r, 'programado') && boton('Cancelar', () => trabajando(async () => {
      if (!await confirmar('¿Quitar este reel de Buffer? No se publicará en las redes donde todavía está programado.', 'Quitar de Buffer')) return;
      for (const [i, e] of Object.entries(r.envios)) if (e.estado === 'programado') { await pedir('cancelar', e.postId, canalDe(i)?.buffer); delete r.envios[i]; await guardar(); }
      for (const [i, e] of Object.entries(r.envios)) if (e.estado === 'cola') delete r.envios[i];
      if (Object.keys(r.envios).length) resumir(r); else { r.estado = 'elegido'; delete r.error; }
      await guardar();
    }), 'm quitar', { disabled: ocupado }),
    tiene(r, 'revisar') && [boton('Sí quedó en Buffer', seguro(() => cambiar(() => { for (const e of Object.values(r.envios)) if (e.estado === 'revisar') { e.estado = 'publicado'; delete e.error; } resumir(r); })), 'm'),
      boton('No quedó, reintentar', seguro(() => cambiar(() => { for (const e of Object.values(r.envios)) if (e.estado === 'revisar') Object.assign(e, { estado: 'error', error: 'No quedó en Buffer.' }); resumir(r); })), 'm')],
    r.estado === 'error' && boton('Volver a intentar', () => reintentar(r), 'm p', { disabled: ocupado }),
    ['elegido', 'cola'].includes(r.estado) && boton('Quitar', seguro(() => cambiar(() => {
      if (r.estado === 'elegido') { r.estado = r.hablado ? 'borrador' : 'propuesto'; return; }
      for (const [i, e] of Object.entries(r.envios)) if (e.estado === 'cola') delete r.envios[i];
      if (Object.keys(r.envios).length) resumir(r); else r.estado = 'elegido';
    })), 'm quitar', { disabled: ocupado })));
  return [
    h('div', { class: 'cabeza' }, h('div', {}, h('h1', {}, 'Calendario'), h('p', { class: 'suave' }, `Buffer publica aunque tu Mac esté apagada. Guarda hasta ${Math.min(...G.canales.map((c) => c.limite || 10), 5000) % 5000 || 10} publicaciones por red a la vez. Las demás esperan turno y se envían al abrir la app.`)),
      h('button', { class: 'b', type: 'button', onclick: () => trabajando(moverCola), disabled: ocupado || !G.canales.length }, ocupado ? ['Trabajando ', h('span', { class: 'progreso' })] : 'Actualizar')),
    listos.length > 0 && h('div', { class: 'panel fila', style: 'margin-bottom:18px' }, 'Repartir desde', campo('desde', 'date'), 'cada', campo('cada', 'number', { min: 1, max: 30, style: 'width:62px' }), 'días a las', campo('hora', 'time'),
      boton('Poner fechas', seguro(() => cambiar(() => {
        const sin = listos.filter((r) => !r.fecha || new Date(r.fecha) < Date.now());
        if (!sin.length) throw new Error('Todos los reels ya tienen fecha.');
        const f = Sorteo.repartirFechas(sin.length, reparto.desde, Math.max(1, +reparto.cada || 1), reparto.hora, D.reels.map((r) => r.fecha).filter(Boolean));
        sin.forEach((r, i) => { r.fecha = f[i]; delete r.error; });
      }))), boton(`Programar todos (${listos.length})`, () => programar(listos), 'p', { disabled: ocupado || listos.some((r) => !r.fecha) })),
    act.length ? h('div', { class: 'lista' }, act.map(evento)) : h('div', { class: 'vacio' }, h('p', {}, 'Elige reels en Crear y aparecerán aquí.'), boton('Ir a Crear', () => ir('crear'), 'p')),
    pub.length > 0 && [h('h2', {}, 'Publicados'), h('div', { class: 'lista' }, pub.map(evento))],
  ];
}

// ---------- ideas ----------
function vIdeas() {
  const C = D, medidos = D.reels.filter((r) => r.metricas?.views > 0).length;
  const nuevas = D.ideas.filter((i) => !i.voto).reverse(), votadas = D.ideas.filter((i) => i.voto).reverse();
  const votar = (i, v) => {
    const motivo = h('input', { placeholder: v > 0 ? 'Ej: suena a mí' : 'Ej: muy dramático', style: 'width:380px' });
    const fin = seguro(async () => { d.close(); await cambiar(() => { i.voto = v; i.motivo = motivo.value.trim(); }); });
    const d = h('dialog', { onclose: () => d.remove() }, h('h1', {}, v > 0 ? '¿Qué te gustó?' : '¿Qué no te gustó?'), h('p', { class: 'suave' }, 'Es opcional, pero ayuda a que las próximas ideas se parezcan más a ti.'), motivo,
      h('div', { class: 'fila', style: 'margin-top:14px' }, boton('Guardar', fin, 'p'), boton('Cancelar', () => d.close())));
    motivo.onkeydown = (e) => { if (e.key === 'Enter') fin(); };
    document.body.append(d); d.showModal(); motivo.focus();
  };
  const usar = (i) => {
    const t = h('textarea', { value: i.texto, rows: 3, style: 'width:560px' }), c = h('textarea', { value: i.caption, rows: 12 }), tema = campoTema(i.tema || temaIdea);
    const d = h('dialog', { onclose: () => d.remove() }, h('h1', {}, 'Usar esta idea'), h('label', { class: 'campo' }, 'Texto del video', t), h('label', { class: 'campo' }, 'Caption', c), h('label', { class: 'campo' }, 'Tema', tema),
      h('div', { class: 'fila' }, boton('Guardar en mis listas', seguro(async () => {
        if (!t.value.trim() || !tema.value.trim()) throw new Error('Faltan el texto o el tema.');
        d.close();
        await cambiar(() => {
          const tx = { id: id(), tema: tema.value.trim(), cajas: leerVarios(t.value).flat() };
          D.textos.push(tx); if (c.value.trim()) D.captions.push({ id: id(), tema: tx.tema, cuerpo: c.value.trim().replace(i.texto, '{texto}') });
          i.voto = 1; i.textoId = tx.id;
        });
        avisar('Guardado en Textos y Captions.');
      }), 'p'), boton('Cancelar', () => d.close())));
    document.body.append(d); d.showModal();
  };
  return [
    h('h1', {}, 'Ideas'), h('p', { class: 'suave' }, `Para ${D.nombre}. La IA propone textos y captions según la descripción de esta cuenta, lo que te gusta y lo que publicas.`),
    !D.perfil && h('div', { class: 'aviso' }, 'Esta cuenta no tiene descripción, y las ideas salen genéricas. ', boton('Escribirla', () => ir('cuentas'), 'm')),
    h('div', { class: 'panel fila', style: 'margin-bottom:14px' }, 'Tema', campoTema(temaIdea, { placeholder: 'Opcional', oninput: (e) => { temaIdea = e.target.value; } }),
      boton(ocupado ? 'Pensando...' : 'Pedir 6 ideas', () => trabajando(async () => {
        if (!claves.gemini) { ir('cuentas'); throw new Error('Primero pon tu clave de Gemini.'); }
        const l = await pedir('sugerir', { perfil: D.perfil, tema: temaIdea.trim(), cantidad: 6, textos: D.textos, captions: D.captions, ideas: D.ideas, reels: D.reels.filter((r) => !r.hablado).map(({ diseno, ...r }) => r) });
        l.forEach((x) => C.ideas.push({ ...x, id: id() })); await guardar();
      }), 'p', { disabled: ocupado })),
    h('p', { class: 'suave' }, medidos >= 20 ? `Ya usa los resultados de ${medidos} reels publicados.` : `Por ahora se guía por tus gustos. Empezará a usar vistas, compartidos y guardados cuando haya 20 reels medidos (van ${medidos}).`),
    h('div', { class: 'lista' }, nuevas.map((i) => h('div', { class: 'item' }, h('div', {}, h('strong', { class: 't' }, i.texto), h('div', { class: 't suave', style: 'margin-top:6px' }, i.caption), i.porQue && h('div', { style: 'margin-top:6px;font-size:13px' }, i.porQue)),
      h('div', { class: 'fila' }, boton('Usar', () => usar(i), 'm p'), boton('Me gusta', () => votar(i, 1), 'm'), boton('No me gusta', () => votar(i, -1), 'm'))))),
    votadas.length > 0 && [h('h2', {}, 'Tu retroalimentación'), h('div', { class: 'lista' }, votadas.map((i) => h('div', { class: 'item' }, h('div', { class: 't' }, i.texto, i.motivo && h('div', { class: 'suave' }, i.motivo)),
      h('div', { class: 'fila' }, h('span', { class: i.voto > 0 ? 'ok' : 'mal' }, i.textoId ? 'La usaste' : i.voto > 0 ? 'Te gustó' : 'No te gustó'), i.voto > 0 && !i.textoId && boton('Usar', () => usar(i), 'm'), !i.textoId && boton('Cambiar', seguro(() => cambiar(() => { delete i.voto; delete i.motivo; })), 'm')))))],
  ];
}

// ---------- cuentas ----------
async function traerCanales() {
  let falla = null; const l = [];
  for (const b of claves.buffers) {
    try { l.push(...await pedir('canales', b)); } catch (e) { falla ||= e; l.push(...G.canales.filter((c) => (c.buffer || 'buffer') === b)); }
  }
  G.canales = l.filter((c, i) => l.findIndex((x) => x.id === c.id) === i);
  for (const c of G.cuentas) if (G.canales.length) c.destinos = c.destinos.filter(canalDe);
  // si solo hay una cuenta y un canal no hay nada que preguntar
  if (G.cuentas.length === 1 && G.canales.length === 1) D.destinos = [G.canales[0].id];
  await guardar();
  if (falla) throw falla;
}
const nombreBuffer = (b) => (claves.buffers.length > 1 ? `Buffer ${claves.buffers.indexOf(b) + 1}` : 'Buffer');
async function conectarBuffer(valor) {
  const b = claves.buffers.length ? 'buffer-' + Math.random().toString(36).slice(2, 8) : 'buffer';
  await pedir('guardarClave', b, valor);
  let nuevos;
  try {
    nuevos = await pedir('canales', b);
    if (nuevos.some((c) => G.canales.some((x) => x.id === c.id && claves.buffers.includes(x.buffer || 'buffer')))) throw new Error('Esa clave es de una cuenta de Buffer que ya está conectada. Cierra sesión en Buffer, entra con la otra cuenta y crea su clave.');
  } catch (e) { await pedir('guardarClave', b, ''); throw e; }
  claves.buffers.push(b); await traerCanales();
  avisar(nuevos.length ? `Conectada, con ${nuevos.map(nombreCanal).join(', ')}.` : 'Conectada, pero todavía no tiene redes. Agrégalas en Buffer y pulsa Buscar mis redes.', !nuevos.length);
}
async function quitarBuffer(b) {
  if (todos().some((r) => Object.entries(r.envios || {}).some(([i, e]) => ['cola', 'enviando', 'programado', 'revisar'].includes(e.estado) && (canalDe(i)?.buffer || 'buffer') === b))) throw new Error('Esta cuenta de Buffer tiene reels en el calendario. Cancélalos primero.');
  if (!await confirmar(`¿Desconectar ${nombreBuffer(b)} de esta computadora? Tu cuenta de Buffer no se borra.`, 'Desconectar')) return;
  await pedir('guardarClave', b, ''); claves.buffers = claves.buffers.filter((x) => x !== b);
  G.canales = G.canales.filter((c) => (c.buffer || 'buffer') !== b);
  for (const c of G.cuentas) c.destinos = c.destinos.filter(canalDe);
  await cambiar();
}
function vCuentas() {
  const enlace = (t, k) => boton(t, seguro(() => pedir('abrir', k)), 'm');
  const clave = (n, guardarla) => {
    const i = h('input', { type: 'password', placeholder: 'Pega la clave aquí', autocomplete: 'off', style: 'width:320px', 'aria-label': 'Clave de ' + n });
    return h('div', { class: 'fila' }, i, boton('Conectar', () => trabajando(async () => {
      if (!i.value.trim()) throw new Error('Pega la clave primero.');
      if (guardarla) await guardarla(i.value); else { await pedir('guardarClave', n, i.value); claves[n] = true; }
      i.value = '';
    }), 'p', { disabled: ocupado }));
  };
  const quitar = (n) => boton('Desconectar', seguro(async () => { if (!await confirmar('¿Borrar esta clave de la computadora?', 'Borrar clave')) return; await pedir('guardarClave', n, ''); claves[n] = false; await cambiar(); }), 'm quitar');
  const traer = async () => {
    await traerCanales();
    if (!G.canales.length) avisar('Buffer está conectado, pero no tiene ninguna red. Agrégala en Buffer y pulsa Buscar mis redes.', true);
  };
  const usaIG = G.canales.filter((c) => c.service === 'instagram' && D.destinos.includes(c.id));
  const canalFila = (c) => h('div', { class: 'item' }, h('label', { class: 'check' }, h('input', { type: 'checkbox', checked: D.destinos.includes(c.id), onchange: seguro((e) => cambiar(() => { D.destinos = e.target.checked ? [...D.destinos, c.id] : D.destinos.filter((i) => i !== c.id); })) }),
    h('span', {}, h('strong', {}, nombreCanal(c)), claves.buffers.length > 1 && h('span', { class: 'suave' }, ' en ' + nombreBuffer(c.buffer || 'buffer')), (c.isDisconnected || c.isLocked) && h('span', { class: 'mal' }, ' Buffer perdió la conexión. Vuelve a conectarla en Buffer.'))),
  c.service === 'pinterest' && c.tableros?.length > 0 && h('select', { 'aria-label': 'Tablero', onchange: seguro((e) => cambiar(() => { G.tableros[c.id] = e.target.value; })) }, c.tableros.map((t) => h('option', { value: t.serviceId, selected: t.serviceId === (G.tableros[c.id] || c.tableros[0].serviceId) }, t.name))));
  const modo = (c) => { const op = (valor, titulo, ...detalle) => h('label', { class: 'opcion' }, h('input', { type: 'radio', name: 'modo' + c.id, checked: !!G.avisoTelefono[c.id] === valor, onchange: seguro(() => cambiar(() => { G.avisoTelefono[c.id] = valor; })) }), h('div', {}, h('strong', {}, titulo), detalle));
    return h('div', { style: 'margin-top:14px' }, h('strong', {}, `La canción en ${c.name}`),
      c.type === 'profile' ? h('div', { class: 'aviso' }, 'Este Instagram es personal, así que Buffer solo puede avisarte al teléfono. Cámbialo a cuenta profesional para que publique solo.') : [
        op(false, 'Buffer publica solo', h('div', { class: 'suave' }, 'Pone la canción que enlaces en Canciones. Para eso, este Instagram tiene que estar unido a Facebook en Buffer.')),
        op(true, 'Buffer me avisa y la canción la pongo yo', h('div', { class: 'suave' }, 'No necesita Facebook. A la hora elegida, la app de Buffer te avisa en el teléfono con el video y el nombre de la canción. Abres Instagram desde ahí, agregas la canción y publicas.'),
          G.avisoTelefono[c.id] && !c.hasActiveMemberDevice && h('div', { class: 'mal' }, 'Buffer todavía no tiene tu teléfono. Instala su app, entra con tu cuenta, acepta las notificaciones y pulsa Buscar mis redes.'))],
      !esAviso(c) && h('details', {}, h('summary', {}, 'Cómo unir este Instagram a Facebook'), h('ol', {},
        h('li', {}, 'Crea una página de Facebook, si no tienes. Cada Instagram necesita su propia página. ', enlace('Crear página', 'facebookPagina')),
        h('li', {}, 'En Facebook, pulsa tu foto arriba a la derecha, elige "Ver todos los perfiles" y entra a esa página.'),
        h('li', {}, 'Abre las cuentas vinculadas, pulsa "Conectar cuenta" y entra con este Instagram. ', enlace('Abrir vinculadas', 'facebookInstagram')),
        h('li', {}, 'En Buffer, abre los canales, pulsa los tres puntos de este Instagram y elige "Link Account to Facebook". No borres el canal. ', enlace('Abrir canales', 'bufferCanales')),
        h('li', {}, 'Entra con el Facebook que administra la página y deja marcados todos los permisos y todas las páginas.'),
        h('li', {}, 'Vuelve aquí, entra a Canciones y pulsa "Enlazar con Instagram".')))); };
  return [
    h('h1', {}, 'Cuentas'), h('p', { class: 'suave' }, 'Tus claves quedan cifradas en esta computadora. No se suben a ningún otro lugar.'),
    h('div', { class: 'panel' }, h('div', { class: 'fila fin' }, h('h2', { style: 'margin:0' }, 'Cuenta de trabajo'), boton('Agregar otra cuenta', nuevaCuenta, 'm')),
      h('p', { class: 'suave', style: 'margin-top:8px' }, 'Usa una por cada público. Cada una guarda por separado sus videos, textos, captions, canciones, ideas y calendario. Se cambia arriba a la izquierda.'),
      h('div', { class: 'fila' }, h('label', { class: 'campo', style: 'margin:0' }, 'Nombre', h('input', { value: D.nombre, style: 'width:320px', onchange: seguro((e) => cambiar(() => { D.nombre = e.target.value.trim() || D.nombre; })) })), G.cuentas.length > 1 && boton('Borrar esta cuenta', seguro(quitarCuenta), 'm quitar')),
      h('label', { class: 'campo', style: 'margin:16px 0 0' }, 'Cuéntale a la IA quién eres en esta cuenta y a quién le hablas', h('textarea', { rows: 4, value: D.perfil, onchange: seguro(async (e) => { D.perfil = e.target.value.trim(); await guardar(); avisar('Guardado.'); }) }))),
    h('div', { class: 'panel', style: 'margin-top:16px' }, h('h2', { style: 'margin-top:0' }, '1. Buffer y tus redes'),
      claves.buffers.length ? [h('div', { class: 'lista' }, claves.buffers.map((b) => { const l = G.canales.filter((c) => (c.buffer || 'buffer') === b); return h('div', { class: 'item' }, h('div', {}, h('span', { class: 'ok' }, nombreBuffer(b) + ' conectado'), h('div', { class: 'suave' }, l.length ? l.map(nombreCanal).join(', ') : 'Sin redes todavía')), boton('Desconectar', seguro(() => quitarBuffer(b)), 'm quitar', { disabled: ocupado })); })),
        h('div', { class: 'fila', style: 'margin-top:12px' }, boton('Buscar mis redes', () => trabajando(traer), 'm', { disabled: ocupado }), enlace('Abrir canales en Buffer', 'bufferCanales')),
        h('details', {}, h('summary', {}, 'Agregar otra cuenta de Buffer'), h('ol', {},
          h('li', {}, 'Abre Buffer en una ventana privada del navegador, o cierra la sesión que tengas, para no mezclar las cuentas.'),
          h('li', {}, 'Entra o crea la otra cuenta con un correo distinto y agrega ahí sus redes. ', enlace('Abrir Buffer', 'buffer')),
          h('li', {}, 'En esa misma ventana crea su clave de API con todos los permisos, cópiala y pégala aquí.'),
          h('li', {}, 'No conectes la misma red en dos cuentas de Buffer.')), clave('buffer', conectarBuffer))] : [h('ol', {},
        h('li', {}, 'Crea una cuenta gratis en Buffer. ', enlace('Abrir Buffer', 'buffer')),
        h('li', {}, 'Agrega ahí tus redes: Instagram, TikTok, YouTube, Facebook y las que uses. ', enlace('Abrir canales', 'bufferCanales')),
        h('li', {}, 'Crea una clave de API con todos los permisos marcados, cópiala y pégala aquí. ', enlace('Abrir claves', 'bufferClave'))), clave('buffer', conectarBuffer)],
      claves.buffers.length > 0 && [h('h2', {}, `Dónde publica ${D.nombre}`), h('p', { class: 'suave' }, 'Marca las redes normales de esta cuenta. En el Calendario puedes cambiarlas en cada reel. Cada cuenta gratis de Buffer admite 3 redes, contando cada Instagram por separado.'),
        G.canales.length ? h('div', { class: 'lista' }, G.canales.map(canalFila)) : h('p', {}, 'Todavía no hay redes. Agrégalas en Buffer y pulsa Buscar mis redes.'), usaIG.map(modo)]),
    h('div', { class: 'panel', style: 'margin-top:16px' }, h('h2', { style: 'margin-top:0' }, '2. Ideas con Gemini'),
      claves.gemini ? h('div', { class: 'fila' }, h('span', { class: 'ok' }, 'Gemini conectado'), quitar('gemini')) : [h('ol', {}, h('li', {}, 'Entra con tu cuenta de Google y crea una clave gratis. ', enlace('Abrir Gemini', 'gemini')), h('li', {}, 'Cópiala y pégala aquí.')), clave('gemini')],
      h('p', { class: 'suave', style: 'margin:10px 0 0;font-size:13px' }, 'Al pedir ideas se envían a Gemini la descripción de la cuenta, tus textos, captions, votos y resultados. Nunca tus videos.')),
    h('div', { class: 'panel', style: 'margin-top:16px' }, h('h2', { style: 'margin-top:0' }, '3. Subtítulos con Whisper'),
      claves.whisper ? h('div', { class: 'fila' }, h('span', { class: 'ok' }, 'Whisper conectado'), quitar('whisper')) : [h('ol', {}, h('li', {}, 'Whisper se usa gratis a través de Groq. Crea una cuenta, pulsa "Create API Key" y ponle cualquier nombre. ', enlace('Abrir Groq', 'whisper')), h('li', {}, 'Copia la clave y pégala aquí.')), clave('whisper')],
      h('p', { class: 'suave', style: 'margin:10px 0 0;font-size:13px' }, 'Solo se envía el audio del video, no la imagen. El plan gratis alcanza para unas 2 horas de audio al día.')),
  ];
}

// ---------- actualizar ----------
let version = '', versionNueva = '', bajando = null;
const buscarActualizacion = seguro(async () => {
  if (bajando !== null) return;
  if (ocupado || importando.length) return avisar('Espera a que termine lo que está en curso.');
  avisar('Buscando actualizaciones...');
  const r = await pedir('buscarActualizacion');
  versionNueva = r.hay ? r.version : ''; pintar();
  if (!r.hay) return avisar(`Ya tienes la versión más nueva (${r.actual}).`);
  if (!r.puede) return avisar(`Hay una versión ${r.version} publicada. Esta copia es la del proyecto y no se actualiza desde aquí.`);
  if (!await confirmar(`Hay una versión nueva: ${r.version}. ${r.notas} La app se cerrará y se abrirá sola. Tus videos y textos se conservan.`, 'Actualizar ahora')) return;
  if (ocupado) return avisar('Espera a que termine lo que está en curso.');
  cerrarEditor(); if (vista === 'editor') vista = 'crear';
  ocupado = true; bajando = 0; pintar();
  try { await guardar(); await pedir('instalarActualizacion'); avisar('Lista. Reabriendo la app...'); } finally { bajando = null; ocupado = false; pintar(); }
});

// ---------- navegación ----------
const VISTAS = { videos: ['Videos', vVideos], textos: ['Textos', vTextos], captions: ['Captions', vCaptions], canciones: ['Canciones', () => vCanciones()], estilos: ['Fuentes y fondos', vEstilos], crear: ['Crear reels', vCrear], subtitulos: ['Subtítulos', () => vSubtitulos()], calendario: ['Calendario', vCalendario], ideas: ['Ideas', vIdeas], cuentas: ['Cuentas', vCuentas], editor: ['Editor', () => [editor.raiz]] };
function ir(v) { if (vista === 'editor' && v !== 'editor') cerrarEditor(); vista = v; pintar(); $('#vista').scrollTop = 0; }
const vistaEditor = () => vista === 'editor';
// al cambiar de cuenta no debe quedar en pantalla nada de la anterior
function reiniciarPantallas() { filtro = 'propuesto'; avisosCrear = []; temaIdea = ''; borradorTexto = null; borradorCaption = null; reparto = null; }
function pintar() {
  const n = { canciones: D.canciones.length, subtitulos: D.reels.filter((r) => r.estado === 'borrador').length, videos: D.videos.filter((v) => !v.hablado).length, textos: D.textos.length, captions: D.captions.length, crear: D.reels.filter((r) => r.estado === 'propuesto').length, calendario: D.reels.filter((r) => ['elegido', 'cola', 'programado', 'revisar', 'error'].includes(r.estado)).length };
  $('#menu').replaceChildren(h('strong', {}, 'Estudio Reels'), h('label', { class: 'cuenta' }, 'Cuenta', h('select', { onchange: (e) => { if (e.target.value) return usarCuenta(e.target.value); pintar(); nuevaCuenta(); } }, G.cuentas.map((c) => h('option', { value: c.id, selected: c === D }, c.nombre)), h('option', { value: '' }, 'Agregar otra cuenta...'))), ...Object.entries(VISTAS).filter(([k]) => k !== 'editor').flatMap(([k, [t]]) => [k === 'crear' || k === 'ideas' ? h('hr') : null,
    h('button', { type: 'button', 'aria-current': k === (vista === 'editor' ? editor.volver : vista) ? 'page' : null, onclick: () => ir(k) }, t, n[k] ? h('span', {}, String(n[k])) : null)]).filter(Boolean),
    h('button', { type: 'button', class: 'actualizar', title: `Versión ${version}`, onclick: buscarActualizacion }, bajando === null ? 'Actualizar' : 'Actualizando', h('span', {}, bajando !== null ? Math.round(bajando * 100) + '%' : versionNueva ? 'Hay nueva' : version)));
  const y = $('#vista').scrollTop;
  $('#vista').classList.toggle('en-editor', vista === 'editor');
  $('#vista').replaceChildren(...[VISTAS[vista][1](), h('datalist', { id: 'temas' }, temas().map((t) => h('option', { value: t })))].flat(4).filter((x) => x instanceof Node));
  $('#vista').scrollTop = y;
}
puente.alAvanzar(({ origen, p }) => {
  if (origen === 'actualizacion') { bajando = p; const s = document.querySelector('.actualizar span'); if (s) s.textContent = Math.round(p * 100) + '%'; return; }
  for (const s of document.querySelectorAll('.progreso')) s.textContent = Math.round(p * 100) + '%';
  const x = importando.find((i) => i.r === origen); if (x) x.p = p;
  const b = [...document.querySelectorAll('.barra')].find((e) => e.dataset.origen === origen); if (b) b.firstChild.style.width = p * 100 + '%';
});
(async () => {
  const r = await pedir('leer');
  base = r.base; claves = r.claves; version = r.version;
  G = Datos.migrar(r.datos, id); D = G.cuentas.find((c) => c.id === G.activa);
  // si la app se cerró a mitad de un envío no sabemos si llegó: que ella lo confirme
  for (const x of todos()) {
    for (const e of Object.values(x.envios || {})) if (e.estado === 'enviando') Object.assign(e, { estado: 'revisar', error: 'La app se cerró mientras lo enviaba. Mira en Buffer si quedó.' });
    resumir(x);
  }
  await Promise.all(fuentes().map((f) => cargarFuente(f).catch(() => avisar(`No se pudo cargar la fuente ${f.nombre}.`, true))));
  pintar();
  window.listo = true;
  const revisar = () => { if (!ocupado && vista !== 'editor' && G.canales.length && claves.buffers.length && !document.querySelector('dialog') && !/INPUT|TEXTAREA|SELECT/.test(document.activeElement?.tagName)) trabajando(moverCola); };
  pedir('buscarActualizacion').then((x) => { if (x.hay) { versionNueva = x.version; if (!document.querySelector('dialog') && vista !== 'editor') pintar(); } }).catch(() => {});
  if (claves.buffers.length) traerCanales().then(() => { if (!document.querySelector('dialog') && vista !== 'editor') pintar(); }).catch(() => {}).then(revisar);
  setInterval(revisar, 60 * 6e4); // Buffer gratis: 1000 peticiones al mes por red
})().catch((e) => avisar(e.message, true));
