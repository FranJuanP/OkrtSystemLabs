// Aviso para adultos en iPad/iPhone cuando el juego se abre en Safari y no
// desde la pantalla de inicio: Safari puede borrar los datos guardados (el
// álbum) de las webs que no se usan en un tiempo. Sale una sola vez.
export const KEY = 'tyoAvisoIOS';
export const TEXT = 'Añade el juego a la pantalla de inicio para que no se borre el álbum (Compartir → Añadir a pantalla de inicio).';

/** iPhone, iPod o iPad (el iPad moderno se presenta como Mac con pantalla táctil). */
export const isIOS = ({ ua = '', platform = '', maxTouchPoints = 0 }) =>
  /iPhone|iPad|iPod/.test(ua) || /iPhone|iPad|iPod/.test(platform) || (platform === 'MacIntel' && maxTouchPoints > 1);

/** Se muestra en iOS, fuera del modo standalone y si no se ha enseñado antes. */
export const shouldShow = env => isIOS(env) && !env.standalone && !env.seen;

function env() {
  let seen = false;
  try { seen = localStorage.getItem(KEY) === '1'; } catch { /* sin guardado: se enseña igual */ }
  let standalone = navigator.standalone === true;
  try { standalone = standalone || matchMedia('(display-mode: standalone)').matches; } catch { /* nada */ }
  return { ua: navigator.userAgent, platform: navigator.platform, maxTouchPoints: navigator.maxTouchPoints || 0, standalone, seen };
}

function show() {
  try { localStorage.setItem(KEY, '1'); } catch { /* nada */ }
  const box = document.createElement('div');
  box.id = 'avisoIOS'; box.setAttribute('role', 'note');
  box.style.cssText = 'position:fixed;left:50%;bottom:max(12px,env(safe-area-inset-bottom));transform:translateX(-50%);z-index:180;width:min(560px,calc(100vw - 24px));display:flex;align-items:center;gap:12px;background:#fff;color:#1d2340;border-radius:18px;padding:12px 12px 12px 16px;box-shadow:0 8px 30px #0006;font:600 15px/1.35 system-ui,sans-serif';
  box.innerHTML = '<span style="flex:1"><b style="display:block;color:#e11d74;font-size:13px;letter-spacing:.04em">PARA LOS ADULTOS</b></span><button aria-label="Cerrar aviso" style="flex:none;width:44px;height:44px;border-radius:50%;border:0;background:#eef1f8;color:#1d2340;font:800 20px system-ui">✕</button>';
  box.querySelector('span').append(TEXT);
  box.querySelector('button').onclick = () => box.remove();
  document.body.appendChild(box);
}

if (typeof document !== 'undefined') {
  const test = (() => { try { return /[?&]avisoios=1(&|$)/.test(location.search); } catch { return false; } })();
  const e = env();
  if (shouldShow(e) || (test && !e.seen)) {
    // después de la pantalla del logo, para que se lea con calma
    const wait = () => (document.getElementById('okrtSplash') ? setTimeout(wait, 500) : setTimeout(show, 600));
    wait();
  }
}
