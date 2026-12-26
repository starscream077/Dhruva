// Full screen, sideways, and awake. Must be called straight from a tap: browsers refuse it otherwise.
export const isPhone = matchMedia('(pointer: coarse)').matches;
export const isApple = /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
export const isInstalled = matchMedia('(display-mode: standalone), (display-mode: fullscreen)').matches || navigator.standalone === true;

// ---------- awake ----------
// The browser is asked to leave the screen on: the wake lock. It exists only on https addresses, so on the home network
// (http://192.168...) the phone turns its screen off after its usual time.
let wanted = false, lock = null;

export async function keepAwake() {
  wanted = true;
  if (!navigator.wakeLock) return;
  try {
    if (!lock || lock.released) lock = await navigator.wakeLock.request('screen');
  } catch { lock = null; } // for example when the battery is almost empty
  if (!wanted) letSleep();
}
export function letSleep() { // while the game is paused, the phone may rest
  wanted = false;
  lock?.release().catch(() => {});
  lock = null;
}
document.addEventListener('visibilitychange', () => { if (!document.hidden && wanted) keepAwake(); }); // it is lost when the page is hidden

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
