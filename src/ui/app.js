/* global Estilos, Sorteo, Texto, puente */
const { FUENTES, FONDOS } = Estilos;
const $ = (s) => document.querySelector(s);
const VACIO = {
  videos: [], textos: [], captions: [], hashtags: '', reels: [], ideas: [], fuentesPropias: [],
  favFuentes: ['LibreCaslonCondensed'], favFondos: ['blanco'], canal: null, cancion: null, audioPropio: null, sonido: false, perfil: '',
};
let D = structuredClone(VACIO), base = '', claves = {}, vista = 'videos', filtro = 'propuesto', temaIdea = '', importando = [], ocupado = false;
let verCanales = null, verCanciones = null, avisosCrear = [];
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
const guardar = () => pedir('guardar', D);
const fuentes = () => [...FUENTES, ...D.fuentesPropias];
const fuenteDe = (i) => fuentes().find((f) => f.id === i) || FUENTES[0];
const fondoDe = (i) => FONDOS.find((f) => f.id === i) || FONDOS[0];
const por = (lista, i) => D[lista].find((x) => x.id === i);
const frase = (t) => (t ? t.cajas.map((c) => c.t).join('\n') : '');
const temas = () => [...new Set([...D.textos, ...D.captions].map((x) => x.tema).filter(Boolean))].sort();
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
  const v = por('videos', reel.videoId), t = por('textos', reel.textoId), f = fuenteDe(reel.fuente);
  const g = v && t ? Texto.acomodar(lienzo, t, f, v.zonas) : null;
  return g && Texto.deGrupos(g, f, fondoDe(reel.fondo));
}
// tramo del video que se usa
function tramoDe(reel) {
  const total = por('videos', reel.videoId)?.dur || 0;
  const a = reel.diseno?.inicio || 0, b = Math.min(total, reel.diseno?.fin ?? total);
  return { a, b, dur: b - a };
}
// el texto que lleva el reel, con los cambios hechos en el editor
const textoDe = (reel) => (reel.diseno ? { cajas: reel.diseno.cajas.filter((c) => c.t.trim()) } : por('textos', reel.textoId));

function escena(reel, { video = true } = {}) {
  const c = h('canvas', { width: 540, height: 960 });
  const ctx = c.getContext('2d'); ctx.scale(0.5, 0.5);
  const cajas = cajasDe(reel), tramo = tramoDe(reel);
  const dib = (t) => { ctx.clearRect(0, 0, 1080, 1920); if (cajas) Texto.dibujarCajas(ctx, cajas, t); };
  dib();
  const caja = h('div', { class: 'escena' }, h('img', { src: urlVideo(reel.videoId, 'jpg'), alt: '', loading: 'lazy' }), c);
  if (!cajas) caja.append(h('span', { class: 'marca' }, 'El texto no cabe'));
  if (video) {
    let v = null, r = 0;
    const paso = () => { if (!v) return; if (v.currentTime >= tramo.b) v.currentTime = tramo.a; dib(v.currentTime); r = requestAnimationFrame(paso); };
    caja.onmouseenter = () => {
      v = h('video', { src: urlVideo(reel.videoId, 'mp4'), muted: true, loop: true, autoplay: true });
      v.currentTime = tramo.a; c.before(v); paso();
    };
    caja.onmouseleave = () => { cancelAnimationFrame(r); v?.remove(); v = null; dib(); };
  }
  return caja;
}
async function fabricar(reel) {
  const v = por('videos', reel.videoId), cajas = cajasDe(reel), tramo = tramoDe(reel);
  if (!v) throw new Error('El video de fondo ya no está.');
  if (!cajas) throw new Error('El texto no cabe en las zonas de este video. Edita el reel, cambia la fuente o amplía la zona.');
  const capas = [];
  for (const k of Texto.enCapas(cajas)) {
    const hasta = k.hasta === null ? null : k.hasta - tramo.a;
    if (k.desde >= tramo.b || (hasta !== null && hasta <= 0)) continue;
    const c = new OffscreenCanvas(1080, 1920);
    Texto.dibujarCajas(c.getContext('2d'), k.cajas);
    capas.push({ desde: Math.max(0, k.desde - tramo.a), hasta, png: new Uint8Array(await (await c.convertToBlob({ type: 'image/png' })).arrayBuffer()) });
  }
  const musica = D.audioPropio && { id: D.audioPropio.id, desde: desdeDe(reel) };
  return pedir('crearVideo', { id: reel.id, videoId: v.id, capas, sonido: D.sonido, dur: tramo.dur, inicio: tramo.a, audio: v.audio, musica });
}
const captionDe = (r) => r.caption ?? Sorteo.armarCaption(por('captions', r.captionId), textoDe(r), D.hashtags);

