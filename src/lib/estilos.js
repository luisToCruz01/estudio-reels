// Catálogo de fuentes y fondos. "instagram" agrupa alternativas libres con el
// aspecto de las categorías de Instagram (las originales no se pueden redistribuir).
(function (raiz) {
  const FUENTES = [
    { id: 'LibreCaslonCondensed', nombre: 'Editorial', grupo: 'instagram', espacio: -0.02, escala: 1.12 },
    { id: 'Inter', nombre: 'Clásica', grupo: 'instagram', espacio: -0.02 },
    { id: 'Montserrat', nombre: 'Moderna', grupo: 'instagram', espacio: 0, escala: 0.94 },
    { id: 'CourierPrime', nombre: 'Máquina de escribir', grupo: 'instagram', espacio: -0.02, escala: 0.92 },
    { id: 'BebasNeue', nombre: 'Fuerte', grupo: 'instagram', espacio: 0.01, escala: 1.15 },
    { id: 'Pacifico', nombre: 'Neón', grupo: 'instagram', espacio: 0 },
    { id: 'ComicNeue', nombre: 'Cómic', grupo: 'instagram', espacio: 0 },
    { id: 'Caveat', nombre: 'A mano', grupo: 'instagram', espacio: 0, escala: 1.3 },
    { id: 'InstrumentSerif', nombre: 'Instrument', grupo: 'mas', espacio: 0, escala: 1.15 },
    { id: 'PlayfairDisplay', nombre: 'Playfair', grupo: 'mas', espacio: 0 },
    { id: 'DMSerifDisplay', nombre: 'DM Serif', grupo: 'mas', espacio: 0 },
    { id: 'Cormorant', nombre: 'Cormorant', grupo: 'mas', espacio: 0, escala: 1.1 },
    { id: 'Lora', nombre: 'Lora', grupo: 'mas', espacio: 0 },
    { id: 'Poppins', nombre: 'Poppins', grupo: 'mas', espacio: -0.01 },
    { id: 'Oswald', nombre: 'Oswald', grupo: 'mas', espacio: 0 },
    { id: 'Nunito', nombre: 'Nunito', grupo: 'mas', espacio: 0 },
    { id: 'DancingScript', nombre: 'Dancing', grupo: 'mas', espacio: 0, escala: 1.15 },
  ];
  const FONDOS = [
    { id: 'blanco', nombre: 'Blanco', caja: '#ffffff', texto: '#000000' },
    { id: 'negro', nombre: 'Negro', caja: '#000000', texto: '#ffffff' },
    { id: 'blanco_suave', nombre: 'Blanco translúcido', caja: 'rgba(255,255,255,.78)', texto: '#111111' },
    { id: 'negro_suave', nombre: 'Negro translúcido', caja: 'rgba(0,0,0,.55)', texto: '#ffffff' },
    { id: 'crema', nombre: 'Crema', caja: '#f6ead7', texto: '#3b2a1e' },
    { id: 'rosa', nombre: 'Rosa', caja: '#f7c6d4', texto: '#4a1626' },
    { id: 'vino', nombre: 'Vino', caja: '#6d1a36', texto: '#ffffff' },
    { id: 'rojo', nombre: 'Rojo', caja: '#d3263a', texto: '#ffffff' },
    { id: 'lila', nombre: 'Lila', caja: '#d9ccf2', texto: '#2f1d55' },
    { id: 'turquesa', nombre: 'Turquesa', caja: '#0a8397', texto: '#ffffff' },
    { id: 'sin_sombra', nombre: 'Sin caja, con sombra', caja: null, texto: '#ffffff', sombra: true },
    { id: 'sin_contorno', nombre: 'Sin caja, con contorno', caja: null, texto: '#ffffff', contorno: '#000000' },
  ];
  const api = { FUENTES, FONDOS };
  if (typeof module !== 'undefined') module.exports = api; else raiz.Estilos = api;
})(this);
