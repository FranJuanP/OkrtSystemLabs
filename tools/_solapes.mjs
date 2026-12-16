// Medida de solapes de los marcadores BAJOS según el zoom (SwiftShader, sin GPU).
// Para cada vista y distancia: de los BAJOS de cara a la cámara, qué fracción
// se solapa en pantalla con algún otro marcador, con los tamaños de la
// jerarquía. Uso: node tools/_solapes.mjs
import { chromium } from 'playwright';
const VISTAS = {
  caribe: { rotX: 0.30, rotY: -1.5708 + 72 * Math.PI / 180 },
  europa: { rotX: 0.87, rotY: -1.5708 - 12 * Math.PI / 180 },
  africaOcc: { rotX: 0.2, rotY: -1.5708 + 5 * Math.PI / 180 },
};
const ZS = [2.0, 2.4, 2.8, 3.0, 3.2, 3.4, 3.6, 4.0, 4.6, 5.2, 6.0];
const b = await chromium.launch();
const ctx = await b.newContext({ viewport: { width: 1440, height: 900 } });
await ctx.addInitScript(() => { try { sessionStorage.setItem('aether.globo.intro', '1'); } catch (_e) {} });
const p = await ctx.newPage();
const errores = [];
p.on('pageerror', (e) => errores.push(e.message));
await p.route(/^https?:\/\/(?!localhost)/i, (r) => r.abort('connectionrefused'));
await p.goto('http://localhost:8080/OkrtSystemLabs/aether-globe-v3.html', { waitUntil: 'load' });
await p.waitForFunction(() => window.__AETHER_GLOBE_DIAG__ && __AETHER_GLOBE_DIAG__.dotInstances, null, { timeout: 60000 });
await p.waitForTimeout(3000);
console.log('vista'.padEnd(10), 'z  ', 'BAJOS', 'solapados', '%');
for (const [nombre, v] of Object.entries(VISTAS)) {
  for (const z of ZS) {
    await p.evaluate((c) => __AETHER_GLOBE_DIAG__.fijarCamara(c), { ...v, z });
    await p.waitForTimeout(400);
    const r = await p.evaluate((z) => {
      const d = __AETHER_GLOBE_DIAG__, im = d.dotInstances, cam = d.camera, g = d.globeGroup;
      const THREE_V = cam.position.constructor;
      const NIV = { CRITICAL: [0.7, 0.018], HIGH: [0.5, 0.018], MEDIUM: [0.34, 0.011], LOW: [0.24, 0.011] };
      const dd = z - 1, d0 = 1.9;
      const kz = Math.min(1.3, Math.pow(d0 / dd, 0.45)) * dd / d0;
      const pxU = innerHeight / (2 * dd * Math.tan(cam.fov * Math.PI / 360));
      const col = im.instanceColor.array;
      const riesgo = (i) => { const r = col[i * 3], gg = col[i * 3 + 1]; if (r < 0.1 && gg > 0.9) return 'LOW'; if (gg < 0.12) return 'CRITICAL'; if (gg < 0.3) return 'HIGH'; return 'MEDIUM'; };
      const m = new (im.instanceMatrix.array.constructor)(16);
      const pts = [];
      const centro = new THREE_V().applyMatrix4(g.matrixWorld);
      for (let i = 0; i < im.count; i++) {
        const a = im.instanceMatrix.array;
        const pos = new THREE_V(a[i * 16 + 12], a[i * 16 + 13], a[i * 16 + 14]).applyMatrix4(g.matrixWorld);
        const n = pos.clone().sub(centro).normalize();
        if (n.dot(cam.position.clone().sub(pos).normalize()) < 0.1) continue;
        const s = pos.clone().project(cam);
        if (Math.abs(s.x) > 1 || Math.abs(s.y) > 1) continue;
        const rg = riesgo(i), [e, base] = NIV[rg];
        pts.push({ rg, x: (s.x * .5 + .5) * innerWidth, y: (-s.y * .5 + .5) * innerHeight, r: base * e * kz * pxU });
      }
      const bajos = pts.filter((q) => q.rg === 'LOW');
      const sol = bajos.filter((q) => pts.some((o) => o !== q && Math.hypot(o.x - q.x, o.y - q.y) < o.r + q.r + 1)).length;
      return { bajos: bajos.length, sol };
    }, z);
    console.log(nombre.padEnd(10), z.toFixed(1), String(r.bajos).padStart(5), String(r.sol).padStart(9), r.bajos ? (100 * r.sol / r.bajos).toFixed(0) : '-');
  }
}
console.log('errores', errores);
await b.close();