// ---------- audio propio ----------
const minuto = (s) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;
// segundo de la canción donde empieza este reel: el suyo, o el general
const desdeDe = (r) => (r?.audio && r.audio.id === D.audioPropio?.id ? r.audio.desde : D.audioPropio?.desde || 0);
async function subirAudio() {
  const a = await pedir('agregarAudio');
  if (!a) return;
  await cambiar(() => { D.audioPropio = a; });
  elegirFragmento();
}
// Con un reel, cambia solo ese y lo muestra sonando. Sin reel, cambia el fragmento de todos.
function elegirFragmento(reel) {
  const a = D.audioPropio, v = reel && por('videos', reel.videoId);
  const largo = v ? tramoDe(reel).dur : Math.max(5, ...D.videos.map((x) => x.dur));
  const tope = Math.max(0, a.dur - largo);
  let desde = Math.min(desdeDe(reel), tope), alto = 0;
  const son = h('audio', { src: `${base}/audios/${a.id}.m4a`, preload: 'auto' });
  const vid = v && h('video', { src: urlVideo(v.id, 'mp4'), muted: true });
  const caja = v && escena(reel, { video: false });
  if (caja) caja.querySelector('img').replaceWith(vid);
  const marca = h('i'), aguja = h('b'), hora = h('strong');
  const onda = h('div', { class: 'onda', style: `background-image:url("${base}/audios/${a.id}.png")` }, marca, aguja);
  const barra = h('input', { type: 'range', min: 0, max: tope, step: 0.1, value: desde, 'aria-label': 'Inicio del fragmento', oninput: () => mover(+barra.value) });
  const dibujar = () => {
    marca.style.left = (desde / a.dur) * 100 + '%'; marca.style.width = Math.min(100, (largo / a.dur) * 100) + '%';
    hora.textContent = `Suena de ${minuto(desde)} a ${minuto(Math.min(a.dur, desde + largo))}`;
    barra.value = desde;
  };
  const parar = () => { cancelAnimationFrame(alto); son.pause(); vid?.pause(); aguja.hidden = true; bOir.textContent = 'Escuchar'; };
  const paso = () => {
    aguja.style.left = (son.currentTime / a.dur) * 100 + '%';
    if (son.currentTime >= desde + largo || son.ended) return parar();
    alto = requestAnimationFrame(paso);
  };
  const oir = async () => {
    if (!son.paused) return parar();
    son.currentTime = desde; if (vid) { vid.currentTime = tramoDe(reel).a; vid.play(); }
    await son.play(); aguja.hidden = false; bOir.textContent = 'Parar'; paso();
  };
  const mover = (s) => { const sonaba = !son.paused; parar(); desde = Math.round(Math.min(tope, Math.max(0, s)) * 10) / 10; dibujar(); if (sonaba) seguro(oir)(); };
  const bOir = boton('Escuchar', seguro(oir), 'p');
  onda.onclick = (e) => { const r = onda.getBoundingClientRect(); mover(((e.clientX - r.left) / r.width) * a.dur); };
  const d = h('dialog', { onclose: () => { parar(); d.remove(); } }, h('div', { class: caja ? 'fragmento' : '' }, caja && h('div', {}, caja), h('div', { style: 'width:min(620px,70vw)' },
    h('h1', {}, reel ? 'Audio de este reel' : 'Parte de la canción'), h('p', { class: 'suave' }, `${a.nombre}. Pulsa sobre la onda o mueve la barra para elegir dónde empieza.`),
    onda, barra, h('div', { class: 'fila', style: 'margin:8px 0 14px' }, hora),
    h('div', { class: 'fila' }, bOir, boton('Medio segundo antes', () => mover(desde - 0.5), 'm'), boton('Medio segundo después', () => mover(desde + 0.5), 'm')),
    h('p', { class: 'suave', style: 'margin-top:16px' }, reel ? 'Solo cambia este reel.' : 'Se usa en todos los reels. En cada uno puedes elegir otra parte desde Crear reels.'),
    h('div', { class: 'fila' }, boton('Guardar', seguro(async () => { d.close(); await cambiar(() => { if (reel) reel.audio = { id: a.id, desde }; else a.desde = desde; }); }), 'p'),
      reel?.audio && boton('Usar la parte general', seguro(async () => { d.close(); await cambiar(() => { delete reel.audio; }); })), boton('Cancelar', () => d.close())))));
  document.body.append(d); d.showModal(); aguja.hidden = true; dibujar();
}

