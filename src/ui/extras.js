/* global h, D:writable, G, Sorteo, Subtitulos, Texto, Datos, Redes, boton, por, base, claves, id, guardar, cambiar, pedir, seguro, trabajando, avisar, confirmar, pintar, ir, escena, tramoDe, urlVideo, minuto, temas, fuenteDe, fondoDe, abrirEditor, editarCaption, ocupado, importando:writable, cerrarEditor, cancionDe, desdeDe, campoTema */
// Pantallas de canciones, subtítulos y cuentas de trabajo.
const EN_USO = ['elegido', 'cola', 'enviando', 'programado', 'revisar', 'error'];

// ---------- temas de videos y canciones ----------
function elegirTemas(x, nombre) {
  let t = [...(x.temas || [])];
  const caja = h('div', { class: 'fila', style: 'max-width:520px;margin-bottom:14px' }), otro = campoTema('', { placeholder: 'Escribe otro tema' });
  const igual = (a) => (b) => a.trim().toLowerCase() === b.trim().toLowerCase();
  const pintarTemas = () => caja.replaceChildren(...[...new Set([...temas(), ...t])].map((k) => boton(k, () => { t = t.some(igual(k)) ? t.filter((z) => !igual(k)(z)) : [...t, k]; pintarTemas(); }, 'm', { 'aria-pressed': String(t.some(igual(k))) })));
  const sumar = () => { const v = otro.value.trim(); if (v && !t.some(igual(v))) t.push(v); otro.value = ''; pintarTemas(); };
  otro.onkeydown = (e) => { if (e.key === 'Enter') { e.preventDefault(); sumar(); } };
  const d = h('dialog', { onclose: () => d.remove() }, h('h1', {}, 'Temas'), h('p', { class: 'suave' }, `${nombre} solo se combina con textos de los temas que marques. Sin ningún tema, sirve para todos.`),
    caja, h('div', { class: 'fila', style: 'margin-bottom:18px' }, otro, boton('Agregar', sumar, 'm')),
    h('div', { class: 'fila' }, boton('Guardar', seguro(async () => { sumar(); d.close(); await cambiar(() => { x.temas = t; }); }), 'p'), boton('Cancelar', () => d.close())));
  document.body.append(d); pintarTemas(); d.showModal();
}
const verTemas = (x) => (x.temas?.length ? x.temas.join(', ') : 'Todos los temas');

