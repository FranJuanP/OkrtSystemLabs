// Recorridos de los mundos nuevos para e2e.mjs: abrir, completar un reto con
// el hook de prueba (window.TYO.test, solo con window.__TYO_TEST__) y salir.
import path from 'node:path';

async function openWorld(page, h, kid, title, sel) {
  await h.pickKid(page, kid);
  await shot(page, h, 'mundos-' + kid);
  const card = page.locator('#lvList .lv', { hasText: title });
  await card.scrollIntoViewIfNeeded();
  await card.click();
  await page.waitForSelector(sel + ':not(.hide)');
  h.ok(true, `${title} abre`);
}
const exit = (page, sel) => page.evaluate(s => document.querySelector(s + ' [data-exit]').click(), sel);
// pausa: congela el tiempo de juego, Continuar sigue donde estaba
async function pauseCheck(page, h, sel, label, extra) {
  await page.click(sel + ' [data-pause]');
  await page.waitForSelector('.tyo-pause');
  const t1 = await page.evaluate(() => window.TYO.test.clock.now());
  const before = extra && await extra();
  await page.waitForTimeout(1500);
  const t2 = await page.evaluate(() => window.TYO.test.clock.now());
  const during = extra && await extra();
  h.ok(t1 === t2 && JSON.stringify(before) === JSON.stringify(during), `${label}: la pausa congela el tiempo`);
  h.ok(await page.locator('.tyo-pause .btn', { hasText: 'Continuar' }).count() === 1 && await page.locator('.tyo-pause .btn', { hasText: 'Salir al menú' }).count() === 1, `${label}: panel Continuar / Salir al menú`);
  await shot(page, h, label + '-pausa');
  return { t2, before };
}
async function resumeCheck(page, h, label) {
  await page.click('.tyo-pause [data-go]');
  await page.waitForTimeout(400);
  const t3 = await page.evaluate(() => window.TYO.test.clock.now());
  h.ok(!(await page.$('.tyo-pause')) && !(await page.evaluate(() => window.TYO.test.clock.paused)), `${label}: Continuar reanuda`);
  return t3;
}
// el mundo suena con su propia pista: la pide al abrir (audio/<nombre>.mp3) y la tiene con nivel en FILE_LEVELS
async function trackCheck(page, h, label, name) {
  const asked = await page.waitForFunction(n => window.TYO.soundtrack.current === n && performance.getEntriesByType('resource')
    .some(e => e.name.includes('audio/' + n + '.mp3') && (!e.responseStatus || e.responseStatus === 200)), name, { timeout: 10000 }).then(() => true, () => false);
  const now = await page.evaluate(() => window.TYO.soundtrack.current);
  h.ok(asked, `${label}: pide su pista audio/${name}.mp3` + (asked ? '' : ` (suena ${JSON.stringify(now)})`));
}
const shot = (page, h, n) => h.shots && page.screenshot({ path: path.join(h.shots, `${h.name}-${n}.png`) });