// ---------- videos ----------
const zonaLista = (v) => v.zonas.ok.length > 0;
async function importarVideos() {
  const rutas = await pedir('elegirVideos');
  if (!rutas.length) return;
  importando = rutas.map((r) => ({ r, p: 0 })); pintar();
  const nuevos = [];
  for (const x of [...importando]) {
    try {
      const v = { ...(await pedir('importar', x.r)), zonas: { ok: [], no: [] } };
      D.videos.push(v); nuevos.push(v); await guardar();
    } catch (e) { avisar(`${x.r.split(/[\\/]/).pop()}: ${e.message}`, true); }
    importando = importando.filter((y) => y !== x); pintar();
  }
  if (nuevos.length) editarZonas(nuevos[0]);
}
function vVideos() {
  return [
    h('div', { class: 'cabeza' }, h('div', {}, h('h1', {}, 'Videos de fondo'),
      h('p', { class: 'suave' }, 'Sube tus videos sin texto y marca en cada uno dónde se puede escribir.')),
    boton('Agregar videos', seguro(importarVideos), 'p', { disabled: importando.length > 0 })),
    importando.map((x) => h('div', { class: 'panel', style: 'margin-bottom:10px' }, h('div', {}, 'Preparando ' + x.r.split(/[\\/]/).pop()),
      h('div', { class: 'barra', 'data-origen': x.r }, h('i', { style: `width:${x.p * 100}%` })))),
    !D.videos.length && !importando.length ? h('div', { class: 'vacio' }, h('p', {}, 'Todavía no hay videos.'), boton('Agregar videos', seguro(importarVideos), 'p')) :
      h('div', { class: 'videos' }, D.videos.map((v) => h('div', { class: 'carta' },
        h('div', { class: 'escena' }, h('img', { src: urlVideo(v.id, 'jpg'), alt: v.nombre }), dibujoZonas(v.zonas)),
        h('div', { class: 'cuerpo' }, h('div', { class: 'nombre', title: v.nombre }, v.nombre),
          h('div', { class: zonaLista(v) ? 'ok' : 'mal' }, zonaLista(v) ? 'Zonas listas' : 'Falta marcar zonas'),
          h('div', { class: 'fila' }, boton('Marcar zonas', () => editarZonas(v), 'm ' + (zonaLista(v) ? '' : 'p')),
            boton('Quitar', seguro(() => quitarVideo(v)), 'm quitar')))))),
  ];
}
async function quitarVideo(v) {
  if (D.reels.some((r) => r.videoId === v.id && ['elegido', 'cola', 'enviando', 'revisar'].includes(r.estado))) throw new Error('Este video está en el calendario. Quita primero esos reels.');
  if (!await confirmar(`¿Quitar "${v.nombre}" de la app? Tu archivo original no se toca.`, 'Quitar')) return;
  await pedir('borrarVideo', v.id);
  await cambiar(() => {
    D.videos = D.videos.filter((x) => x !== v);
    D.reels = D.reels.filter((r) => r.videoId !== v.id || ['programado', 'publicado'].includes(r.estado));
  });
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
  const sig = D.videos.find((x) => x !== v && !zonaLista(x));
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
      boton('Agregar fuente propia', seguro(async () => { const f = await pedir('agregarFuente'); if (!f) return; try { await cargarFuente(f); } catch { throw new Error('Ese archivo de fuente no se pudo leer.'); } await cambiar(() => { D.fuentesPropias.push(f); D.favFuentes.push(f.id); }); }))),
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
  const videos = D.videos.filter(zonaLista), falta = [];
  if (!videos.length) falta.push('un video con zonas marcadas');
  if (!D.textos.length) falta.push('un texto');
  if (!D.captions.length) falta.push('un caption');
  if (falta.length) throw new Error('Falta ' + falta.join(', ') + '.');
  const memo = new Map();
  const { reels, avisos } = Sorteo.sortear({
    videos, textos: D.textos, captions: D.captions, cantidad, previos: D.reels,
    fuentes: (D.favFuentes.length ? D.favFuentes : fuentes().map((f) => f.id)).filter((f) => fuentes().some((x) => x.id === f)),
    fondos: D.favFondos.length ? D.favFondos : FONDOS.map((f) => f.id),
    cabe: (v, t, f) => { const k = v + t.id + f; if (!memo.has(k)) memo.set(k, !!Texto.acomodar(lienzo, t, fuenteDe(f), por('videos', v).zonas)); return memo.get(k); },
  });
  avisosCrear = [...avisos];
  const sin = D.videos.length - videos.length;
  if (sin) avisosCrear.push(`${sin} videos no se usaron porque les falta marcar zonas.`);
  filtro = 'propuesto';
  return cambiar(() => reels.forEach((r) => D.reels.push({ ...r, id: id(), estado: 'propuesto' })));
}
function editarCaption(r) {
  const area = h('textarea', { rows: 18, value: captionDe(r), style: 'width:560px' });
  const largo = h('span', { class: 'suave' });
  const contar = () => { const n = area.value.length + (area.value.match(/\n/g) || []).length; largo.textContent = `${n} de 2200`; largo.className = n > 2200 ? 'mal' : 'suave'; };
  area.oninput = contar; contar();
  const d = h('dialog', { onclose: () => d.remove() }, h('h1', {}, 'Caption de este reel'), area, h('div', { class: 'fila fin', style: 'margin-top:12px' }, largo,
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
        h('div', { class: 'fila' }, r.estado !== 'elegido' && boton('Elegir', seguro(() => { if (!cajasDe(r)) throw new Error('El texto no cabe. Pulsa Editar para acomodarlo a mano.'); return cambiar(() => { r.estado = 'elegido'; }); }), 'm p'),
          boton('Editar', () => abrirEditor(r), 'm'),
          boton('Caption', () => editarCaption(r), 'm'),
          D.audioPropio && boton('Audio', () => elegirFragmento(r), 'm'),
          r.estado !== 'descartado' && boton('Descartar', seguro(() => cambiar(() => { r.estado = 'descartado'; delete r.fecha; })), 'm quitar')))))),
  ];
}