// ---------- canciones ----------
const canalInstagram = () => { const l = G.canales.filter((c) => c.service === 'instagram'); return l.find((c) => D.destinos.includes(c.id)) || l[0]; };
function sumarCancion(C, c) {
  C.canciones.push(c);
  // los reels que nunca tuvieron canción reciben una; "sin canción" elegido a mano (null) se respeta
  for (const r of C.reels) if (r.cancionId === undefined && !r.hablado && ['propuesto', 'elegido'].includes(r.estado)) repartirCancion(C, r);
}
function repartirCancion(C, r) {
  const l = Sorteo.cancionesPara(C.textos.find((t) => t.id === r.textoId)?.tema, C.canciones), usos = (c) => C.reels.filter((x) => x.cancionId === c.id).length;
  const c = l.sort((a, b) => usos(a) - usos(b))[0];
  if (c) r.cancionId = c.id; else delete r.cancionId;
  delete r.audio;
}
const subirCanciones = () => trabajando(async () => {
  const C = D, rutas = await pedir('elegirAudios'), nuevas = [];
  for (const ruta of rutas) {
    try {
      const a = await pedir('importarAudio', ruta);
      const c = { id: id(), nombre: a.nombre, temas: [], desde: 0, audio: { id: a.id, dur: a.dur }, instagram: null };
      sumarCancion(C, c); nuevas.push(c); await guardar(); pintar();
    } catch (e) { avisar(`${ruta.split(/[\\/]/).pop()}: ${e.message}`, true); }
  }
  if (nuevas.length === 1 && C === D) elegirFragmento(nuevas[0]);
});
// Con un reel, cambia solo ese y lo muestra sonando. Sin reel, cambia el fragmento de la canción en todos.
function elegirFragmento(cancion, reel) {
  const a = cancion.audio, v = reel && por('videos', reel.videoId);
  const largo = v ? tramoDe(reel).dur : Math.max(5, ...D.videos.filter((x) => !x.hablado).map((x) => x.dur));
  const tope = Math.max(0, a.dur - largo);
  let desde = Math.min(reel ? desdeDe(reel) : cancion.desde, tope), alto = 0;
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
    h('h1', {}, reel ? 'Audio de este reel' : 'Parte de la canción'), h('p', { class: 'suave' }, `${cancion.nombre}. Pulsa sobre la onda o mueve la barra para elegir dónde empieza.`),
    onda, barra, h('div', { class: 'fila', style: 'margin:8px 0 14px' }, hora),
    h('div', { class: 'fila' }, bOir, boton('Medio segundo antes', () => mover(desde - 0.5), 'm'), boton('Medio segundo después', () => mover(desde + 0.5), 'm')),
    h('p', { class: 'suave', style: 'margin-top:16px' }, reel ? 'Solo cambia este reel.' : 'Se usa en todos los reels que lleven esta canción. En cada uno puedes elegir otra parte.'),
    h('div', { class: 'fila' }, boton('Guardar', seguro(async () => { d.close(); await cambiar(() => { if (reel) reel.audio = { id: a.id, desde }; else cancion.desde = desde; }); }), 'p'),
      reel?.audio && boton('Usar la parte general', seguro(async () => { d.close(); await cambiar(() => { delete reel.audio; }); })), boton('Cancelar', () => d.close())))));
  document.body.append(d); d.showModal(); aguja.hidden = true; dibujar();
}
// Busca en el catálogo de Instagram. Con una canción la enlaza; sin ella, agrega una nueva.
function buscarEnInstagram(cancion) {
  const canal = canalInstagram(), C = D;
  const q = h('input', { value: cancion?.nombre || '', placeholder: 'Nombre de la canción y artista', style: 'width:360px', 'aria-label': 'Buscar canción' }), res = h('div', { class: 'lista', style: 'margin:14px 0;max-height:46vh;overflow:auto;width:min(600px,80vw)' });
  const buscar = seguro(async () => {
    if (!q.value.trim()) throw new Error('Escribe el nombre de la canción.');
    res.replaceChildren('Buscando...');
    let r; try { r = await pedir('buscarCancion', canal.id, q.value.trim()); } catch (e) { res.replaceChildren(); throw e; }
    if (!r.facebook) return res.replaceChildren(h('div', { class: 'aviso' }, `@${canal.name} está en Buffer sin Facebook y por eso Instagram no muestra sus canciones. En Cuentas están los pasos, y también la opción de que Buffer te avise al teléfono para ponerla tú.`));
    res.replaceChildren(...(r.canciones.length ? r.canciones.slice(0, 20).map((c) => h('div', { class: 'item' }, h('div', {}, h('strong', {}, c.title), h('div', { class: 'suave' }, `${c.displayArtist || '@' + (c.creatorUsername || '')} · ${c.type === 'music' ? 'Canción oficial' : 'Audio original, sin botón de Spotify'}`)),
      boton('Usar esta', seguro(async () => { d.close(); await cambiar(() => { if (cancion) cancion.instagram = c; else sumarCancion(C, { id: id(), nombre: c.title, temas: [], desde: 0, audio: null, instagram: c }); }); }), 'm p'))) : [h('p', {}, 'No salió ninguna. Prueba solo con el nombre de la canción o solo con el artista.')]));
  });
  q.onkeydown = (e) => { if (e.key === 'Enter') buscar(); };
  const d = h('dialog', { onclose: () => d.remove() }, h('h1', {}, 'Canción en Instagram'), h('p', { class: 'suave' }, 'Con este enlace, la gente puede tocar la canción en el reel y encontrarla.'),
    h('div', { class: 'fila' }, q, boton('Buscar', buscar, 'p')), res, boton('Cerrar', () => d.close()));
  if (!canal) { ir('cuentas'); return avisar('Conecta primero tu Instagram.', true); }
  document.body.append(d); d.showModal(); if (cancion) buscar(); else q.focus();
}
async function quitarCancion(c) {
  if (D.reels.some((r) => r.cancionId === c.id && ['elegido', 'cola', 'enviando'].includes(r.estado))) throw new Error('Esta canción está en reels del calendario. Quítalos o cámbiales la canción primero.');
  if (!await confirmar(`¿Quitar "${c.nombre}"? Tu archivo original no se toca.`, 'Quitar')) return;
  await cambiar(() => {
    D.canciones = D.canciones.filter((x) => x !== c);
    for (const r of D.reels) if (r.cancionId === c.id && !EN_USO.includes(r.estado) && r.estado !== 'publicado') { if (r.hablado) r.cancionId = null; else repartirCancion(D, r); }
  });
}
function vCanciones() {
  const nueva = h('div', { class: 'fila' }, boton('Buscar en Instagram', () => buscarEnInstagram(), '', { disabled: ocupado }), boton('Subir canciones', subirCanciones, 'p', { disabled: ocupado }));
  return [
    h('div', { class: 'cabeza' }, h('div', {}, h('h1', {}, 'Canciones'), h('p', { class: 'suave' }, 'Agrega todas las que quieras. Al crear reels, la app las alterna y usa las del mismo tema que el texto.')), nueva),
    D.canciones.length ? h('div', { class: 'lista' }, D.canciones.map((c) => h('div', { class: 'item' }, h('div', {}, h('strong', {}, c.nombre),
      h('div', { class: 'suave' }, `Temas: ${verTemas(c)}`),
      h('div', { class: 'suave' }, c.audio ? `Empieza en ${minuto(c.desde)}` : 'Sin archivo: suena la de Instagram desde donde Instagram decida, y en las otras redes no suena.'),
      h('div', { class: c.instagram ? 'ok' : 'suave' }, c.instagram ? `Enlazada: ${c.instagram.title}, ${c.instagram.displayArtist || c.instagram.creatorUsername || ''}` : 'Sin enlace a la canción de Instagram')),
    h('div', { class: 'fila' }, c.audio && boton('Elegir la parte', () => elegirFragmento(c), 'm p'), boton('Temas', () => elegirTemas(c, 'Esta canción'), 'm'), boton(c.instagram ? 'Cambiar enlace' : 'Enlazar con Instagram', () => buscarEnInstagram(c), 'm'),
      !c.audio && boton('Subir archivo', () => trabajando(async () => { const [r] = await pedir('elegirAudios', true); if (!r) return; const a = await pedir('importarAudio', r); c.audio = { id: a.id, dur: a.dur }; await guardar(); elegirFragmento(c); }), 'm', { disabled: ocupado }),
      boton('Quitar', seguro(() => quitarCancion(c)), 'm quitar')))))
      : h('div', { class: 'vacio' }, h('p', {}, 'Todavía no hay canciones. Sube el archivo de cada una para elegir qué parte suena.'), boton('Subir canciones', subirCanciones, 'p', { disabled: ocupado })),
    h('label', { class: 'check', style: 'margin-top:20px' }, h('input', { type: 'checkbox', checked: D.sonido, onchange: seguro((e) => cambiar(() => { D.sonido = e.target.checked; })) }), 'Mantener también el sonido original de los videos de fondo'),
  ];
}

