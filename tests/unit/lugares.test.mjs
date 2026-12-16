/**
 * Lugares en español: GDELT (deduplicados y traducidos) y USGS (rumbos).
 */
import { describe, it, expect } from 'vitest';
import {
  formatearLugarGdelt, formatearLugarUSGS, corregirMayusculas, traducirPais, nombrePaisES, iso2DeNombreIngles,
} from '../../src/core/lugares.js';

describe('GDELT', () => {
  it('deduplica y traduce ciudad y país', () => {
    expect(formatearLugarGdelt('Manchester, Manchester, United Kingdom', 4)).toBe('Mánchester, Reino Unido');
    expect(formatearLugarGdelt('Rotherham, Rotherham, United Kingdom', 4)).toBe('Rotherham, Reino Unido');
    expect(formatearLugarGdelt("Kharkiv, Kharkivs'ka Oblast', Ukraine", 4)).toBe('Járkov, Ucrania');
    expect(formatearLugarGdelt('Sydney, New South Wales, Australia', 4)).toBe('Sídney, Australia');
    expect(formatearLugarGdelt('Beijing, Beijing, China', 4)).toBe('Pekín, China');
  });
  it('solo país, estados y ciudades de EEUU', () => {
    expect(formatearLugarGdelt('United States', 1)).toBe('Estados Unidos');
    expect(formatearLugarGdelt('Pennsylvania, United States', 2)).toBe('Pensilvania, Estados Unidos');
    expect(formatearLugarGdelt('Philadelphia, Pennsylvania, United States', 3)).toBe('Filadelfia, Pensilvania, Estados Unidos');
    expect(formatearLugarGdelt('Toronto, Ontario, Canada', 4)).toBe('Toronto, Canadá');
  });
  it('corrige la mayúscula que GDELT pone tras una letra no ASCII', () => {
    expect(corregirMayusculas('NariñO')).toBe('Nariño');
    expect(corregirMayusculas('MéXico')).toBe('México');
    expect(corregirMayusculas('McDonald ÉMILE')).toBe('McDonald ÉMILE');
    expect(formatearLugarGdelt('La Espriella, NariñO, Colombia', 4)).toBe('La Espriella, Colombia');
  });
  it('un país que no reconoce se deja como viene', () => {
    expect(traducirPais('Atlantis')).toBe('Atlantis');
    expect(formatearLugarGdelt('', 4)).toBe('');
  });
});

describe('USGS', () => {
  it('rumbo y país en español, sin rayas', () => {
    expect(formatearLugarUSGS('28 km SSW of Mendi, Papua New Guinea')).toBe('28 km al SSO de Mendi, Papúa Nueva Guinea');
    expect(formatearLugarUSGS('103 km SE of Vilyuchinsk, Russia')).toBe('103 km al SE de Vilyuchinsk, Rusia');
    expect(formatearLugarUSGS('5 km WNW of Ridgecrest, CA')).toBe('5 km al ONO de Ridgecrest, CA');
    expect(formatearLugarUSGS('Fiji region')).toBe('Región de Fiyi');
    expect(formatearLugarUSGS('Kermadec Islands, New Zealand')).toBe('Kermadec Islands, Nueva Zelanda');
  });
  it('países con nombre especial', () => {
    expect(nombrePaisES('GB')).toBe('Reino Unido');
    expect(iso2DeNombreIngles('Turkey')).toBe('TR');
    expect(traducirPais('Democratic Republic of the Congo')).toBe('RD del Congo');
  });
});
