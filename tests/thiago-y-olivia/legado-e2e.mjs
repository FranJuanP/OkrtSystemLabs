// Pegatinas en los mundos de siempre, superando niveles reales (?test=1).
// Los ganchos de prueba de index.html solo existen con ?test=1 y no ganan nada
// por sí mismos: colocan al jugador o leen el estado, y el nivel se supera con
// las entradas normales del juego (teclado, botones, toques), así que el álbum
// recibe la pegatina por el mismo camino que cuando juegan los niños.
import path from 'node:path';

const L = 'window.TYO.test.legacy';
const jsClick = (page, sel) => page.evaluate(s => document.querySelector(s).click(), sel);
const has = (page, kid, id) => page.evaluate(([k, i]) => !!window.TYO.test.album.data().kids[k].have[i], [kid, id]);
const visible = (page, sel) => page.evaluate(s => { const e = document.querySelector(s); return !!e && !e.classList.contains('hide'); }, sel);

export async function legado(browser, { base, ok, shots, size: [name, w, h] }) {
  const ctx = await browser.newContext({ viewport: { width: w, height: h }, hasTouch: true, deviceScaleFactor: 1 });
  const page = await ctx.newPage();
  const errors = [];
  page.on('console', m => { if (m.type() === 'error') errors.push(m.text()); });
  page.on('pageerror', e => errors.push(String(e)));
  const shot = n => shots && page.screenshot({ path: path.join(shots, `${name}-legado-${n}.png`) });
  await page.addInitScript(() => { try { if (!sessionStorage.tyoBorrado) { localStorage.clear(); sessionStorage.tyoBorrado = 1; } } catch { /* nada */ } });
  await page.goto(base + '?test=1', { waitUntil: 'load' });
  await page.waitForFunction(() => document.getElementById('okrtTap')?.style.opacity === '1', null, { timeout: 15000 });
  ok(await page.evaluate(() => document.getElementById('okrtBar')?.getAttribute('aria-valuenow') === '100'), 'splash: la barra de carga llega al 100 % antes de pedir el toque');
  await page.click('#okrtSplash');
  await page.waitForFunction(() => !document.getElementById('okrtSplash'));
  ok(await page.evaluate(() => !!window.TYO.test?.legacy?.plat), 'con ?test=1 están los ganchos de prueba');
  let surprise = false;
  const pick = async kid => {
    if (!(await visible(page, '#scrTitle'))) await jsClick(page, '#lvBack');
    await page.click(`.kid[data-kid="${kid}"]`);
    await page.waitForSelector('#scrLevels:not(.hide)');
    if (!surprise) { // la sorpresa del día sale en una esquina y no tapa el título
      surprise = await page.waitForSelector('.stk-toast', { timeout: 4000 }).then(() => true, () => false);
      ok(surprise, `${kid}: sale la sorpresa del día`);
      if (surprise) {
        const over = await page.evaluate(() => { const a = document.querySelector('.stk-toast').getBoundingClientRect(), b = document.getElementById('lvTitle').getBoundingClientRect();
          return !(a.right <= b.left || a.left >= b.right || a.bottom <= b.top || a.top >= b.bottom); });
        ok(!over, `${kid}: la sorpresa del día no tapa el título`);
        await shot('sorpresa-del-dia');
      }
    }
    await page.waitForFunction(() => !document.querySelector('.stk-toast'), null, { timeout: 8000 }).catch(() => {});
  };
  const card = async n => { const c = page.locator('#lvList .lv').nth(n); await c.scrollIntoViewIfNeeded(); await c.click(); await page.waitForTimeout(500); };
  // La pegatina entra en el propio panel de victoria; nunca flota encima de él ni de otro juego.
  const toast = async (label, panel) => {
    const inside = await page.waitForSelector(panel + ' .stk-card', { timeout: 7000 }).then(() => true, () => false);
    ok(inside, `${label}: la pegatina nueva aparece dentro del panel de victoria`);
    ok(await page.locator('.stk-toast').count() === 0, `${label}: ninguna pegatina flota encima del panel`);
    await shot(label.split(':')[0].replace(/\W+/g, '-'));
  };

  /* 1. Plataformas de Olivia (showDone): Palacio arcoíris, nivel 1 */
  await pick('olivia');
  // la vista 3D o 2D de Olivia se recuerda
  const modeBtn = page.locator('button', { hasText: 'Cambiar a' });
  await modeBtn.click();
  ok(await page.evaluate(() => localStorage.getItem('oliviaDepth')) === '2d', 'Olivia: la vista 2D se guarda');
  await modeBtn.click();
  ok(await page.evaluate(() => localStorage.getItem('oliviaDepth')) === '3d', 'Olivia: la vista 3D se guarda');
  await card(0);
  await page.waitForSelector('#hud:not(.hide)');
  await page.waitForTimeout(1200);
  // pausa automática al perder el foco, como el estadio y el dragón
  await page.evaluate(() => window.dispatchEvent(new Event('blur')));
  ok(await visible(page, '#scrPause'), 'plataformas: se pausa solo al perder el foco');
  await jsClick(page, '#pResume');
  ok(!(await visible(page, '#scrPause')), 'plataformas: "Seguir jugando" vuelve al nivel');
  ok(await page.evaluate(() => window.TYO.test.legacy.plat.warp()), 'plataformas: Olivia aparece cerca de la meta');
  await page.keyboard.down('ArrowRight');
  const done1 = await page.waitForSelector('#scrDone:not(.hide)', { timeout: 25000 }).then(() => true, () => false);
  await page.keyboard.up('ArrowRight');
  ok(done1, 'plataformas: Olivia cruza la meta andando y sale la pantalla de nivel superado');
  await toast('plataformas de Olivia: Palacio 1', '#scrDone .box');
  ok(await has(page, 'olivia', '3:nivel0'), 'álbum de Olivia: pegatina del Palacio arcoíris nivel 1');
  await jsClick(page, '#doneMenu'); await page.waitForSelector('#scrLevels:not(.hide)');
  // Villa Miau también se pausa sola
  await card(2);
  await page.waitForSelector('#hud:not(.hide)');
  await page.waitForTimeout(800);
  await page.evaluate(() => window.dispatchEvent(new Event('blur')));
  ok(await visible(page, '#scrPause'), 'Villa Miau: se pausa sola al perder el foco');
  await jsClick(page, '#pMenu'); await page.waitForSelector('#scrLevels:not(.hide)');

  /* 2. Copa clásica de Thiago (showDone; es la que sale sin WebGL): 5 goles */
  await pick('thiago');
  await page.evaluate(() => window.TYO.test.legacy.cup.start(1));
  await page.waitForTimeout(800);
  const t0 = Date.now();
  while (!(await visible(page, '#scrDone')) && Date.now() - t0 < 60000) {
    const s = await page.evaluate(() => window.TYO.test.legacy.cup.state());
    if (s && s.state === 'play' && s.mode === 'shot' && !s.flight && !s.delay) {
      // dispara arriba, al lado más lejos del portero, con las teclas 1-3 del juego
      const col = [0, 1, 2].sort((a, b) => Math.abs(b - 1 - s.keeper) - Math.abs(a - 1 - s.keeper))[0];
      await page.keyboard.press(String(col + 1));
    }
    await page.waitForTimeout(120);
  }
  ok(await visible(page, '#scrDone'), 'Copa clásica: cinco goles y pantalla de nivel superado');
  await toast('Copa clásica: tiros a puerta', '#scrDone .box');
  ok(await has(page, 'thiago', '0:copa1'), 'álbum de Thiago: pegatina de la Copa (tiros a puerta)');
  await jsClick(page, '#doneMenu'); await page.waitForSelector('#scrLevels:not(.hide)');
  await page.waitForTimeout(800);

  /* 3. Copa Thiago 3D (summary): prueba 1, las 12 puertas */
  await card(0);
  await page.waitForSelector('#arena:not(.hide)');
  const gl = await page.evaluate(() => !!window.TYO.test.legacy.stadium.state().active);
  ok(gl, 'Copa 3D: arranca con WebGL');
  await page.locator('#trials button').first().click();
  await page.click('#mStart');
  await page.waitForTimeout(800);
  ok(await page.evaluate(() => window.TYO.test.legacy.stadium.warp()), 'Copa 3D: Thiago llega a la última puerta (como al reintentar)');
  const sum = await page.waitForFunction(() => document.getElementById('mTitle')?.textContent === 'Prueba superada' && !document.getElementById('brief').classList.contains('hide'), null, { timeout: 15000 }).then(() => true, () => false);
  ok(sum, 'Copa 3D: cruza la puerta 12 y sale "Prueba superada"');
  await toast('Copa 3D: prueba 1', '#brief article');
  ok(await has(page, 'thiago', '0:3d0'), 'álbum de Thiago: pegatina de la Copa 3D prueba 1');
  await jsClick(page, '#mBack'); await page.waitForSelector('#scrLevels:not(.hide)');
  await page.waitForTimeout(800);

  /* 4. Universo del cubo (complete): Cálculo extremo, 8 operaciones con el teclado numérico */
  await card(1);
  await page.waitForSelector('#isles:not(.hide)');
  await page.click('#lab [data-try="0"]');
  for (let q = 0; q < 8; q++) {
    await page.waitForFunction(i => { const s = window.TYO.test.legacy.cube.state(); return s.mode === 0 && s.idx === i && !s.locked; }, q, { timeout: 10000 });
    const ans = await page.evaluate(() => window.TYO.test.legacy.cube.state().answer);
    for (const d of String(ans)) await page.click(`#lab [data-v="${d}"]`);
    if (q === 0) await shot('cubo-calculo');
    await page.click('#lab [data-v="✓"]');
  }
  const comp = await page.waitForSelector('#lab #redo', { timeout: 10000 }).then(() => true, () => false);
  ok(comp, 'Universo del cubo: ocho operaciones tecleadas y reto completado');
  await toast('Universo del cubo: cálculo', '#lab');
  ok(await has(page, 'thiago', '1:reto0'), 'álbum de Thiago: pegatina del reto de cálculo');
  ok(await page.evaluate(() => window.TYO.test.legacy.cube.state().answer !== null), 'Cálculo extremo: preguntas del módulo de cálculo');

  /* 4b. Cubo 3D: examen final, mezcla real y pistas del método por capas */
  await page.emulateMedia({ reducedMotion: 'reduce' }); // giros sin animación para que la prueba sea rápida
  await jsClick(page, '#isleHome');
  await page.click('#lab [data-try="2"]');
  await page.waitForFunction(() => !!window.TYO.test.examen, null, { timeout: 10000 });
  const ex = await page.evaluate(() => window.TYO.test.examen.state());
  ok(ex.depth >= 20 && ex.depth <= 25 && !ex.solved, `Cubo 3D: mezcla real de ${ex.depth} giros`);
  ok(await page.locator('#lab [data-m]').count() === 12 && await page.locator('#lab .cube canvas').count() === 1, 'Cubo 3D: cubo y botones con nombre del Entrenador');
  await page.click('#lab [data-hint]');
  const hintTxt = await page.locator('#lab [data-msg]').textContent();
  ok(/Ahora toca la cruz blanca/.test(hintTxt) && await page.locator('#lab [data-m].want').count() === 1, 'Cubo 3D: la pista sigue el método por capas (' + hintTxt.slice(0, 40) + '...)');
  ok(/sin oro/.test(await page.locator('#lab [data-info]').textContent()), 'Cubo 3D: la pista quita el oro');
  await shot('cubo3d-pista');
  const solvedByHints = await page.evaluate(() => window.TYO.test.examen.solveByHints(500));
  ok(solvedByHints, 'Cubo 3D: resuelto siguiendo solo las pistas por capas, con los botones');
  const fin = await page.waitForSelector('#lab #redo', { timeout: 10000 }).then(() => true, () => false);
  ok(fin && /PLATA/.test(await page.locator('#lab .sheet small').first().textContent()), 'Cubo 3D: pantalla final con medalla de plata (hubo pistas)');
  ok(/Récord nuevo/.test(await page.locator('#lab .sheet p').first().textContent()), 'Cubo 3D: primer récord guardado');
  ok(await page.evaluate(() => JSON.parse(localStorage.getItem('tyoCubo3D')).best > 0), 'Cubo 3D: el récord queda en localStorage');
  ok(await has(page, 'thiago', '1:reto2'), 'álbum de Thiago: pegatina del Cubo 3D');
  await shot('cubo3d-final');
  await page.emulateMedia({ reducedMotion: null });
  await jsClick(page, '#isleExit'); await page.waitForSelector('#scrLevels:not(.hide)');
  await page.waitForTimeout(800);

  /* 5. Templo del dragón: el paso de las nubes, 15 soles con los botones */
  await card(2);
  await page.waitForSelector('#tem:not(.hide)');
  await page.locator('#txtT button').first().click();
  await page.locator('#txtT button', { hasText: '¡Vamos!' }).click();
  const pads = page.locator('#padsT button');
  const t1 = Date.now();
  let won = false;
  while (Date.now() - t1 < 90000) {
    const s = await page.evaluate(() => window.TYO.test.legacy.dragon.state());
    if (!s.run) {
      won = await page.locator('#txtT h2', { hasText: 'superada' }).count() > 0 || await page.locator('#txtT h2', { hasText: 'Maestro' }).count() > 0;
      if (won) break;
      await page.locator('#txtT button', { hasText: 'Repetir' }).click(); // perdió los corazones: otra vez
      continue;
    }
    if (s.a !== null && s.lane !== s.a) await pads.nth(s.a === 0 ? 1 : s.a > s.lane ? 2 : 0).click();
    await page.waitForTimeout(60);
  }
  ok(won, 'Templo del dragón: 15 soles atrapados con los botones');
  await toast('Templo del dragón: nubes', '#txtT');
  ok(await has(page, 'thiago', '2:prueba0'), 'álbum de Thiago: pegatina del Templo del dragón');
  // prueba 2: a × b + c con tres respuestas verosímiles
  await page.locator('#txtT button', { hasText: 'Siguiente' }).click();
  await page.locator('#txtT button', { hasText: '¡Vamos!' }).click();
  await page.waitForFunction(() => { const s = window.TYO.test.legacy.dragon.state(); return s.run && s.k === 1 && s.q; }, null, { timeout: 10000 });
  const d2 = await page.evaluate(() => window.TYO.test.legacy.dragon.state());
  const mm = d2.q.match(/^(\d+) × (\d+) \+ (\d+)$/);
  ok(mm && +mm[1] <= 10 && +mm[2] <= 10 && +mm[3] <= 50, `Templo del dragón, prueba 2: ${d2.q}`);
  const good = mm ? +mm[1] * +mm[2] + +mm[3] : -1;
  ok(d2.ans[d2.a + 1] === good && new Set(d2.ans).size === 3 && d2.ans.every(v => Math.abs(v - good) <= 22) && d2.ans[1] - d2.ans[0] >= 2 && d2.ans[2] - d2.ans[1] >= 2, `Templo del dragón, prueba 2: respuestas ${d2.ans.join(', ')}`);
  ok(await page.locator('#padsT button').nth(d2.a + 1).textContent() === String(good), 'Templo del dragón, prueba 2: los botones muestran las respuestas');
  await page.locator('#padsT button').nth(d2.a + 1).click();
  const w1 = await page.waitForFunction(() => window.TYO.test.legacy.dragon.state().win === 1, null, { timeout: 25000 }).then(() => true, () => false);
  ok(w1, 'Templo del dragón, prueba 2: respuesta correcta elegida con los botones');
  await jsClick(page, '#leaveT'); await page.waitForSelector('#scrLevels:not(.hide)');

  /* 6. Se ven en el álbum, en la página de cada mundo */
  for (const [kid, pg, ids] of [['thiago', 0, ['copa1', '3d0']], ['thiago', 1, ['reto0', 'reto2']], ['thiago', 2, ['prueba0']], ['olivia', 0, ['nivel0']]]) {
    if ((await page.evaluate(() => window.TYO.kid)) !== kid) { await pick(kid); }
    await page.waitForTimeout(600);
    await page.click('#albumBtn');
    await page.waitForSelector('#album:not(.hide)');
    await page.evaluate(n => window.TYO.test.album.page(n), pg);
    await page.waitForTimeout(300);
    const owned = await page.locator('#album .slot:not(.no) span').allTextContents();
    ok(owned.length === ids.length, `álbum de ${kid}, página ${pg + 1}: ${owned.length} pegatina(s) visibles (${owned.join(', ')})`);
    await shot(`album-${kid}-${pg}`);
    await page.evaluate(() => document.querySelector('#album [data-exit]').click());
    await page.waitForSelector('#scrLevels:not(.hide)');
  }
  ok(errors.length === 0, 'mundos de siempre con ?test=1: sin errores de consola' + (errors.length ? ': ' + errors.slice(0, 3).join(' | ') : ''));
  await ctx.close();

  /* 7. iPad/iPhone fuera de la pantalla de inicio: aviso para adultos, una sola vez */
  const ios = await browser.newContext({ viewport: { width: w, height: h }, hasTouch: true, deviceScaleFactor: 1,
    userAgent: 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Mobile/15E148 Safari/604.1' });
  const ip = await ios.newPage();
  await ip.goto(base, { waitUntil: 'load' });
  await ip.waitForFunction(() => document.getElementById('okrtTap')?.style.opacity === '1', null, { timeout: 15000 });
  ok(await ip.locator('#avisoIOS').count() === 0, 'iOS: el aviso no tapa la pantalla del logo');
  await ip.click('#okrtSplash');
  const aviso = await ip.waitForSelector('#avisoIOS', { timeout: 5000 }).then(() => true, () => false);
  ok(aviso && /Añade el juego a la pantalla de inicio para que no se borre el álbum \(Compartir → Añadir a pantalla de inicio\)/.test(await ip.locator('#avisoIOS').textContent()), 'iOS: sale el aviso para adultos con el texto pedido');
  if (shots) await ip.screenshot({ path: path.join(shots, `${name}-aviso-ios.png`) });
  await ip.click('#avisoIOS button');
  ok(await ip.locator('#avisoIOS').count() === 0, 'iOS: el botón cerrar quita el aviso');
  await ip.reload({ waitUntil: 'load' });
  await ip.waitForFunction(() => document.getElementById('okrtTap')?.style.opacity === '1', null, { timeout: 15000 });
  await ip.click('#okrtSplash');
  await ip.waitForTimeout(1800);
  ok(await ip.locator('#avisoIOS').count() === 0, 'iOS: el aviso sale una sola vez');
  await ios.close();
}
