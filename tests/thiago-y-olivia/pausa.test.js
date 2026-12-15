import { describe, it, expect } from 'vitest';
import { makeClock } from '../../public/thiago-y-olivia/js/pausa.js';

// reloj real y temporizadores falsos
function fake() {
  let t = 1000; const q = new Map(); let n = 0;
  const set = (fn, ms) => { const h = ++n; q.set(h, { fn, at: t + ms }); return h; };
  const clear = h => q.delete(h);
  const advance = ms => {
    const end = t + ms;
    for (;;) {
      const next = [...q.entries()].sort((a, b) => a[1].at - b[1].at)[0];
      if (!next || next[1].at > end) break;
      t = next[1].at; q.delete(next[0]); next[1].fn();
    }
    t = end;
  };
  return { real: () => t, set, clear, advance };
}

describe('reloj pausable', () => {
  it('el tiempo de juego se congela en la pausa', () => {
    const f = fake(), c = makeClock(f.real, f.set, f.clear);
    const t0 = c.now();
    f.advance(500); expect(c.now() - t0).toBe(500);
    expect(c.pause()).toBe(true); expect(c.paused).toBe(true);
    f.advance(10000); expect(c.now() - t0).toBe(500);
    expect(c.resume()).toBe(true);
    f.advance(250); expect(c.now() - t0).toBe(750);
  });

  it('un temporizador espera lo que le faltaba al reanudar', () => {
    const f = fake(), c = makeClock(f.real, f.set, f.clear);
    const log = [];
    c.after(() => log.push('a'), 1000);
    f.advance(600); c.pause();
    f.advance(5000); expect(log).toEqual([]);
    c.resume(); f.advance(399); expect(log).toEqual([]);
    f.advance(1); expect(log).toEqual(['a']);
    expect(c.pending).toBe(0);
  });

  it('un temporizador creado en pausa no corre hasta reanudar', () => {
    const f = fake(), c = makeClock(f.real, f.set, f.clear);
    const log = [];
    c.pause(); c.after(() => log.push('b'), 100); f.advance(1000);
    expect(log).toEqual([]);
    c.resume(); f.advance(100); expect(log).toEqual(['b']);
  });

  it('cancelar funciona en marcha y en pausa', () => {
    const f = fake(), c = makeClock(f.real, f.set, f.clear);
    const log = [];
    const a = c.after(() => log.push('a'), 100), b = c.after(() => log.push('b'), 100);
    c.cancel(a); c.pause(); c.cancel(b); c.resume(); f.advance(500);
    expect(log).toEqual([]);
  });

  it('lo guardado durante la pausa se ejecuta al reanudar, una sola vez', () => {
    const f = fake(), c = makeClock(f.real, f.set, f.clear);
    let n = 0;
    c.pause(); c.hold(() => n++); c.hold(() => n++);
    expect(n).toBe(0);
    c.resume(); c.pause(); c.resume();
    expect(n).toBe(2);
  });

  it('pausar dos veces no acumula y reanudar sin pausa no hace nada', () => {
    const f = fake(), c = makeClock(f.real, f.set, f.clear);
    const t0 = c.now();
    expect(c.resume()).toBe(false);
    c.pause(); f.advance(100); expect(c.pause()).toBe(false); f.advance(100); c.resume();
    expect(c.now()).toBe(t0);
  });
});
