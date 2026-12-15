import { describe, it, expect } from 'vitest';
import { isIOS, shouldShow, TEXT } from '../../public/thiago-y-olivia/js/aviso-ios.js';

const IPHONE = 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Mobile/15E148 Safari/604.1';
const IPAD = 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Safari/605.1.15';
const ANDROID = 'Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0 Mobile Safari/537.36';

describe('aviso de la pantalla de inicio en iPad/iPhone', () => {
  it('reconoce iPhone y el iPad que se presenta como Mac táctil', () => {
    expect(isIOS({ ua: IPHONE, platform: 'iPhone' })).toBe(true);
    expect(isIOS({ ua: IPAD, platform: 'MacIntel', maxTouchPoints: 5 })).toBe(true);
    expect(isIOS({ ua: IPAD, platform: 'MacIntel', maxTouchPoints: 0 })).toBe(false); // un Mac de verdad
    expect(isIOS({ ua: ANDROID, platform: 'Linux armv8l', maxTouchPoints: 5 })).toBe(false);
  });
  it('solo fuera del modo standalone y una sola vez', () => {
    const base = { ua: IPHONE, platform: 'iPhone', maxTouchPoints: 5 };
    expect(shouldShow({ ...base, standalone: false, seen: false })).toBe(true);
    expect(shouldShow({ ...base, standalone: true, seen: false })).toBe(false);
    expect(shouldShow({ ...base, standalone: false, seen: true })).toBe(false);
    expect(shouldShow({ ua: ANDROID, platform: 'Linux', standalone: false, seen: false })).toBe(false);
  });
  it('texto para adultos sin rayas largas', () => {
    expect(TEXT).toBe('Añade el juego a la pantalla de inicio para que no se borre el álbum (Compartir → Añadir a pantalla de inicio).');
    expect(TEXT).not.toMatch(/[—–]/);
  });
});
