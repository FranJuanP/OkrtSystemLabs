// Reloj que se puede pausar: el tiempo de los mundos nuevos se congela en la
// pausa y, al reanudar, cada temporizador y animación sigue donde estaba.
// Lógica pura (el reloj real y los temporizadores se inyectan) para probarla.

export function makeClock(real = () => performance.now(), set = (f, ms) => setTimeout(f, ms), clear = h => clearTimeout(h)) {
  let off = 0;        // tiempo total pasado en pausa
  let since = null;   // instante real en que empezó la pausa
  let seq = 0;
  const timers = new Map(), held = [];
  const now = () => (since ?? real()) - off;
  function arm(id, t) {
    t.h = set(() => { if (timers.get(id) !== t) return; timers.delete(id); t.fn(); }, Math.max(0, t.due - now()));
  }
  return {
    now,
    get paused() { return since !== null; },
    get pending() { return timers.size; },
    /** como setTimeout, pero en tiempo de juego */
    after(fn, ms = 0) {
      const id = ++seq, t = { fn, due: now() + ms, h: null };
      timers.set(id, t);
      if (since === null) arm(id, t);
      return id;
    },
    cancel(id) {
      const t = timers.get(id);
      if (t) { clear(t.h); timers.delete(id); }
    },
    /** guarda una función para cuando se reanude */
    hold(fn) { held.push(fn); },
    pause() {
      if (since !== null) return false;
      since = real();
      for (const t of timers.values()) clear(t.h);
      return true;
    },
    resume() {
      if (since === null) return false;
      off += real() - since; since = null;
      for (const [id, t] of timers) arm(id, t);
      for (const fn of held.splice(0)) fn();
      return true;
    },
  };
}
