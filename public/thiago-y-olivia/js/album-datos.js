// Datos puros del álbum de pegatinas: catálogo por niño y por mundo, guardado
// con versión (y migración), concesión de pegatinas y sorpresa diaria.

export const VERSION = 1;
export const STORE_KEY = 'tyoAlbum';

// s(clave, nombre, motivo, fondo, forma)
const s = (key, name, motif, bg, shape = 'circle') => ({ key, name, motif, bg, shape });

export const CATALOG = {
  thiago: [
    { id: '0', name: 'Copa Thiago 3D', stickers: [
      s('copa0', 'Regate de oro', 'ball', ['#3ddc84', '#0f8a4a'], 'circle'),
      s('copa1', 'Cañonero', 'boot', ['#ffd23f', '#e08a00'], 'star'),
      s('copa2', 'Campeón de penaltis', 'trophy', ['#ff6b6b', '#b0173a'], 'shield'),
      s('3d0', 'Puertas 3D', 'cone', ['#7cc4ff', '#1d5fd0'], 'hex'),
      s('3d1', 'Precisión 3D', 'target', ['#ff9a3d', '#c4410f'], 'circle'),
      s('3d2', 'Final 3D', 'medal', ['#b78cff', '#5b2bb5'], 'star'),
    ] },
    { id: '1', name: 'Universo del cubo', stickers: [
      s('reto0', 'Calculadora humana', 'plus', ['#72f9d1', '#0b8f74'], 'hex'),
      s('reto1', 'Detective lógico', 'magnifier', ['#ffbc66', '#c46a00'], 'circle'),
      s('reto2', 'Maestro del cubo', 'cube', ['#ba9dff', '#5b2bb5'], 'star'),
    ] },
    { id: '2', name: 'Templo del dragón', stickers: [
      s('prueba0', 'Vuelo del sol', 'sun', ['#ffd23f', '#ff7a00'], 'circle'),
      s('prueba1', 'Cálculo de jade', 'gem', ['#3ddc84', '#0f6b4a'], 'hex'),
      s('prueba2', 'Guardián del dragón', 'flame', ['#ff6b4a', '#a3150f'], 'shield'),
    ] },
    { id: 'ajedrez', name: 'Castillo del ajedrez', stickers: [
      s('leccion-r', 'Tomasa la Torre', 'piece-r', ['#ffb27a', '#e05a00'], 'circle'),
      s('leccion-b', 'Alfi el Alfil', 'piece-b', ['#d2b8ff', '#7a46e0'], 'circle'),
      s('leccion-q', 'La Dama Dalia', 'piece-q', ['#ff9cc6', '#d1307a'], 'star'),
      s('leccion-k', 'El Rey Ramón', 'piece-k', ['#ffe27a', '#d19a00'], 'star'),
      s('leccion-n', 'Saltarín el Caballo', 'piece-n', ['#9ff7dc', '#139e78'], 'circle'),
      s('leccion-p', 'Pepe el Peón', 'piece-p', ['#a8d8ff', '#2f7bd6'], 'circle'),
      s('mates-8', '8 jaques mate', 'crown', ['#72f9d1', '#0b8f74'], 'hex'),
      s('mates-16', '16 jaques mate', 'crown', ['#ffd23f', '#c47f00'], 'hex'),
      s('mates-24', '24 jaques mate', 'crown', ['#ff8ab8', '#b0175a'], 'hex'),
      s('mates-32', 'Gran maestro', 'trophy', ['#b78cff', '#4a1d8a'], 'shield'),
    ] },
    { id: 'piano', name: 'Piano mágico', stickers: [
      s('estrellita', 'Estrellita', 'star', ['#5b6cff', '#1a1f6e'], 'circle'),
      s('alegria', 'Himno de la alegría', 'note', ['#ffd23f', '#e08a00'], 'star'),
      s('jacques', 'Frère Jacques', 'bell', ['#ffb27a', '#c4410f'], 'hex'),
      s('cumple', 'Cumpleaños feliz', 'cake', ['#ff9cc6', '#d1307a'], 'circle'),
      s('boton', 'Debajo un botón', 'mouse', ['#c9e8ff', '#4a8fd6'], 'cloud'),
      s('pollitos', 'Los pollitos dicen', 'chick', ['#fff07a', '#e0b800'], 'circle'),
    ] },
    { id: 'rubik', name: 'Entrenador del cubo', stickers: [
      s('capa2d', 'Segunda capa (derecha)', 'cube', ['#3ddc84', '#0f8a4a'], 'hex'),
      s('capa2i', 'Segunda capa (izquierda)', 'cube', ['#7cc4ff', '#1d5fd0'], 'hex'),
      s('cruz', 'Cruz amarilla', 'cross', ['#ffe27a', '#d19a00'], 'circle'),
      s('esquinas', 'Sune', 'swirl', ['#ffd23f', '#e08a00'], 'star'),
      s('permesq', 'Esquinas en su sitio', 'corners', ['#ffb27a', '#e05a00'], 'hex'),
      s('permar', 'Cubo resuelto', 'trophy', ['#b78cff', '#4a1d8a'], 'shield'),
      s('libre', 'Cubo libre', 'stopwatch', ['#ff6b6b', '#8a1030'], 'star'),
    ] },
  ],
  olivia: [
    { id: '3', name: 'Palacio arcoíris', stickers: [
      s('nivel0', 'Jardín de las coronas', 'flower', ['#ff9cc6', '#d1307a'], 'heart'),
      s('nivel1', 'Puentes de algodón', 'rainbow', ['#c9e8ff', '#5b8fe0'], 'cloud'),
      s('nivel2', 'Escalera real', 'crown', ['#ffe27a', '#d19a00'], 'star'),
    ] },
    { id: '4', name: 'Guerreras K-pop', stickers: [
      s('nivel0', 'Luces encendidas', 'bulb', ['#fff07a', '#e0b800'], 'circle'),
      s('nivel1', 'Notas que vuelan', 'note', ['#ff8ab8', '#b0175a'], 'heart'),
      s('nivel2', 'Estrella del concierto', 'mic', ['#b78cff', '#4a1d8a'], 'star'),
    ] },
    { id: '5', name: 'Villa Miau', stickers: [
      s('nivel0', 'Tres casitas', 'house', ['#ffb27a', '#e05a00'], 'circle'),
      s('nivel1', 'Gatitos a salvo', 'cat', ['#c9e8ff', '#4a8fd6'], 'heart'),
      s('nivel2', 'Familia reunida', 'paw', ['#ff9cc6', '#d1307a'], 'star'),
    ] },
    { id: 'escuela', name: 'La escuela de Olivia', stickers: [
      s('colores', 'Globos de colores', 'balloon', ['#ff8ab8', '#d1307a'], 'cloud'),
      s('contar', 'Contar gatitos', 'cat', ['#9ff7dc', '#139e78'], 'circle'),
      s('vocales', 'Las vocales', 'blocks', ['#a8d8ff', '#2f7bd6'], 'star'),
      s('letras', 'O de Olivia', 'letterO', ['#ffe27a', '#d19a00'], 'heart'),
    ] },
    { id: 'cuadra', name: 'La cuadra de Abu', stickers: [
      s('zanahoria', 'La zanahoria', 'carrot', ['#ffd0a0', '#e05a00'], 'circle'),
      s('cepillo', 'Caballito brillante', 'brush', ['#ffe27a', '#d19a00'], 'cloud'),
      s('herradura', 'La herradura', 'horseshoe', ['#a8d8ff', '#2f7bd6'], 'shield'),
      s('lazo', 'Lazos bonitos', 'ribbon', ['#ff9cc6', '#d1307a'], 'heart'),
      s('caballito', 'Caballito', 'horse', ['#9ff7dc', '#139e78'], 'star'),
    ] },
    { id: 'cocina', name: 'La cocina de la Abu', stickers: [
      s('batidor', 'El batidor', 'whisk', ['#d9f4ff', '#2f7bd6'], 'circle'),
      s('magdalena', 'La magdalena', 'cupcake', ['#ffd0e6', '#d1307a'], 'heart'),
      s('plato', 'La mesa puesta', 'plate', ['#fff2b3', '#d19a00'], 'cloud'),
      s('delantal', 'El delantal', 'apron', ['#ffe0ee', '#ff5c9a'], 'shield'),
      s('horno', 'La Abu y el horno', 'oven', ['#ffe0b3', '#e05a00'], 'star'),
    ] },
  ],
};