// ---------- subtítulos ----------
let idioma = 'es';
const POR_SUB = [[0, 'Frases cortas'], [1, '1 palabra'], [2, '2 palabras'], [3, '3 palabras'], [5, '5 palabras']];
// convierte las palabras en cajas editables; conserva el estilo si ya había subtítulos
function cajasSubs(reel, palabras, max) {
  const f = fuenteDe(D.favFuentes[0]), viejo = reel.diseno?.cajas.find((c) => c.sub);
  const estilo = viejo ? { ...viejo } : { ...Texto.BASE, ...Texto.estiloDe(fondoDe(D.favFondos[0])), fuente: f.id, espacio: f.espacio || 0, tam: Math.round(60 * (f.escala || 1)), ancho: 900, x: 540, y: 1330, sub: true };
  return Subtitulos.agrupar(palabras, max).map((g) => ({ ...estilo, ...g, id: id() }));
}
async function transcribir(reel, C = D) {
  const v = C.videos.find((x) => x.id === reel.videoId);
  const p = Subtitulos.palabras(await pedir('transcribir', v.id, idioma));
  if (!p.length) throw new Error('No se oyó ninguna voz en este video.');
  v.palabras = p;
  const otras = (reel.diseno?.cajas || []).filter((c) => !c.sub);
  reel.diseno = { inicio: 0, fin: null, ...reel.diseno, cajas: [...otras, ...cajasSubs(reel, p, 0)] };
  await guardar();
}
const nuevoHablado = seguro(async () => {
  if (!claves.whisper) { ir('cuentas'); throw new Error('Primero conecta Whisper. Es gratis.'); }
  const [ruta] = await pedir('elegirVideos', true);
  if (!ruta) return;
  const C = D;
  await trabajando(async () => {
    const x = { r: ruta, p: 0 }; importando = [x]; pintar();
    let v;
    try { v = { ...(await pedir('importar', ruta)), hablado: true, temas: [], zonas: { ok: [], no: [] } }; } finally { importando = []; }
    if (!v.audio || v.dur > 900) { await pedir('borrarVideo', v.id); throw new Error(v.audio ? 'Instagram acepta reels de hasta 15 minutos. Córtalo y vuelve a subirlo.' : 'Ese video no tiene sonido.'); }
    const reel = { id: id(), videoId: v.id, hablado: true, estado: 'borrador', cancionId: null, volumen: 0.15 };
    C.videos.push(v); C.reels.push(reel); await guardar(); pintar();
    await transcribir(reel, C);
    if (C === D) abrirEditor(reel);
  });
});
async function quitarHablado(r) {
  if (EN_USO.includes(r.estado)) throw new Error('Este video está en el calendario. Quítalo primero de ahí.');
  if (!await confirmar('¿Quitar este video y sus subtítulos? Tu archivo original no se toca.', 'Quitar')) return;
  const C = D;
  C.reels = C.reels.filter((x) => x !== r); C.videos = C.videos.filter((v) => v.id !== r.videoId);
  await cambiar(); await borrarSiSobra(r.videoId);
}
// el archivo de un video puede estar en dos cuentas: solo se borra cuando ninguna lo usa
async function borrarSiSobra(videoId) { if (!G.cuentas.some((c) => c.videos.some((v) => v.id === videoId))) await pedir('borrarVideo', videoId); }

