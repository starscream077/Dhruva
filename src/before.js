// The one calm screen before a new journey: headphones, how he wants to play, and which way the view turns. Nobody is hurried: it stays until Begin.
//
//   const before = createBefore({ phone, calm, onBegin, onBack });
//   before.open();                    before.shown: is it on the screen?
//   before.turns(camera, time);       in every picture of the title: the small window shows the real forest, and turns the way a swipe does
import { save, setSetting, onSetting } from './save.js';
import { settingRow } from './menu.js';
import { clamp } from './world.js';

const DRAG = .0052;                // radians for each px, as in input.js
const FAR = .85, UP = .40, DOWN = .22; // radians: so far he can look in the small window
const SWAYS = .16;                 // radians: until somebody swipes, the view goes slowly to and fro by itself

export function createBefore({ phone, calm, onBegin, onBack }) {
  const screen = document.getElementById('before'), view = document.getElementById('before-view'), word = view.querySelector('span'), cards = [...screen.querySelectorAll('.card')];
  let yaw = 0, pitch = 0, toYaw = 0, toPitch = 0, last = null, tried = false;

  word.textContent = phone ? 'Swipe here to look around' : 'Drag here to look around';
  screen.querySelector('#before-turn').append(settingRow('view', phone));
  const show = () => cards.forEach(card => card.setAttribute('aria-pressed', card.dataset.mode === save.settings.mode));
  cards.forEach(card => { card.onclick = () => setSetting('mode', card.dataset.mode); });
  onSetting(name => { if (name === 'mode') show(); });
  show();

  view.addEventListener('pointerdown', e => { if (e.pointerType === 'mouse' && e.button !== 0) return; view.setPointerCapture(e.pointerId); last = { id: e.pointerId, x: e.clientX, y: e.clientY }; });
  view.addEventListener('pointermove', e => {
    if (last?.id !== e.pointerId) return;
    const k = DRAG * save.settings.lookSpeed * (save.settings.view === 'other' ? -1 : 1);
    toYaw = clamp(toYaw + (last.x - e.clientX) * k, -FAR, FAR);
    toPitch = clamp(toPitch + (last.y - e.clientY) * k, -DOWN, UP);
    if (!tried && Math.hypot(e.clientX - last.x, e.clientY - last.y) > 1) { tried = true; view.classList.add('tried'); }
    last.x = e.clientX; last.y = e.clientY;
  });
  for (const over of ['pointerup', 'pointercancel']) view.addEventListener(over, () => { last = null; });

  document.getElementById('before-begin').onclick = () => { before.close(); onBegin(); }; // straight from the tap: full screen and sound are refused otherwise
  document.getElementById('before-back').onclick = () => { before.close(); onBack?.(); };

  const before = {
    get shown() { return !screen.hidden; },
    open() {
      yaw = pitch = toYaw = toPitch = 0;
      tried = false;
      view.classList.remove('tried');
      screen.hidden = false;
      screen.scrollTop = 0;
      document.body.classList.add('asked');
    },
    close() { screen.hidden = true; last = null; document.body.classList.remove('asked'); document.activeElement?.blur(); },
    begin() { document.getElementById('before-begin').click(); },
    turns(camera, time, dt) {
      if (!before.shown) return;
      if (!tried && !calm) { toYaw = SWAYS * Math.sin(time * .5); toPitch = .03 * Math.sin(time * .37); }
      const k = 1 - Math.exp(-dt * 12);
      yaw += (toYaw - yaw) * k;
      pitch += (toPitch - pitch) * k;
      camera.rotation.order = 'YXZ';
      camera.rotation.y += yaw;
      camera.rotation.x += pitch;
      camera.updateMatrixWorld();
    },
  };
  return before;
}
