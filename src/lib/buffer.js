// Cliente de la API de Buffer (https://developers.buffer.com). Corre en el proceso principal.
const fs = require('node:fs/promises');
const { REDES, ajustar } = require('./redes');
const API = 'https://api.buffer.com', SUBIDAS = 'https://uploads.buffer.com/uploads';

const PARTE = 48 * 1024 * 1024;
const SIN_PERMISO = 'A tu clave de Buffer le falta permiso para subir archivos. Crea otra con todos los permisos marcados.';

class ErrorBuffer extends Error {
  // dudoso: no sabemos si Buffer llegó a crear la publicación, no se debe reintentar solo
  constructor(m, dudoso = false) { super(m); this.dudoso = dudoso; }
}

function crear(clave, pedir = fetch, espera = 3000) {
  async function gql(query, variables, { muta = false } = {}) {
    let r, j;
    try {
      r = await pedir(API, {
        method: 'POST', signal: AbortSignal.timeout(45000),
        headers: { Authorization: `Bearer ${clave}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({ query, variables }),
      });
      if (r.status === 401) throw new ErrorBuffer('Buffer no aceptó la clave. Revisa que esté completa.');
      if (r.status === 429) throw new ErrorBuffer('Buffer pide esperar un rato antes de seguir (límite de uso).');
      j = await r.json();
    } catch (e) {
      if (e instanceof ErrorBuffer) throw e;
      throw new ErrorBuffer('No se pudo hablar con Buffer. Revisa tu internet.', muta);
    }
    if (j.errors?.length) throw new ErrorBuffer('Buffer respondió: ' + j.errors[0].message, muta && r.status >= 500);
    if (!j.data) throw new ErrorBuffer('Buffer respondió algo inesperado (' + r.status + ').', muta);
    return j.data;
  }

  async function canales() {
    const { account } = await gql('query { account { organizations { id name limits { scheduledPosts } } } }');
    const todos = [];
    for (const o of account.organizations) {
      const d = await gql(`query($o: OrganizationId!) { channels(input: { organizationId: $o }) {
        id name service type isDisconnected isLocked isQueuePaused hasActiveMemberDevice
        metadata { ... on PinterestMetadata { boards { serviceId name } } } } }`, { o: o.id });
      todos.push(...d.channels.map(({ metadata, ...c }) => ({ ...c, tableros: metadata?.boards, organizacion: o.id, limite: o.limits.scheduledPosts })));
    }
    return todos.filter((c) => Object.hasOwn(REDES, c.service));
  }

  async function buscarCancion(canalId, texto) {
    const d = await gql(`query($i: SearchInstagramAudioCatalogInput!) { searchInstagramAudioCatalog(input: $i) {
      __typename
      ... on InstagramAudioCatalogSuccess { audio { id title displayArtist creatorUsername duration type coverArtworkUrl } }
      ... on ChannelRefreshRequired { message } } }`, { i: { channelId: canalId, query: texto } });
    const r = d.searchInstagramAudioCatalog;
    if (r.__typename === 'ChannelRefreshRequired') return { facebook: false, canciones: [] };
    return { facebook: true, canciones: [...r.audio].sort((a, b) => (b.type === 'music') - (a.type === 'music')) };
  }

  // Más de 100 MB no caben en una petición: el archivo viaja en partes (protocolo tus).
  async function subirPorPartes(datos, organizacion) {
    const b64 = (t) => Buffer.from(t).toString('base64'), H = { Authorization: `Bearer ${clave}`, 'Tus-Resumable': '1.0.0' };
    const corte = () => new ErrorBuffer('Se cortó la subida del video. Intenta otra vez.');
    const r = await pedir(SUBIDAS, { method: 'POST', signal: AbortSignal.timeout(60000), headers: { ...H, 'Upload-Length': String(datos.length),
      'Upload-Metadata': `filename ${b64('reel.mp4')},organizationId ${b64(organizacion)}` } }).catch(() => { throw corte(); });
    if (r.status === 403) throw new ErrorBuffer(SIN_PERMISO);
    if (!r.ok) throw new ErrorBuffer(`Buffer no aceptó el video (${r.status}).`);
    const url = new URL(r.headers.get('location'), SUBIDAS);
    if (url.origin !== new URL(SUBIDAS).origin) throw new ErrorBuffer('Buffer respondió una dirección de subida extraña.');
    for (let i = 0, fallos = 0; i < datos.length;) {
      let p = null;
      try {
        p = await pedir(url.href, { method: 'PATCH', signal: AbortSignal.timeout(600000), body: datos.subarray(i, i + PARTE),
          headers: { ...H, 'Content-Type': 'application/offset+octet-stream', 'Upload-Offset': String(i) } });
      } catch { /* se pregunta abajo hasta dónde llegó */ }
      if (p?.status === 200) return (await p.json()).id;
      if (p?.ok) { i = Number(p.headers.get('upload-offset')) || i + PARTE; continue; }
      if (++fallos > 3) throw corte();
      await new Promise((ok) => setTimeout(ok, espera * fallos));
      const h = await pedir(url.href, { method: 'HEAD', headers: H, signal: AbortSignal.timeout(30000) }).catch(() => null);
      if (h?.ok) i = Number(h.headers.get('upload-offset')) || 0;
    }
    throw corte();
  }

  async function subir(archivo, organizacion) {
    const datos = await fs.readFile(archivo);
    if (datos.length > PARTE * 2) return subirPorPartes(datos, organizacion);
    const b64 = (t) => Buffer.from(t).toString('base64');
    let r;
    try {
      r = await pedir(SUBIDAS, {
        method: 'POST', signal: AbortSignal.timeout(600000), body: datos,
        headers: {
          Authorization: `Bearer ${clave}`, 'Tus-Resumable': '1.0.0', 'Content-Type': 'application/offset+octet-stream',
          'Upload-Length': String(datos.length),
          'Upload-Metadata': `filename ${b64('reel.mp4')},organizationId ${b64(organizacion)}`,
        },
      });
    } catch { throw new ErrorBuffer('Se cortó la subida del video. Intenta otra vez.'); }
    if (r.status === 403) throw new ErrorBuffer(SIN_PERMISO);
    if (!r.ok) throw new ErrorBuffer(`Buffer no aceptó el video (${r.status}).`);
    return (await r.json()).id;
  }

  // Lo que pide cada red. aviso: Buffer manda un recordatorio al teléfono y ella publica a mano.
  function entrada({ canal, assetId, caption, fecha, cancion, volumenCancion = 100, aviso, titulo, tablero, dur = 0 }) {
    const red = canal.service, texto = ajustar(caption || '', red);
    const automatico = red === 'instagram' ? canal.type !== 'profile' && !aviso : !(red === 'facebook' && canal.type === 'group');
    const metadata = {};
    if (red === 'instagram') {
      const ig = metadata.instagram = { type: 'reel', shouldShareToFeed: true };
      const i = cancion?.instagram, artista = i && (i.displayArtist || i.creatorUsername);
      if (cancion && !automatico) ig.stickerFields = { music: (i ? [i.title, artista].filter(Boolean).join(', ') : cancion.nombre) };
      // Instagram documenta volúmenes de 1 a 100: un 0 podría ignorarse y sonar a 100. Con 1 no se oye.
      else if (i) ig.audio = {
        audioId: i.id, title: i.title, duration: i.duration, type: i.type, displayArtist: i.displayArtist ?? null, creatorUsername: i.creatorUsername ?? null,
        audioVolume: Math.min(100, Math.max(1, Math.round(volumenCancion))), videoVolume: 100,
      };
    }
    if (red === 'facebook') metadata.facebook = { type: automatico ? 'reel' : 'post' };
    if (red === 'youtube') metadata.youtube = { type: dur > 180 ? 'regularVideo' : 'short', categoryId: '22', privacy: 'public', madeForKids: false,
      title: [...(titulo || '').replace(/[<>]/g, '').replace(/\s+/g, ' ').trim()].slice(0, 100).join('').trim() || 'Video' };
    if (red === 'pinterest') metadata.pinterest = { boardServiceId: tablero, title: [...(titulo || '')].slice(0, 100).join('') };
    return {
      channelId: canal.id, text: texto, mode: 'customScheduled', dueAt: fecha, schedulingType: automatico ? 'automatic' : 'notification',
      assets: [{ video: { id: assetId } }], ...(Object.keys(metadata).length ? { metadata } : {}),
    };
  }

  async function programar(o) {
    const d = await gql(`mutation($i: CreatePostInput!) { createPost(input: $i) {
      __typename ... on PostActionSuccess { post { id dueAt } } ... on MutationError { message } } }`,
    { i: entrada(o) }, { muta: true });
    if (!d.createPost.post) throw new ErrorBuffer('Buffer no pudo programarlo: ' + d.createPost.message);
    return d.createPost.post;
  }

  async function cancelar(id) {
    const d = await gql(`mutation($i: DeletePostInput!) { deletePost(input: $i) {
      __typename ... on MutationError { message } } }`, { i: { id } });
    if (d.deletePost.__typename !== 'DeletePostSuccess') throw new ErrorBuffer('Buffer no pudo quitarlo: ' + (d.deletePost.message || ''));
  }

  async function publicaciones(canal) {
    const todas = [];
    let after = null;
    for (let i = 0; i < 4; i++) {
      const { posts } = await gql(`query($o: OrganizationId!, $c: [ChannelId!], $a: String) {
        posts(first: 50, after: $a, input: { organizationId: $o, filter: { channelIds: $c, status: [scheduled, sending, sent, error] } }) {
          edges { node { id status dueAt sentAt externalLink error { message } metrics { type value } } }
          pageInfo { hasNextPage endCursor } } }`, { o: canal.organizacion, c: [canal.id], a: after });
      todas.push(...posts.edges.map((e) => e.node));
      if (!posts.pageInfo.hasNextPage) break;
      after = posts.pageInfo.endCursor;
    }
    return todas;
  }

  return { canales, buscarCancion, subir, entrada, programar, cancelar, publicaciones };
}
module.exports = { crear, ErrorBuffer };