export default [
  {
    kid: 'thiago',
    async run(page, h) {
      await openWorld(page, h, 'thiago', 'Castillo del ajedrez', '#chess');
      await shot(page, h, 'ajedrez-menu');
      await page.evaluate(() => window.TYO.test.ajedrez.lesson(0));
      await page.waitForTimeout(300);
      await page.evaluate(() => window.TYO.test.ajedrez.hook.solveLesson());
      await page.waitForTimeout(500);
      h.ok(await page.evaluate(() => !!window.TYO.test.ajedrez.data().lessons.r), 'ajedrez: lección de la torre superada');
      await shot(page, h, 'ajedrez-leccion');
      await pauseCheck(page, h, '#chess', 'ajedrez'); await resumeCheck(page, h, 'ajedrez');
      // jugada real con toques: problema 1, torre de a1 a a8
      await page.evaluate(() => window.TYO.test.ajedrez.puzzle(0));
      await page.waitForTimeout(400);
      const box = await page.locator('#chess .board canvas').boundingBox();
      const tap = async n => { const f = 'abcdefgh'.indexOf(n[0]), r = 8 - +n[1]; await page.mouse.click(box.x + (f + .5) * box.width / 8, box.y + (r + .5) * box.height / 8); await page.waitForTimeout(150); };
      await tap('a1'); await tap('a8');
      await page.waitForTimeout(800);
      h.ok(await page.evaluate(() => !!window.TYO.test.ajedrez.data().mates[0]), 'ajedrez: mate con toques en el tablero');
      await page.waitForTimeout(2300);
      await page.evaluate(() => window.TYO.test.ajedrez.puzzle(20));
      await page.waitForTimeout(300);
      await page.evaluate(() => window.TYO.test.ajedrez.hook.solvePuzzle());
      await page.waitForTimeout(700);
      h.ok(await page.evaluate(() => !!window.TYO.test.ajedrez.data().mates[20]), 'ajedrez: mate en 1 resuelto');
      await shot(page, h, 'ajedrez-mate');
      await page.waitForTimeout(1800);
      await exit(page, '#chess');
      await page.waitForSelector('#scrLevels:not(.hide)');
    },
  },
  {
    kid: 'thiago',
    async run(page, h) {
      await openWorld(page, h, 'thiago', 'Piano mágico', '#piano');
      await shot(page, h, 'piano-menu');
      await page.evaluate(() => { window.TYO.test.piano.start(0, 'learn'); window.TYO.test.piano.auto(10); });
      await page.waitForFunction(() => !window.TYO.test.piano.state() || window.TYO.test.piano.state().ended, null, { timeout: 30000 });
      h.ok(await page.evaluate(() => !!window.TYO.test.piano.data().songs.estrellita?.learn), 'piano: Estrellita aprendida');
      await page.waitForTimeout(2300);
      await page.evaluate(() => window.TYO.test.piano.start(4, 'play'));
      await page.waitForTimeout(3400);
      // toque real sobre la tecla Do
      const box = await page.locator('#piano .stage canvas').boundingBox();
      await page.mouse.click(box.x + box.width / 22, box.y + box.height - 20);
      await shot(page, h, 'piano-tocar');
      const st = () => page.evaluate(() => window.TYO.test.piano.state().time);
      const { before: tp } = await pauseCheck(page, h, '#piano', 'piano', st);
      await resumeCheck(page, h, 'piano');
      const tq = await st();
      h.ok(tq >= tp && tq - tp < 1, `piano: la canción sigue donde estaba (${tp.toFixed(2)} s -> ${tq.toFixed(2)} s)`);
      await page.evaluate(() => window.TYO.test.piano.auto(3));
      await page.waitForFunction(() => !window.TYO.test.piano.state() || window.TYO.test.piano.state().ended, null, { timeout: 30000 });
      h.ok(await page.evaluate(() => (window.TYO.test.piano.data().songs.boton?.stars || 0) >= 1), 'piano: Debajo un botón tocada con estrellas');
      await page.waitForTimeout(2300);
      await exit(page, '#piano');
      await page.waitForSelector('#scrLevels:not(.hide)');
    },
  },
  {
    kid: 'thiago',
    async run(page, h) {
      await openWorld(page, h, 'thiago', 'Entrenador del cubo', '#rubik');
      await shot(page, h, 'rubik-menu');
      await page.evaluate(() => window.TYO.test.rubik.step(2));
      await page.waitForTimeout(400);
      await shot(page, h, 'rubik-paso');
      // dos giros reales pulsando el botón que brilla y uno equivocado (se deshace solo)
      for (let k = 0; k < 2; k++) { await page.click('#rubik .moves button.want'); await page.waitForTimeout(600); }
      await page.evaluate(() => window.TYO.test.rubik.wrong());
      await page.waitForTimeout(1200);
      await page.evaluate(() => window.TYO.test.rubik.solveStep());
      await page.waitForTimeout(600);
      h.ok(await page.evaluate(() => !!window.TYO.test.rubik.data().steps.cruz), 'cubo: cruz amarilla conseguida');
      await shot(page, h, 'rubik-hecho');
      await page.waitForTimeout(2300);
      await page.evaluate(() => window.TYO.test.rubik.free(4));
      await page.waitForTimeout(300);
      await page.click('#rubik [data-hint]');
      await page.waitForTimeout(300);
      const libreTxt = await page.locator('#rubik [data-msg]').textContent();
      h.ok(/^Ahora toca (la cruz blanca|las esquinas blancas|la segunda capa|la cruz amarilla|toda la cara amarilla|colocar las esquinas|colocar las aristas)\. Una pista: gira /.test(libreTxt) && await page.locator('#rubik [data-m].want').count() === 1,
        'cubo: la pista del modo libre sigue el método por capas (' + libreTxt.slice(0, 34) + '...)');
      await shot(page, h, 'rubik-libre');
      await page.evaluate(() => window.TYO.test.rubik.hook.solveFree());
      await page.waitForTimeout(600);
      h.ok(await page.evaluate(() => window.TYO.test.rubik.data().libre >= 1), 'cubo: modo libre resuelto');
      await page.waitForTimeout(2300);
      await pauseCheck(page, h, '#rubik', 'cubo');
      await page.click('.tyo-pause [data-out]');
      await page.waitForSelector('#scrLevels:not(.hide)');
      h.ok(!(await page.$('.tyo-pause')) && !(await page.evaluate(() => window.TYO.test.clock.paused)), 'cubo: Salir al menú desde la pausa');
    },
  },
  {
    kid: 'olivia',
    async run(page, h) {
      await openWorld(page, h, 'olivia', 'La escuela de Olivia', '#school');
      await page.waitForTimeout(300);
      await shot(page, h, 'escuela-menu');
      const E = 'window.TYO.test.escuela';
      const ready = () => page.waitForFunction(() => { const s = window.TYO.test.escuela.state(); return s && (s.reward || !s.locked); }, null, { timeout: 30000 });
      // contar: una respuesta equivocada (los cuenta juntas) y una buena
      await page.evaluate(() => window.TYO.test.escuela.start(1));
      await page.waitForTimeout(2200); await ready();
      await shot(page, h, 'escuela-contar');
      await page.evaluate(() => window.TYO.test.escuela.wrong());
      await page.waitForTimeout(300); await ready();
      await page.evaluate(() => window.TYO.test.escuela.answer());
      await page.waitForTimeout(400); await ready();
      h.ok(await page.evaluate(() => window.TYO.test.escuela.state().round === 1), 'escuela: gatitos contados');
      // letras: captura de la primera ronda
      await page.evaluate(() => window.TYO.test.escuela.start(2));
      await page.waitForTimeout(2200); await ready();
      await shot(page, h, 'escuela-letras');
      // colores: completa la actividad entera con un toque real en el primer globo bueno
      await page.evaluate(() => window.TYO.test.escuela.start(0));
      await page.waitForTimeout(2200); await ready();
      await shot(page, h, 'escuela-colores');
      await ready(); await page.evaluate(() => window.TYO.test.escuela.answer()); await page.waitForTimeout(200);
      const es = () => page.evaluate(() => window.TYO.test.escuela.state());
      const { before: e0 } = await pauseCheck(page, h, '#school', 'escuela', es);
      h.ok(e0.locked, 'escuela: la pausa llega con la ronda siguiente pendiente');
      await resumeCheck(page, h, 'escuela');
      await ready();
      h.ok(!(await es()).locked, 'escuela: al reanudar llega la ronda siguiente');
      for (let k = 1; k < 5; k++) { await ready(); await page.evaluate(() => window.TYO.test.escuela.answer()); await page.waitForTimeout(300); }
      await page.waitForFunction(() => window.TYO.test.escuela.state()?.reward, null, { timeout: 30000 });
      await page.waitForTimeout(900);
      await shot(page, h, 'escuela-premio');
      h.ok(await page.evaluate(() => !!window.TYO.test.escuela.data().done.colores), 'escuela: colores completados con premio');
      await page.waitForTimeout(2500);
      await exit(page, '#school');
      await page.waitForSelector('#scrLevels:not(.hide)');
    },
  },
  {
    kid: 'olivia',
    async run(page, h) {
      await openWorld(page, h, 'olivia', 'La cuadra de Abu', '#stable');
      await page.waitForTimeout(400);
      await shot(page, h, 'cuadra-menu');
      await trackCheck(page, h, 'cuadra', 'cuadra');
      h.ok(await page.evaluate(() => { const im = document.querySelector('img[data-face="abu"]'); return !!window.TYO.FACES.abu && im.naturalWidth === 320 && im.naturalHeight === 320; }), 'cuadra: FACES.abu cargada (320×320)');
      const small = () => page.evaluate(() => [...document.querySelectorAll('#stable button')].filter(b => b.getClientRects().length && (b.offsetWidth < 64 || b.offsetHeight < 64)).map(b => b.getAttribute('aria-label') || b.textContent.trim()));
      let tiny = await small();
      h.ok(tiny.length === 0, 'cuadra: botones de 64 px o más' + (tiny.length ? ': ' + tiny.join(', ') : ''));
      const st = () => page.evaluate(() => window.TYO.test.cuadra.state());
      const until = (fn, arg) => page.waitForFunction(fn, arg, { timeout: 20000 });
      const ready = kind => until(k => { const s = window.TYO.test.cuadra.state(); return s && !s.locked && (!k || s.kind === k); }, kind);
      // 1. cuidar: cepillar y dar la zanahoria con el dedo de verdad
      await page.click('#stable [data-a="0"]');
      await ready('cepillar');
      const box = await page.locator('#stable .stage canvas').boundingBox();
      const { geo } = await st(), [x0, y0, x1, y1] = geo.body;
      await page.mouse.move(box.x + x0 + 4, box.y + y0 + 4);
      await page.mouse.down();
      for (let v = .08; v < 1; v += .14) for (let u = .04; u <= .96; u += .06) await page.mouse.move(box.x + x0 + (x1 - x0) * u, box.y + y0 + (y1 - y0) * v, { steps: 2 });
      await shot(page, h, 'cuadra-cepillar');
      await page.mouse.up();
      h.ok((await st()).progress === 1, 'cuadra: cepillado con el dedo hasta llenar la barra');
      await ready('comer');
      const g2 = (await st()).geo;
      await page.mouse.move(box.x + g2.item[0], box.y + g2.item[1]);
      await page.mouse.down();
      await page.mouse.move(box.x + g2.mouth[0], box.y + g2.mouth[1], { steps: 12 });
      await page.mouse.up();
      await page.waitForTimeout(200);
      h.ok((await st()).locked, 'cuadra: Caballito se come la zanahoria arrastrada a la boca');
      await ready('beber');
      await shot(page, h, 'cuadra-beber');
      const { before: c0 } = await pauseCheck(page, h, '#stable', 'cuadra', st);
      h.ok(c0.kind === 'beber', 'cuadra: la pausa llega en mitad de la ronda');
      await resumeCheck(page, h, 'cuadra');
      for (let k = 0; k < 7; k++) { await ready(); await page.evaluate(() => window.TYO.test.cuadra.solve()); await page.waitForTimeout(150); }
      await until(() => window.TYO.test.cuadra.state()?.reward);
      await page.waitForSelector('#stable .win .stk-card', { timeout: 6000 });
      h.ok(await page.evaluate(() => !!window.TYO.test.cuadra.data().done.cuidar), 'cuadra: cuidar completado');
      h.ok(await page.evaluate(() => document.querySelector('#stable .win .stk-card').textContent.includes('Caballito brillante')), 'cuadra: la pegatina sale dentro del panel de victoria');
      await page.waitForTimeout(600);
      await shot(page, h, 'cuadra-premio');
      tiny = await small();
      h.ok(tiny.length === 0, 'cuadra: botones del panel de 64 px o más');
      // 2. el paseo: el prado, un salto con el botón y llegada
      await page.click('#stable .win [data-home]');
      await page.click('#stable [data-a="1"]');
      await page.click('#stable [data-l="0"]');
      await until(() => window.TYO.test.cuadra.state()?.go);
      await page.waitForTimeout(500);
      await shot(page, h, 'cuadra-paseo'); // Olivia montada, con Caballito en el suelo
      h.ok(await page.evaluate(() => typeof window.TYO.drawKid === 'function'), 'cuadra: la jinete se dibuja con drawKid del juego');
      await page.click('#stable .jump');
      await page.waitForTimeout(500);
      await shot(page, h, 'cuadra-salto');
      const p1 = await st();
      h.ok(p1.pos > 0 && p1.length === 60, 'cuadra: Caballito avanza solo por el prado');
      await page.evaluate(() => window.TYO.test.cuadra.solve());
      await until(() => window.TYO.test.cuadra.state()?.reward);
      await page.waitForSelector('#stable .win .stk-card', { timeout: 6000 });
      h.ok(await page.evaluate(() => window.TYO.test.cuadra.data().levels.prado === true), 'cuadra: paseo por el prado completado');
      // 3. poner guapo: tres colores, foto con Abu y vestido guardado
      await page.click('#stable .win [data-home]');
      await page.click('#stable [data-a="2"]');
      for (let k = 0; k < 3; k++) { await until(() => { const s = window.TYO.test.cuadra.state(); return s && !s.locked && s.part !== undefined; }); await page.waitForTimeout(150); await page.evaluate(() => window.TYO.test.cuadra.solve()); await page.waitForTimeout(1700); }
      await until(() => window.TYO.test.cuadra.state()?.ready);
      await shot(page, h, 'cuadra-guapo');
      await page.evaluate(() => window.TYO.test.cuadra.solve());
      await until(() => window.TYO.test.cuadra.state()?.reward);
      await page.waitForTimeout(2300); // sin el confeti encima
      await shot(page, h, 'cuadra-foto');
      const outfit = await page.evaluate(() => JSON.parse(localStorage.getItem('tyoCuadra')).outfit);
      h.ok(outfit.lazos && outfit.manta && outfit.silla, `cuadra: vestido guardado (${outfit.lazos}, ${outfit.manta}, ${outfit.silla})`);
      await page.waitForTimeout(3400); // la segunda pegatina (Caballito) entra en el panel
      await exit(page, '#stable');
      await page.waitForSelector('#scrLevels:not(.hide)');
    },
  },
  {
    kid: 'olivia',
    async run(page, h) {
      await openWorld(page, h, 'olivia', 'La cocina de la Abu', '#kitchen');
      await page.waitForTimeout(400);
      await shot(page, h, 'cocina-menu');
      await trackCheck(page, h, 'cocina', 'cocina');
      h.ok(await page.evaluate(() => { const im = document.querySelector('img[data-face="tomasa"]'); return !!window.TYO.FACES.tomasa && window.TYO.FACES.tomasa !== window.TYO.FACES.abu && im.naturalWidth === 320 && im.naturalHeight === 320; }), 'cocina: FACES.tomasa cargada (320×320), distinta de FACES.abu');
      const small = () => page.evaluate(() => [...document.querySelectorAll('#kitchen button')].filter(b => b.getClientRects().length && (b.offsetWidth < 64 || b.offsetHeight < 64)).map(b => b.getAttribute('aria-label') || b.textContent.trim()));
      let tiny = await small();
      h.ok(tiny.length === 0, 'cocina: botones de 64 px o más' + (tiny.length ? ': ' + tiny.join(', ') : ''));
      const st = () => page.evaluate(() => window.TYO.test.cocina.state());
      const until = (fn, arg, ms = 20000) => page.waitForFunction(fn, arg, { timeout: ms });
      const ready = kind => until(k => { const s = window.TYO.test.cocina.state(); return s && !s.locked && (!k || s.kind === k); }, kind);
      const solve = () => page.evaluate(() => window.TYO.test.cocina.solve());
      const drag = async (box, from, to) => { await page.mouse.move(box.x + from[0], box.y + from[1]); await page.mouse.down(); await page.mouse.move(box.x + to[0], box.y + to[1], { steps: 12 }); await page.mouse.up(); };
      // 1. magdalenas: harina y un huevo arrastrados con el dedo, remover en círculos, el horno de la Abu y fideos
      await page.click('#kitchen [data-a="0"]');
      await ready('harina');
      const box = await page.locator('#kitchen .stage canvas').boundingBox();
      let g = (await st()).geo;
      await drag(box, g.item, g.bowl);
      await page.waitForTimeout(600);
      h.ok((await st()).flour === true, 'cocina: la harina arrastrada cae en el bol');
      await ready('huevos');
      g = (await st()).geo;
      await drag(box, g.item, g.bowl);
      await page.waitForTimeout(600);
      h.ok((await st()).eggs === 1, 'cocina: el primer huevo arrastrado cae en el bol (la voz cuenta «¡Uno!»)');
      await shot(page, h, 'cocina-huevos');
      for (let k = 0; k < 2; k++) { await ready('huevos'); await solve(); await page.waitForTimeout(500); }
      await ready('remover');
      g = (await st()).geo;
      const [bx, by, br] = g.bowl;
      await page.mouse.move(box.x + bx + br * .6, box.y + by); await page.mouse.down();
      for (let k = 0; k < 24; k++) await page.mouse.move(box.x + bx + Math.cos(k * .45) * br * .6, box.y + by + Math.sin(k * .45) * br * .6, { steps: 2 });
      await shot(page, h, 'cocina-remover');
      await page.mouse.up();
      const s1 = await st();
      h.ok(s1.stir > .3, `cocina: remover en círculos llena la barra (${Math.round(s1.stir * 100)} %)`);
      if (s1.kind === 'remover' && !s1.locked) await solve();
      await until(() => window.TYO.test.cocina.state()?.oven);
      await page.waitForTimeout(2600);
      await shot(page, h, 'cocina-horno'); // la Abu abre el horno; el reloj se vacía
      const { before: o0 } = await pauseCheck(page, h, '#kitchen', 'cocina', st);
      h.ok(o0.oven && o0.ovenT > 0, 'cocina: la pausa llega con el horno en marcha');
      await resumeCheck(page, h, 'cocina');
      await solve(); // sin esperar al horno entero
      await ready('decorar');
      g = (await st()).geo;
      await page.mouse.click(box.x + g.colors[0][0], box.y + g.colors[0][1]);
      await page.waitForTimeout(300);
      h.ok((await st()).decor[0] === 'rojo', 'cocina: tocar el rojo pone fideos rojos en la primera magdalena');
      await shot(page, h, 'cocina-decorar');
      for (let k = 0; k < 3; k++) { await ready('decorar'); await solve(); await page.waitForTimeout(200); }
      await until(() => window.TYO.test.cocina.state()?.reward);
      await page.waitForSelector('#kitchen .win .stk-card', { timeout: 6000 });
      h.ok(await page.evaluate(() => !!window.TYO.test.cocina.data().done.magdalenas), 'cocina: magdalenas completadas');
      h.ok(await page.evaluate(() => document.querySelector('#kitchen .win .stk-card').textContent.includes('La magdalena')), 'cocina: la pegatina sale dentro del panel de victoria');
      await page.waitForTimeout(600);
      await shot(page, h, 'cocina-premio');
      tiny = await small();
      h.ok(tiny.length === 0, 'cocina: botones del panel de 64 px o más');
      // 2. la mesa: un plato arrastrado a su silueta (con imán) y los cuatro sentados
      await page.click('#kitchen .win [data-home]');
      await page.click('#kitchen [data-a="1"]');
      await ready();
      g = (await st()).geo;
      await drag(box, g.trayItem, [g.slot[0] + 25, g.slot[1] + 15]); // suelto cerca: el imán lo encaja
      await page.waitForTimeout(400);
      h.ok((await st()).table === 1, 'cocina: el plato soltado cerca encaja en su silueta');
      await shot(page, h, 'cocina-mesa');
      for (let k = 0; k < 15; k++) { await ready(); await solve(); await page.waitForTimeout(120); }
      await until(() => window.TYO.test.cocina.state()?.seated);
      await page.waitForTimeout(2200);
      await shot(page, h, 'cocina-sentados');
      await until(() => window.TYO.test.cocina.state()?.reward);
      await page.waitForSelector('#kitchen .win .stk-card', { timeout: 6000 });
      h.ok(await page.evaluate(() => !!window.TYO.test.cocina.data().done.mesa), 'cocina: mesa puesta con premio');
      // 3. fregar: frotar con el dedo, el grifo con un toque y el plato a su escurridor
      await page.click('#kitchen .win [data-home]');
      await page.click('#kitchen [data-a="2"]');
      await ready('frotar');
      g = (await st()).geo;
      const [px, py, pr] = g.plate;
      await page.mouse.move(box.x + px - pr * .5, box.y + py); await page.mouse.down();
      for (let k = 0; k < 10; k++) await page.mouse.move(box.x + px + Math.sin(k) * pr * .6, box.y + py + Math.cos(k * 1.3) * pr * .5, { steps: 2 });
      await shot(page, h, 'cocina-fregar');
      await page.mouse.up();
      h.ok((await st()).scrub > 0, 'cocina: frotar con el dedo quita manchas');
      if ((await st()).kind === 'frotar') await solve();
      await ready('aclarar');
      g = (await st()).geo;
      await page.mouse.click(box.x + g.tap[0], box.y + g.tap[1]);
      await page.waitForTimeout(700);
      await shot(page, h, 'cocina-aclarar');
      await ready('escurrir');
      g = (await st()).geo;
      await drag(box, g.plate, g.rack);
      await page.waitForTimeout(800);
      const s3 = await st();
      h.ok(Object.values(s3.racked).reduce((t, n) => t + n, 0) === 1, 'cocina: el plato llevado a su escurridor se queda');
      for (let k = 0; k < 12; k++) { await ready(); await solve(); await page.waitForTimeout(120); }
      await until(() => window.TYO.test.cocina.state()?.reward);
      await page.waitForSelector('#kitchen .win .stk-card', { timeout: 6000 });
      h.ok(await page.evaluate(() => !!window.TYO.test.cocina.data().done.fregar), 'cocina: platos fregados con premio');
      await page.waitForTimeout(600);
      await shot(page, h, 'cocina-premio-fregar');
      await page.waitForTimeout(3400); // la segunda pegatina (la Abu y el horno) entra en el panel
      await exit(page, '#kitchen');
      await page.waitForSelector('#scrLevels:not(.hide)');
    },
  },
  ...['thiago', 'olivia'].map(kid => ({
    kid: null,
    async run(page, h) {
      await h.pickKid(page, kid);
      await page.waitForTimeout(1500); // sorpresa diaria
      const want = kid === 'thiago' ? ['ajedrez:leccion-r', 'piano:estrellita', 'piano:boton', 'rubik:cruz', 'rubik:libre'] : ['escuela:colores', ...['zanahoria', 'cepillo', 'herradura', 'lazo', 'caballito'].map(k => 'cuadra:' + k), ...['batidor', 'magdalena', 'plato', 'delantal', 'horno'].map(k => 'cocina:' + k)];
      const have = await page.evaluate(k => Object.keys(window.TYO.test.album.data().kids[k].have), kid);
      for (const id of want) h.ok(have.includes(id), `álbum de ${kid}: pegatina ${id}`);
      h.ok(have.some(id => id.startsWith('sorpresa:')), `álbum de ${kid}: sorpresa del día`);
      const btn = await page.textContent('#albumBtn');
      const c = await page.evaluate(k => window.TYO.test.album.counts(k), kid);
      h.ok(btn.includes(`${c.have} de ${c.total}`), `álbum de ${kid}: botón con contador (${btn.trim()})`);
      await page.waitForTimeout(2500);
      await page.click('#albumBtn');
      await page.waitForSelector('#album:not(.hide)');
      const pageIdx = kid === 'thiago' ? 3 : 3;
      await page.evaluate(n => window.TYO.test.album.page(n), pageIdx);
      await page.waitForTimeout(300);
      await shot(page, h, 'album-' + kid);
      h.ok((await page.locator('#album .slot:not(.no)').count()) >= 1, `álbum de ${kid}: pegatina visible en su página`);
      await page.evaluate(n => window.TYO.test.album.page(n), 99);
      await page.waitForTimeout(300);
      await shot(page, h, 'album-' + kid + '-todas');
      h.ok((await page.locator('#album .all canvas').count()) === c.have, `álbum de ${kid}: página final con todas`);
      await exit(page, '#album');
      await page.waitForSelector('#scrLevels:not(.hide)');
    },
  })),
];