function vSubtitulos() {
  const lista = D.reels.filter((r) => r.hablado).reverse();
  return [
    h('div', { class: 'cabeza' }, h('div', {}, h('h1', {}, 'Subtítulos'), h('p', { class: 'suave' }, 'Para los videos donde hablas, de hasta 15 minutos. Whisper escribe lo que dices y tú corriges el texto, la letra, los colores y el momento en que sale.')),
      h('div', { class: 'fila' }, h('label', { class: 'check' }, 'Hablo en', h('select', { onchange: (e) => { idioma = e.target.value; } }, [['es', 'Español'], ['en', 'Inglés'], ['', 'Detectar']].map(([k, n]) => h('option', { value: k, selected: k === idioma }, n)))),
        boton('Subir video', nuevoHablado, 'p', { disabled: ocupado }))),
    importando.map((x) => h('div', { class: 'panel', style: 'margin-bottom:10px' }, h('div', {}, 'Preparando ' + x.r.split(/[\\/]/).pop()), h('div', { class: 'barra', 'data-origen': x.r }, h('i', { style: `width:${x.p * 100}%` })))),
    ocupado && !importando.length && lista.some((r) => !r.diseno) && h('div', { class: 'aviso' }, 'Escribiendo los subtítulos. Puede tardar un minuto.'),
    !lista.length ? h('div', { class: 'vacio' }, h('p', {}, 'Todavía no hay videos hablados.'), boton('Subir video', nuevoHablado, 'p', { disabled: ocupado })) :
      h('div', { class: 'reels' }, lista.map((r) => { const v = por('videos', r.videoId), libre = r.estado === 'borrador'; return h('div', { class: 'carta' }, escena(r), h('div', { class: 'cuerpo' },
        h('input', { value: v.nombre, 'aria-label': 'Título', title: 'Título, se usa en YouTube y Pinterest', onchange: seguro((e) => cambiar(() => { v.nombre = e.target.value.trim() || v.nombre; })) }),
        h('div', { class: libre ? 'suave' : 'ok' }, `${minuto(v.dur)} min · ` + (!r.diseno ? 'Sin subtítulos' : libre ? 'Listo para revisar' : r.estado === 'publicado' ? 'Publicado' : 'En el calendario')),
        D.canciones.some((c) => c.audio) && libre && [h('select', { 'aria-label': 'Canción de fondo', onchange: seguro((e) => cambiar(() => { r.cancionId = e.target.value || null; delete r.audio; })) }, h('option', { value: '', selected: !r.cancionId }, 'Sin canción de fondo'), D.canciones.filter((c) => c.audio).map((c) => h('option', { value: c.id, selected: c.id === r.cancionId }, c.nombre))),
          cancionDe(r) && h('label', { class: 'check', style: 'font-size:13px' }, 'Volumen', h('input', { type: 'range', min: 2, max: 60, value: r.volumen * 100, onchange: seguro((e) => { r.volumen = e.target.value / 100; return guardar(); }) }))],
        h('div', { class: 'fila' }, libre && [boton('Elegir', seguro(async () => { await cambiar(() => { r.estado = 'elegido'; }); avisar('Está en el Calendario para ponerle fecha.'); }), 'm p'), boton('Editar', () => abrirEditor(r), 'm'), boton('Caption', () => editarCaption(r), 'm'),
          cancionDe(r) && boton('Audio', () => elegirFragmento(cancionDe(r), r), 'm'),
          boton(r.diseno ? 'Volver a escribir' : 'Crear subtítulos', () => trabajando(async () => { if (r.diseno && !await confirmar('Se pierden las correcciones que hiciste a los subtítulos. ¿Seguir?', 'Volver a escribir')) return; await transcribir(r); }), 'm', { disabled: ocupado })],
        !libre && r.estado !== 'publicado' && boton('Ver en Calendario', () => ir('calendario'), 'm'),
        !EN_USO.includes(r.estado) && boton('Quitar', seguro(() => quitarHablado(r)), 'm quitar', { disabled: ocupado })))); })),
  ];
}

