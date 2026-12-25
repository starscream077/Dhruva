// Full screen, sideways, and awake. Must be called straight from a tap: browsers refuse it otherwise.
export const isPhone = matchMedia('(pointer: coarse)').matches;
export const isApple = /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
export const isInstalled = matchMedia('(display-mode: standalone), (display-mode: fullscreen)').matches || navigator.standalone === true;

// ---------- awake ----------
// Browsers have a wish for this, the wake lock, but only on https addresses. On the home network (http://192.168...)
// there is none. There a tiny black, silent film plays in a loop: no phone turns its screen off during a film.
// It is 4 seconds long, because from 5 seconds on Android shows a "now playing" message.
let wanted = false, lock = null, film = null;

export async function keepAwake() {
  wanted = true;
  if (navigator.wakeLock) {
    try {
      if (!lock || lock.released) lock = await navigator.wakeLock.request('screen');
      if (!wanted) letSleep();
      return;
    } catch { lock = null; } // for example when the battery is almost empty; then try the film
  }
  if (!film) {
    film = document.createElement('video');
    film.setAttribute('playsinline', '');
    film.loop = true;
    film.title = 'Dhruva';
    film.style.cssText = 'position: fixed; left: 0; top: 0; width: 1px; height: 1px; opacity: .01; pointer-events: none';
    for (const [type, name] of [['video/mp4', 'awake.mp4'], ['video/webm', 'awake.webm']]) {
      film.append(Object.assign(document.createElement('source'), { type, src: './' + name }));
    }
    document.body.append(film);
  }
  try { await film.play(); } catch { /* the screen may turn off; nothing else can be done */ }
  if (!wanted) letSleep();
}
export function letSleep() { // while the game is paused, the phone may rest
  wanted = false;
  lock?.release().catch(() => {});
  lock = null;
  film?.pause();
}
document.addEventListener('visibilitychange', () => { if (!document.hidden && wanted) keepAwake(); }); // both are lost when the page is hidden

// ---------- full screen ----------
export async function fillScreen() {
  if (!isPhone) return; // on a PC the player presses F if they want it
  try {
    if (!document.fullscreenElement) await document.documentElement.requestFullscreen({ navigationUI: 'hide' });
    await screen.orientation.lock('landscape');
  } catch { /* iPhone Safari allows neither; the title shows the Home Screen tip instead */ }
}

// the F key on a PC
let onPurpose = false;
export async function toggleFullScreen() {
  try {
    if (document.fullscreenElement) { onPurpose = true; await document.exitFullscreen(); }
    else await document.documentElement.requestFullscreen();
  } catch { /* the browser may refuse; the game plays the same in a window */ }
}

// Calls back when the player leaves full screen by a swipe, the back button or Esc, but not by pressing F.
export function whenScreenShrinks(call) {
  document.addEventListener('fullscreenchange', () => {
    if (document.fullscreenElement) return;
    if (!onPurpose) call();
    onPurpose = false;
  });
}