// Pegatinas sorpresa (una al día por jugar): distintas para cada niño.
const SURPRISE = {
  thiago: [['Cohete', 'rocket'], ['Planeta', 'planet'], ['Rayo', 'bolt'], ['Dinosaurio', 'dino'], ['Robot', 'robot'], ['Pez payaso', 'fish'],
    ['Helado', 'icecream'], ['Luna', 'moon'], ['Arcoíris', 'rainbow'], ['Cometa', 'kite'], ['Tiburón', 'shark'], ['Volcán', 'volcano']],
  olivia: [['Mariposa', 'butterfly'], ['Unicornio', 'unicorn'], ['Corazón', 'heart'], ['Helado', 'icecream'], ['Arcoíris', 'rainbow'], ['Flor', 'flower'],
    ['Luna', 'moon'], ['Pez', 'fish'], ['Fresa', 'strawberry'], ['Concha', 'shell'], ['Estrella de mar', 'starfish'], ['Pollito', 'chick']],
};
const SHAPES = ['circle', 'star', 'heart', 'hex', 'cloud'];
const PALETTES = [['#ff9cc6', '#d1307a'], ['#a8d8ff', '#2f7bd6'], ['#ffe27a', '#d19a00'], ['#9ff7dc', '#139e78'], ['#d2b8ff', '#7a46e0'], ['#ffb27a', '#e05a00']];
for (const kid of ['thiago', 'olivia'])
  CATALOG[kid].push({ id: 'sorpresa', name: 'Sorpresas del día', stickers: SURPRISE[kid].map(([name, motif], i) => s('s' + i, name, motif, PALETTES[i % PALETTES.length], SHAPES[i % SHAPES.length])) });

