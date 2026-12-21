// Punto de entrada de los módulos. Cada mundo se carga por separado: si uno
// fallara, el resto del juego (y los mundos de siempre) siguen funcionando.
import './nucleo.js';

const MODULES = ['./album.js', './ajedrez.js', './piano.js', './rubik.js', './escuela.js', './cuadra.js', './cocina.js', './thiago-puente.js', './aviso-ios.js'];

for (const m of MODULES) import(m).catch(e => console.warn('No se pudo cargar ' + m, e));
