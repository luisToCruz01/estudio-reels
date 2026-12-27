// Redes donde se puede publicar un video y lo que pide cada una.
(function (raiz) {
  const REDES = {
    instagram: { nombre: 'Instagram', texto: 2200 }, tiktok: { nombre: 'TikTok', texto: 2200 }, youtube: { nombre: 'YouTube', texto: 5000 },
    facebook: { nombre: 'Facebook', texto: 5000 }, threads: { nombre: 'Threads', texto: 500 }, twitter: { nombre: 'X', texto: 280 },
    linkedin: { nombre: 'LinkedIn', texto: 3000 }, pinterest: { nombre: 'Pinterest', texto: 500 }, bluesky: { nombre: 'Bluesky', texto: 300 },
  };
  // Instagram cuenta cada salto de línea como dos
  const largo = (t) => [...t].length + (t.match(/\n/g) || []).length;

  /** Acorta un caption al límite de la red, cortando en un párrafo, una frase o una palabra. */
  function ajustar(texto, red) {
    const max = REDES[red]?.texto || 2200;
    let t = red === 'youtube' ? texto.replace(/[<>]/g, '') : texto;
    if (largo(t) <= max) return t;
    const letras = [...t]; let n = 0, i = 0;
    while (i < letras.length && n + (letras[i] === '\n' ? 2 : 1) <= max - 1) n += letras[i++] === '\n' ? 2 : 1;
    t = letras.slice(0, i).join('');
    const parrafo = t.lastIndexOf('\n\n'), frase = Math.max(...['. ', '? ', '! ', '.\n', '?\n', '!\n'].map((x) => t.lastIndexOf(x))) + 1;
    if (parrafo > t.length * 0.5) return t.slice(0, parrafo).trim();
    if (frase > t.length * 0.5) return t.slice(0, frase).trim();
    const palabra = t.lastIndexOf(' ');
    return (palabra > 0 ? t.slice(0, palabra) : t).trim() + '…';
  }

  const api = { REDES, ajustar, largo };
  if (typeof module !== 'undefined') module.exports = api; else raiz.Redes = api;
})(this);
