// Cliente de la API de Buffer (https://developers.buffer.com). Corre en el proceso principal.
const fs = require('node:fs/promises');
const API = 'https://api.buffer.com', SUBIDAS = 'https://uploads.buffer.com/uploads';

class ErrorBuffer extends Error {
  // dudoso: no sabemos si Buffer llegó a crear la publicación, no se debe reintentar solo
  constructor(m, dudoso = false) { super(m); this.dudoso = dudoso; }
}

function crear(clave, pedir = fetch) {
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
        id name service type isDisconnected isLocked isQueuePaused hasActiveMemberDevice } }`, { o: o.id });
      todos.push(...d.channels.map((c) => ({ ...c, organizacion: o.id, limite: o.limits.scheduledPosts })));
    }
    return todos.filter((c) => c.service === 'instagram');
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

  async function subir(archivo, organizacion) {
    const datos = await fs.readFile(archivo);
    if (datos.length > 100 * 1024 * 1024) throw new ErrorBuffer('El video pesa más de 100 MB. Usa uno más corto.');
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
    if (r.status === 403) throw new ErrorBuffer('A tu clave de Buffer le falta permiso para subir archivos. Crea otra con todos los permisos marcados.');
    if (!r.ok) throw new ErrorBuffer(`Buffer no aceptó el video (${r.status}).`);
    return (await r.json()).id;
  }

  // Instagram documenta volúmenes de 1 a 100: un 0 podría ignorarse y sonar a 100. Con 1 no se oye.
  function entrada({ canal, assetId, caption, fecha, cancion, audioPropio }) {
    const automatico = canal.type !== 'profile';
    const instagram = { type: 'reel', shouldShareToFeed: true };
    if (cancion && automatico) {
      instagram.audio = {
        audioId: cancion.id, title: cancion.title, duration: cancion.duration, type: cancion.type,
        displayArtist: cancion.displayArtist ?? null, creatorUsername: cancion.creatorUsername ?? null,
        audioVolume: audioPropio ? 1 : 100, videoVolume: 100, // sin sonido propio, el video ya va en silencio
      };
    }
    return {
      channelId: canal.id, text: caption, mode: 'customScheduled', dueAt: fecha,
      schedulingType: automatico ? 'automatic' : 'notification',
      assets: [{ video: { id: assetId } }], metadata: { instagram },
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