// ---------- calendario ----------
const ESTADOS = { elegido: 'Sin enviar', cola: 'Espera turno', enviando: 'Enviando', programado: 'Programado', publicado: 'Publicado', revisar: 'Revisar en Buffer', error: 'Falló' };
let reparto = null;
async function sincronizar() {
  if (!D.canal || !claves.buffer) return 0;
  const posts = await pedir('publicaciones', D.canal), m = new Map(posts.map((p) => [p.id, p]));
  for (const r of D.reels) {
    const p = r.bufferId && m.get(r.bufferId);
    if (!p) continue;
    if (p.status === 'sent') r.estado = 'publicado';
    if (p.status === 'error') { r.estado = 'error'; r.error = p.error?.message || 'Instagram lo rechazó'; }
    if (p.dueAt) r.fecha = p.dueAt;
    if (p.externalLink) r.enlace = p.externalLink;
    if (p.metrics?.length) r.metricas = Object.fromEntries(p.metrics.map((x) => [x.type, x.value]));
  }
  await guardar();
  return posts.filter((p) => p.status === 'scheduled' || p.status === 'sending').length;
}
// Envía a Buffer los que esperan turno, por orden de fecha, hasta llenar los espacios del plan.
async function moverCola() {
  let llenos = await sincronizar();
  const limite = D.canal?.limite || 10;
  for (const r of D.reels.filter((x) => x.estado === 'cola').sort((a, b) => a.fecha.localeCompare(b.fecha))) {
    if (llenos >= limite) break;
    if (new Date(r.fecha) < Date.now() + 5 * 6e4) { r.estado = 'elegido'; r.error = 'La fecha ya pasó. Pon otra.'; continue; }
    r.estado = 'enviando'; delete r.error; await guardar(); pintar();
    try {
      await fabricar(r);
      const post = await pedir('enviar', { id: r.id, canal: D.canal, caption: captionDe(r), fecha: r.fecha, cancion: D.cancion, audioPropio: !!D.audioPropio });
      r.bufferId = post.id; r.estado = 'programado'; r.caption = captionDe(r); llenos++;
    } catch (e) {
      r.estado = e.dudoso ? 'revisar' : 'elegido';
      r.error = e.dudoso ? 'Se cortó la conexión al programar. Mira en Buffer si quedó antes de enviarlo otra vez.' : e.message;
      await guardar(); throw e;
    }
    await guardar(); pintar();
  }
  await guardar();
}
const programar = (lista) => trabajando(async () => {
  if (!claves.buffer || !D.canal) { ir('cuentas'); throw new Error('Primero conecta Buffer e Instagram.'); }
  const sinFecha = lista.filter((r) => !r.fecha);
  if (sinFecha.length) throw new Error('Pon fecha y hora antes de programar.');
  if (lista.some((r) => { const t = captionDe(r); return t.length + (t.match(/\n/g) || []).length > 2200; })) throw new Error('Un caption pasa de 2200 caracteres. Acórtalo primero.');
  if (!D.cancion && !await confirmar(D.audioPropio ? 'No has elegido la canción de Instagram en Cuentas. Tu audio sonará, pero no saldrá el enlace a la canción. ¿Programar así?' : 'No has elegido tu canción en Cuentas. ¿Programar sin música?', 'Programar así')) return;
  lista.forEach((r) => { r.estado = 'cola'; });
  await guardar(); await moverCola();
  const q = D.reels.filter((r) => r.estado === 'cola').length;
  avisar(q ? `Listo. ${q} esperan turno y se enviarán cuando Buffer tenga espacio y abras la app.` : 'Listo, quedaron programados en Buffer.');
});
function vCalendario() {
  const manana = new Date(Date.now() + 864e5);
  reparto ||= { desde: paraInput(manana).slice(0, 10), cada: 2, hora: '18:30' };
  const act = D.reels.filter((r) => ['elegido', 'cola', 'enviando', 'programado', 'revisar', 'error'].includes(r.estado)).sort((a, b) => (a.fecha || '9').localeCompare(b.fecha || '9'));
  const pub = D.reels.filter((r) => r.estado === 'publicado').sort((a, b) => b.fecha.localeCompare(a.fecha));
  const listos = act.filter((r) => r.estado === 'elegido');
  const nombre = (r) => frase(textoDe(r)).replace(/\s+/g, ' ') || 'Reel';
  const campo = (k, tipo, extra) => h('input', { type: tipo, value: reparto[k], oninput: (e) => { reparto[k] = e.target.value; }, ...extra });
  const evento = (r) => h('div', { class: 'evento' }, escena(r), h('div', {}, h('div', { class: 'nombre' }, nombre(r).slice(0, 90)),
    h('div', { class: 'fila', style: 'margin-top:6px' }, r.estado === 'elegido' || r.estado === 'error'
      ? h('input', { type: 'datetime-local', 'aria-label': 'Fecha y hora', value: r.fecha ? paraInput(r.fecha) : '', onchange: seguro((e) => cambiar(() => { r.fecha = e.target.value ? new Date(e.target.value).toISOString() : undefined; delete r.error; })) })
      : h('span', {}, r.fecha && fechaLarga(r.fecha)), h('span', { class: ['programado', 'publicado'].includes(r.estado) ? 'ok' : ['revisar', 'error'].includes(r.estado) ? 'mal' : 'suave' }, ESTADOS[r.estado])),
    r.error && h('div', { class: 'mal', style: 'margin-top:5px;font-weight:400' }, r.error),
    r.metricas && h('div', { class: 'suave', style: 'margin-top:5px' }, `${r.metricas.views || 0} vistas · ${r.metricas.reactions || 0} me gusta · ${r.metricas.shares || 0} compartidos · ${r.metricas.saves || 0} guardados · ${Math.round((r.metricas.averageTimeWatched || 0) * 10) / 10} s vistos en promedio`)),
  h('div', { class: 'fila' },
    r.estado === 'elegido' && boton('Programar', () => programar([r]), 'm p', { disabled: ocupado || !r.fecha }),
    r.estado !== 'publicado' && por('videos', r.videoId) && boton('Guardar en mi Mac', () => trabajando(async () => { await fabricar(r); await pedir('exportar', { id: r.id, nombre: nombre(r), caption: captionDe(r) }); avisar('Video guardado y caption copiado.'); }), 'm', { disabled: ocupado }),
    ['elegido', 'error'].includes(r.estado) && [boton('Editar', () => abrirEditor(r), 'm'), boton('Caption', () => editarCaption(r), 'm'), D.audioPropio && boton('Audio', () => elegirFragmento(r), 'm')],
    r.estado === 'programado' && boton('Cancelar', () => trabajando(async () => { if (!await confirmar('¿Quitar este reel de Buffer? No se publicará.', 'Quitar de Buffer')) return; await pedir('cancelar', r.bufferId); delete r.bufferId; r.estado = 'elegido'; await guardar(); }), 'm quitar', { disabled: ocupado }),
    r.estado === 'revisar' && [boton('Sí quedó en Buffer', seguro(() => cambiar(() => { r.estado = 'publicado'; delete r.error; })), 'm'), boton('No quedó, reintentar', seguro(() => cambiar(() => { r.estado = 'elegido'; delete r.error; })), 'm')],
    r.estado === 'error' && boton('Volver a intentar', seguro(() => cambiar(() => { r.estado = 'elegido'; delete r.bufferId; delete r.error; delete r.fecha; })), 'm'),
    ['elegido', 'cola'].includes(r.estado) && boton('Quitar', seguro(() => cambiar(() => { r.estado = r.estado === 'cola' ? 'elegido' : 'propuesto'; })), 'm quitar', { disabled: ocupado })));
  return [
    h('div', { class: 'cabeza' }, h('div', {}, h('h1', {}, 'Calendario'), h('p', { class: 'suave' }, 'Buffer publica aunque tu Mac esté apagada. Guarda hasta ' + (D.canal?.limite || 10) + ' reels a la vez. Los demás esperan turno y se envían al abrir la app.')),
      boton(ocupado ? 'Trabajando...' : 'Actualizar', () => trabajando(moverCola), '', { disabled: ocupado || !D.canal })),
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
  const medidos = D.reels.filter((r) => r.metricas?.views > 0).length;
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
    h('h1', {}, 'Ideas'), h('p', { class: 'suave' }, 'La IA propone textos y captions según lo que ya usas, lo que te gusta y lo que publicas.'),
    h('div', { class: 'panel fila', style: 'margin-bottom:14px' }, 'Tema', campoTema(temaIdea, { placeholder: 'Opcional', oninput: (e) => { temaIdea = e.target.value; } }),
      boton(ocupado ? 'Pensando...' : 'Pedir 6 ideas', () => trabajando(async () => {
        if (!claves.gemini) { ir('cuentas'); throw new Error('Primero pon tu clave de Gemini.'); }
        const l = await pedir('sugerir', { perfil: D.perfil, tema: temaIdea.trim(), cantidad: 6, textos: D.textos, captions: D.captions, ideas: D.ideas, reels: D.reels });
        l.forEach((x) => D.ideas.push({ ...x, id: id() })); await guardar();
      }), 'p', { disabled: ocupado })),
    h('p', { class: 'suave' }, medidos >= 20 ? `Ya usa los resultados de ${medidos} reels publicados.` : `Por ahora se guía por tus gustos. Empezará a usar vistas, compartidos y guardados cuando haya 20 reels medidos (van ${medidos}).`),
    h('div', { class: 'lista' }, nuevas.map((i) => h('div', { class: 'item' }, h('div', {}, h('strong', { class: 't' }, i.texto), h('div', { class: 't suave', style: 'margin-top:6px' }, i.caption), i.porQue && h('div', { style: 'margin-top:6px;font-size:13px' }, i.porQue)),
      h('div', { class: 'fila' }, boton('Usar', () => usar(i), 'm p'), boton('Me gusta', () => votar(i, 1), 'm'), boton('No me gusta', () => votar(i, -1), 'm'))))),
    votadas.length > 0 && [h('h2', {}, 'Tu retroalimentación'), h('div', { class: 'lista' }, votadas.map((i) => h('div', { class: 'item' }, h('div', { class: 't' }, i.texto, i.motivo && h('div', { class: 'suave' }, i.motivo)),
      h('div', { class: 'fila' }, h('span', { class: i.voto > 0 ? 'ok' : 'mal' }, i.textoId ? 'La usaste' : i.voto > 0 ? 'Te gustó' : 'No te gustó'), i.voto > 0 && !i.textoId && boton('Usar', () => usar(i), 'm'), !i.textoId && boton('Cambiar', seguro(() => cambiar(() => { delete i.voto; delete i.motivo; })), 'm')))))],
  ];
}