// ---------- cuentas de trabajo ----------
function usarCuenta(i) {
  const c = G.cuentas.find((x) => x.id === i);
  if (!c || c === D) return;
  if (vistaEditor()) ir('crear');
  G.activa = i; D = c; reiniciarPantallas(); seguro(guardar)(); pintar();
}
function nuevaCuenta() {
  const nombre = h('input', { placeholder: 'Ej: Música, Podcast, Marca', style: 'width:360px' }), copiar = h('input', { type: 'checkbox' }), estilo = h('input', { type: 'checkbox', checked: true });
  const d = h('dialog', { onclose: () => d.remove() }, h('h1', {}, 'Nueva cuenta'), h('p', { class: 'suave' }, 'Tendrá sus propios videos, textos, captions, canciones, ideas y calendario. No se mezcla con las demás.'),
    h('label', { class: 'campo' }, 'Nombre', nombre), h('p', {}, h('label', { class: 'check' }, estilo, `Copiar las fuentes y los fondos favoritos de ${D.nombre}`)), h('p', {}, h('label', { class: 'check' }, copiar, `Copiar los videos de fondo y las canciones de ${D.nombre}`)),
    h('div', { class: 'fila' }, boton('Crear', seguro(async () => {
      if (!nombre.value.trim()) throw new Error('Ponle un nombre.');
      const c = Datos.nuevaCuenta(id(), { nombre: nombre.value.trim(), sonido: D.sonido });
      if (estilo.checked) { c.favFuentes = [...D.favFuentes]; c.favFondos = [...D.favFondos]; }
      if (copiar.checked) { c.videos = structuredClone(D.videos.filter((v) => !v.hablado)); c.canciones = structuredClone(D.canciones); }
      G.cuentas.push(c); d.close(); usarCuenta(c.id); ir('cuentas');
    }), 'p'), boton('Cancelar', () => d.close())));
  document.body.append(d); d.showModal(); nombre.focus();
}
async function quitarCuenta() {
  if (G.cuentas.length < 2) throw new Error('Tiene que quedar al menos una cuenta.');
  if (ocupado) throw new Error('Espera a que termine lo que está en curso.');
  if (D.reels.some((r) => ['cola', 'enviando', 'programado', 'revisar'].includes(r.estado))) throw new Error('Esta cuenta tiene reels programados. Cancélalos primero en el Calendario.');
  if (!await confirmar(`¿Borrar la cuenta "${D.nombre}" de la app, con sus textos, captions, ideas e historial? No se puede deshacer. Lo publicado en tus redes no cambia.`, 'Borrar cuenta')) return;
  const videos = D.videos.map((v) => v.id);
  G.cuentas = G.cuentas.filter((c) => c !== D);
  D = G.cuentas[0]; G.activa = D.id; reiniciarPantallas(); await cambiar();
  for (const v of videos) await borrarSiSobra(v);
}
