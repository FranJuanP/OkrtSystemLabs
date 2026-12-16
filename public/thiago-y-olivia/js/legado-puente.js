// Puente de los mundos de siempre de Trueno con los módulos: el cálculo del
// Universo del cubo y del Templo del dragón, y el examen final del Cubo 3D.
import { T } from './nucleo.js';
import * as calculo from './calculo.js';
import { start } from './cubo-examen.js';

const B = T();
B.calculo = calculo;
B.cuboExamen = { start };