// ---------- cuentas ----------
function vCuentas() {
  const enlace = (t, k) => boton(t, seguro(() => pedir('abrir', k)), 'm');
  const clave = (n, tras) => {
    const i = h('input', { type: 'password', placeholder: 'Pega la clave aquí', autocomplete: 'off', style: 'width:320px', 'aria-label': 'Clave de ' + n });
    return h('div', { class: 'fila' }, i, boton('Conectar', () => trabajando(async () => {
      if (!i.value.trim()) throw new Error('Pega la clave primero.');
      await pedir('guardarClave', n, i.value); claves[n] = true; i.value = ''; await tras?.();
    }), 'p', { disabled: ocupado }));
  };
  const quitar = (n) => boton('Desconectar', seguro(async () => { if (!await confirmar('¿Borrar esta clave de la computadora?', 'Borrar clave')) return; await pedir('guardarClave', n, ''); claves[n] = false; if (n === 'buffer') { D.canal = null; D.cancion = null; verCanales = null; } await cambiar(); }), 'm quitar');
  const traer = async () => {
    verCanales = await pedir('canales');
    if (!verCanales.length) avisar('Buffer está conectado, pero no tiene ningún Instagram. Agrégalo en Buffer y pulsa Buscar mi Instagram.', true);
    if (verCanales.length === 1) { D.canal = verCanales[0]; await guardar(); }
  };
  const buscar = h('input', { placeholder: 'Nombre de la canción y artista', style: 'width:320px', 'aria-label': 'Buscar canción' });
  const buscarYa = () => trabajando(async () => {
    const q = buscar.value.trim(); if (!q) throw new Error('Escribe el nombre de la canción.');
    verCanciones = await pedir('buscarCancion', D.canal.id, q);
  });
  buscar.onkeydown = (e) => { if (e.key === 'Enter') buscarYa(); };
  return [
    h('h1', {}, 'Cuentas'), h('p', { class: 'suave' }, 'Tus claves quedan cifradas en esta computadora. No se suben a ningún otro lugar.'),
    h('div', { class: 'panel' }, h('h2', { style: 'margin-top:0' }, '1. Buffer e Instagram'),
      claves.buffer ? h('div', { class: 'fila' }, h('span', { class: 'ok' }, 'Buffer conectado'), quitar('buffer')) : [h('ol', {},
        h('li', {}, 'Crea una cuenta gratis en Buffer. ', enlace('Abrir Buffer', 'buffer')),
        h('li', {}, 'Agrega tu Instagram profesional. Cuando pregunte cómo conectar, elige ', h('strong', {}, 'Facebook'), ', no "Instagram". Así podrás usar tu canción. ', enlace('Abrir canales', 'bufferCanales')),
        h('li', {}, 'Crea una clave de API con todos los permisos marcados, cópiala y pégala aquí. ', enlace('Abrir claves', 'bufferClave'))), clave('buffer', traer)],
      claves.buffer && h('div', { style: 'margin-top:14px' }, D.canal ? h('p', {}, 'Instagram: ', h('strong', {}, '@' + D.canal.name)) : null,
        D.canal?.type === 'profile' && h('div', { class: 'aviso' }, 'Tu Instagram es personal. Buffer solo podrá avisarte al teléfono. Cámbialo a cuenta profesional en Instagram para que publique solo.'),
        (D.canal?.isDisconnected || D.canal?.isLocked) && h('div', { class: 'aviso' }, 'Buffer perdió la conexión con tu Instagram. Vuelve a conectarlo en Buffer.'),
        h('div', { class: 'fila' }, boton('Buscar mi Instagram', () => trabajando(traer), 'm', { disabled: ocupado }), enlace('Abrir canales en Buffer', 'bufferCanales')),
        verCanales?.length > 1 && h('div', { class: 'fila', style: 'margin-top:10px' }, verCanales.map((c) => boton('@' + c.name, seguro(() => cambiar(() => { D.canal = c; D.cancion = null; })), 'm', { 'aria-pressed': String(D.canal?.id === c.id) }))))),
    h('div', { class: 'panel', style: 'margin-top:16px' }, h('h2', { style: 'margin-top:0' }, '2. Tu canción'),
      h('p', { class: 'suave' }, 'Se agrega desde la biblioteca de Instagram, para que la gente la encuentre y la guarde en Spotify.'),
      D.cancion && h('p', {}, h('strong', {}, D.cancion.title), ' de ' + (D.cancion.displayArtist || D.cancion.creatorUsername || ''), ' ', boton('Quitar', seguro(() => cambiar(() => { D.cancion = null; })), 'm quitar')),
      D.canal ? h('div', { class: 'fila' }, buscar, boton('Buscar', buscarYa, '', { disabled: ocupado })) : h('p', {}, 'Conecta primero tu Instagram.'),
      verCanciones && !verCanciones.facebook && h('div', { class: 'aviso', style: 'margin-top:12px' }, 'Tu Instagram está conectado a Buffer sin Facebook, por eso no puedo ver las canciones. En Buffer, vuelve a conectar el canal y elige la opción de Facebook. ', enlace('Abrir canales en Buffer', 'bufferCanales')),
      verCanciones?.facebook && h('div', { class: 'lista', style: 'margin-top:12px' }, verCanciones.canciones.length ? verCanciones.canciones.slice(0, 15).map((c) => h('div', { class: 'item' }, h('div', {}, h('strong', {}, c.title), h('div', { class: 'suave' }, `${c.displayArtist || '@' + (c.creatorUsername || '')} · ${c.type === 'music' ? 'Canción oficial' : 'Audio original, sin botón de Spotify'}`)),
        boton('Usar esta', seguro(() => cambiar(() => { D.cancion = c; verCanciones = null; })), 'm p'))) : h('p', {}, 'No salió ninguna. Prueba solo con el nombre de la canción o solo con el artista.')),
      h('h2', {}, 'Parte que suena'),
      h('p', { class: 'suave' }, 'Instagram no deja elegir desde aquí qué parte de la canción suena. Sube el archivo de tu canción y elige tú el fragmento: ese es el que se oye, y la canción de Instagram queda sin volumen, solo para el enlace.'),
      D.audioPropio ? h('div', { class: 'fila' }, h('strong', {}, D.audioPropio.nombre), h('span', { class: 'suave' }, 'empieza en ' + minuto(D.audioPropio.desde)), boton('Elegir la parte', () => elegirFragmento(), 'm p'), boton('Cambiar archivo', seguro(subirAudio), 'm'),
        boton('Quitar', seguro(() => cambiar(() => { D.audioPropio = null; })), 'm quitar')) : boton('Subir audio de mi computadora', seguro(subirAudio)),
      h('label', { class: 'check', style: 'margin-top:14px' }, h('input', { type: 'checkbox', checked: D.sonido, onchange: seguro((e) => cambiar(() => { D.sonido = e.target.checked; })) }), 'Mantener también el sonido original del video')),
    h('div', { class: 'panel', style: 'margin-top:16px' }, h('h2', { style: 'margin-top:0' }, '3. Ideas con Gemini'),
      claves.gemini ? h('div', { class: 'fila' }, h('span', { class: 'ok' }, 'Gemini conectado'), quitar('gemini')) : [h('ol', {}, h('li', {}, 'Entra con tu cuenta de Google y crea una clave gratis. ', enlace('Abrir Gemini', 'gemini')), h('li', {}, 'Cópiala y pégala aquí.')), clave('gemini')],
      h('label', { class: 'campo', style: 'margin:16px 0 0' }, 'Cuéntale a la IA quién eres y a quién le hablas', h('textarea', { rows: 4, value: D.perfil, onchange: seguro(async (e) => { D.perfil = e.target.value.trim(); await guardar(); avisar('Guardado.'); }) })),
      h('p', { class: 'suave', style: 'margin:10px 0 0;font-size:13px' }, 'Al pedir ideas se envían a Gemini este perfil, tus textos, captions, votos y resultados. Nunca tus videos.')),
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
const VISTAS = { videos: ['Videos', vVideos], textos: ['Textos', vTextos], captions: ['Captions', vCaptions], estilos: ['Fuentes y fondos', vEstilos], crear: ['Crear reels', vCrear], calendario: ['Calendario', vCalendario], ideas: ['Ideas', vIdeas], cuentas: ['Cuentas', vCuentas], editor: ['Editor', () => [editor.raiz]] };
function ir(v) { if (vista === 'editor' && v !== 'editor') cerrarEditor(); vista = v; pintar(); $('#vista').scrollTop = 0; }
function pintar() {
  const n = { videos: D.videos.length, textos: D.textos.length, captions: D.captions.length, crear: D.reels.filter((r) => r.estado === 'propuesto').length, calendario: D.reels.filter((r) => ['elegido', 'cola', 'programado', 'revisar', 'error'].includes(r.estado)).length };
  $('#menu').replaceChildren(h('strong', {}, 'Estudio Reels'), ...Object.entries(VISTAS).filter(([k]) => k !== 'editor').flatMap(([k, [t]]) => [k === 'crear' || k === 'ideas' ? h('hr') : null,
    h('button', { type: 'button', 'aria-current': k === (vista === 'editor' ? editor.volver : vista) ? 'page' : null, onclick: () => ir(k) }, t, n[k] ? h('span', {}, String(n[k])) : null)]).filter(Boolean),
    h('button', { type: 'button', class: 'actualizar', title: `Versión ${version}`, onclick: buscarActualizacion }, bajando === null ? 'Actualizar' : 'Actualizando', h('span', {}, bajando !== null ? Math.round(bajando * 100) + '%' : versionNueva ? 'Hay nueva' : version)));
  const y = $('#vista').scrollTop;
  $('#vista').classList.toggle('en-editor', vista === 'editor');
  $('#vista').replaceChildren(...[VISTAS[vista][1](), h('datalist', { id: 'temas' }, temas().map((t) => h('option', { value: t })))].flat(4).filter((x) => x instanceof Node));
  $('#vista').scrollTop = y;
}
puente.alAvanzar(({ origen, p }) => {
  if (origen === 'actualizacion') { bajando = p; const s = document.querySelector('.actualizar span'); if (s) s.textContent = Math.round(p * 100) + '%'; return; }
  const x = importando.find((i) => i.r === origen); if (x) x.p = p;
  const b = [...document.querySelectorAll('.barra')].find((e) => e.dataset.origen === origen); if (b) b.firstChild.style.width = p * 100 + '%';
});
(async () => {
  const r = await pedir('leer');
  base = r.base; claves = r.claves; version = r.version; D = { ...VACIO, ...r.datos };
  // si la app se cerró a mitad de un envío no sabemos si llegó: que ella lo confirme
  D.reels.filter((x) => x.estado === 'enviando').forEach((x) => { x.estado = 'revisar'; x.error = 'La app se cerró mientras lo enviaba. Mira en Buffer si quedó.'; });
  await Promise.all(fuentes().map((f) => cargarFuente(f).catch(() => avisar(`No se pudo cargar la fuente ${f.nombre}.`, true))));
  pintar();
  window.listo = true;
  const revisar = () => { if (!ocupado && vista !== 'editor' && D.canal && claves.buffer && !document.querySelector('dialog') && !/INPUT|TEXTAREA|SELECT/.test(document.activeElement?.tagName)) trabajando(moverCola); };
  pedir('buscarActualizacion').then((x) => { if (x.hay) { versionNueva = x.version; if (!document.querySelector('dialog') && vista !== 'editor') pintar(); } }).catch(() => {});
  if (D.canal && claves.buffer) revisar();
  setInterval(revisar, 30 * 6e4);
})().catch((e) => avisar(e.message, true));