export const fullKey = (page, key) => `${page}:${key}`;
export function find(kid, page, key) {
  const p = CATALOG[kid]?.find(p => p.id === String(page));
  const st = p?.stickers.find(x => x.key === key);
  return st ? { ...st, page: p.id, pageName: p.name, id: fullKey(p.id, key) } : null;
}
export const allStickers = kid => CATALOG[kid].flatMap(p => p.stickers.map(st => ({ ...st, page: p.id, pageName: p.name, id: fullKey(p.id, st.key) })));
export const total = kid => allStickers(kid).length;

export const empty = () => ({ v: VERSION, kids: { thiago: { have: {}, daily: '' }, olivia: { have: {}, daily: '' } } });

/** Convierte cualquier versión guardada a la actual. Lo desconocido se descarta sin romper. */
export function migrate(raw) {
  const d = empty();
  if (!raw || typeof raw !== 'object') return d;
  if (!raw.v) { // v0 (borrador): {thiago:['0:copa0', ...], olivia:[...]}
    for (const kid of ['thiago', 'olivia']) if (Array.isArray(raw[kid])) for (const id of raw[kid]) d.kids[kid].have[id] = 1;
    return d;
  }
  if (raw.v === 1) {
    for (const kid of ['thiago', 'olivia']) {
      const k = raw.kids?.[kid];
      if (k && typeof k.have === 'object') d.kids[kid].have = { ...k.have };
      if (k && typeof k.daily === 'string') d.kids[kid].daily = k.daily;
    }
    return d;
  }
  return d; // versión futura desconocida: empezar limpio antes que fallar
}

/** Concede una pegatina. Devuelve {data, sticker, isNew}. No modifica la entrada. */
export function award(data, kid, page, key, now = Date.now()) {
  const st = find(kid, page, key);
  if (!st) return { data, sticker: null, isNew: false };
  const have = data.kids[kid].have;
  if (have[st.id]) return { data, sticker: st, isNew: false };
  const next = structuredClone(data);
  next.kids[kid].have[st.id] = now;
  return { data: next, sticker: st, isNew: true };
}

export const today = (d = new Date()) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

/** Sorpresa del día: una pegatina sorpresa que no tenga, una vez por día y niño. */
export function daily(data, kid, day, rnd = Math.random) {
  if (data.kids[kid].daily === day) return { data, sticker: null, isNew: false };
  const left = CATALOG[kid].find(p => p.id === 'sorpresa').stickers.filter(st => !data.kids[kid].have[fullKey('sorpresa', st.key)]);
  let next = structuredClone(data);
  next.kids[kid].daily = day;
  if (!left.length) return { data: next, sticker: null, isNew: false };
  const pick = left[Math.floor(rnd() * left.length)];
  const r = award(next, kid, 'sorpresa', pick.key);
  return r;
}

export function counts(data, kid) {
  const have = data.kids[kid].have;
  const pages = CATALOG[kid].map(p => ({ id: p.id, name: p.name, have: p.stickers.filter(st => have[fullKey(p.id, st.key)]).length, total: p.stickers.length }));
  return { have: pages.reduce((a, p) => a + p.have, 0), total: total(kid), pages };
}
