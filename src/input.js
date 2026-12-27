// Turns thumbs, mouse and keys into the same few wishes: walk this way, turn this much, Action, Voice, Jump.
// Nothing else in the game needs to know which device the player is using.
import { clamp } from './world.js';

const STICK = 60;               // px from the middle of the stick to its rim
const DEAD = .12, RUN = .9;     // shares of that distance: below the first nothing happens, past the second he runs
const DRAG = .0052;             // radians the view turns for each px a thumb drags
const MOUSE_DRAG = .0036;       // the same for a mouse button drag, used when the browser will not hide the mouse
const MOUSE = .0022;            // the same for a hidden mouse
const ARROW_TURN = 1.4;         // radians a second
const SLIP = 6;                 // px a thumb may slip on a button before it counts as aiming
const EDGE = 18;                // px from the edge of the screen: a thumb that holds a button and has no room left keeps turning the view
const MOVES = ['KeyW', 'KeyA', 'KeyS', 'KeyD', 'ArrowUp', 'ArrowDown'];
const EDGE_TURN = 1.25, EDGE_TILT = .55; // radians a second

export function createInput({ canvas, stick, buttons, phone, settings }) {
  const keys = new Set();       // keys that are down
  const voicers = new Set();    // the same for Voice
  const holders = new Set();    // everything that is holding Action: a thumb, the mouse, the E key
  const looks = new Map();      // pointers that are turning the view
  const knob = stick.firstElementChild;
  let thumb = null;             // the pointer on the stick: { id, x, y, dx, dy }
  let addYaw = 0, addPitch = 0; // turning collected since the last frame
  let spinYaw = 0, spinPitch = 0; // the view glides on a little after a thumb flick
  let pressed = false, lost = false;

  const input = {
    on: false,                  // false on the title and while paused
    forward: 0, side: 0, run: false,
    turnYaw: 0, turnPitch: 0, looking: false, locked: false,
    showMouse: false,           // true while there is something to click on the screen
    turnsOnly: false,           // true while he stands with his hands full: then the walking thumb turns him, because the other one is holding Action
    voice: { down: false },
    action: { down: false, pressed: false, lost: false }, // lost: not let go, but taken away, for example because the game paused
    // he walks himself: a thumb is on the stick, or a key is down that moves him or uses something. A mouse button alone does not count
    get walks() { return !!thumb || MOVES.some(k => keys.has(k)) || [...holders].some(h => h !== 'mouse'); },
    onVoice() {}, onJump() {}, onPause() {}, onMouseFree() {},
    update, release, hideMouse, freeMouse,
  };

  function update(dt) {
    const k = code => keys.has(code) ? 1 : 0;
    let forward = 0, side = 0, run = false;
    if (thumb) {
      const push = Math.hypot(thumb.dx, thumb.dy);
      if (push > DEAD) {
        const strength = clamp((push - DEAD) / (RUN - DEAD)) / push;
        forward = -thumb.dy * strength;
        side = thumb.dx * strength;
        run = push > RUN;
      }
    }
    input.forward = clamp(forward + k('KeyW') + k('ArrowUp') - k('KeyS') - k('ArrowDown'), -1, 1);
    input.side = clamp(side + k('KeyD') - k('KeyA'), -1, 1);
    input.run = run || keys.has('ShiftLeft') || keys.has('ShiftRight');
    input.looking = looks.size > 0;

    for (const l of looks.values()) if (l.edge && !l.slip) {
      if (l.x > innerWidth - EDGE) addYaw -= EDGE_TURN * dt * way(); else if (l.x < EDGE) addYaw += EDGE_TURN * dt * way();
      if (l.y > innerHeight - EDGE) addPitch -= EDGE_TILT * dt * way(); else if (l.y < EDGE) addPitch += EDGE_TILT * dt * way();
    }
    if (!input.looking) { addYaw += spinYaw * dt; addPitch += spinPitch * dt; }
    const slow = Math.exp(-dt * (input.looking ? 14 : 5.5));
    spinYaw *= slow;
    spinPitch *= slow;
    input.turnYaw = addYaw + (k('ArrowLeft') - k('ArrowRight')) * dt * ARROW_TURN;
    input.turnPitch = addPitch;
    addYaw = addPitch = 0;

    input.voice.down = voicers.size > 0;
    input.action.down = holders.size > 0;
    input.action.pressed = pressed; // true for one frame, even if the tap was over before the frame came
    pressed = false;
    input.action.lost = lost;
    lost = false;
  }

  const way = () => settings.view === 'other' ? -1 : 1;
  function hold(who) { holders.add(who); pressed = true; }
  function release() { // let go of everything, for example when the game pauses
    keys.clear();
    holders.clear();
    voicers.clear();
    looks.clear();
    dropStick();
    addYaw = addPitch = spinYaw = spinPitch = 0;
    pressed = false;
    lost = true;
  }

  // ---------- the stick appears where the thumb lands ----------
  function inWalkingArea(e) {
    const across = settings.leftHanded ? innerWidth - e.clientX : e.clientX;
    return across < innerWidth * .4 && e.clientY > innerHeight * .2;
  }
  function moveStick(e) {
    let dx = (e.clientX - thumb.x) / STICK, dy = (e.clientY - thumb.y) / STICK;
    const push = Math.hypot(dx, dy);
    if (push > 1) { dx /= push; dy /= push; }
    thumb.dx = dx;
    thumb.dy = dy;
    knob.style.transform = `translate(${dx * STICK}px, ${dy * STICK}px)`;
    stick.classList.toggle('run', push > RUN);
  }
  function dropStick() {
    thumb = null;
    stick.classList.remove('show', 'run');
  }

  // ---------- turning the view with a thumb, or by dragging the mouse ----------
  // The view follows the thumb: swipe right, look right; swipe up, look up. The setting "View" turns that around: then the world moves with
  // the thumb, like a map. (turnYaw is positive to the left, turnPitch upwards)
  function drag(e) {
    const l = looks.get(e.pointerId);
    if (l.slip) {
      if (Math.hypot(e.clientX - l.x, e.clientY - l.y) < SLIP) return;
      l.slip = false;
      l.x = e.clientX; l.y = e.clientY; l.t = e.timeStamp;
      return;
    }
    const k = (e.pointerType === 'mouse' ? MOUSE_DRAG : DRAG) * settings.lookSpeed * way();
    const yaw = (l.x - e.clientX) * k, pitch = (l.y - e.clientY) * k, seconds = Math.max(4, e.timeStamp - l.t) / 1000;
    addYaw += yaw;
    addPitch += pitch;
    if (l.glide) {
      spinYaw += (clamp(yaw / seconds, -5, 5) - spinYaw) * .35;
      spinPitch += (clamp(pitch / seconds, -4, 4) - spinPitch) * .35;
    }
    l.x = e.clientX; l.y = e.clientY; l.t = e.timeStamp;
  }
  // A drag from a button turns the view too, so one thumb can hold and aim. It stops dead when let go, or the aim would drift.
  function startLook(e, fromButton) {
    looks.set(e.pointerId, { x: e.clientX, y: e.clientY, t: e.timeStamp, slip: fromButton, glide: !fromButton, edge: fromButton && e.pointerType !== 'mouse' });
    spinYaw = spinPitch = 0;
  }

  canvas.addEventListener('pointerdown', e => {
    if (!input.on || input.locked || (e.pointerType === 'mouse' && e.button !== 0)) return;
    canvas.setPointerCapture(e.pointerId);
    if (e.pointerType !== 'mouse' && !thumb && inWalkingArea(e) && !input.turnsOnly) {
      thumb = { id: e.pointerId, x: e.clientX, y: e.clientY, dx: 0, dy: 0 };
      stick.style.left = e.clientX + 'px';
      stick.style.top = e.clientY + 'px';
      knob.style.transform = '';
      stick.classList.add('show');
      return;
    }
    startLook(e, false);
    if (e.pointerType === 'mouse') hideMouse(); // the browser may have refused earlier; a click is a new chance
  });
  canvas.addEventListener('pointermove', e => {
    if (thumb?.id === e.pointerId && input.turnsOnly) { dropStick(); startLook(e, false); }
    if (thumb?.id === e.pointerId) moveStick(e);
    else if (looks.has(e.pointerId)) drag(e);
  });
  const lift = e => {
    if (thumb?.id === e.pointerId) dropStick();
    looks.delete(e.pointerId);
    holders.delete(e.pointerId);
    voicers.delete(e.pointerId);
  };
  canvas.addEventListener('pointerup', lift);
  canvas.addEventListener('pointercancel', lift);

  // ---------- the round buttons ----------
  function wire(button, press) {
    button.addEventListener('pointerdown', e => {
      if (!input.on || e.button !== 0) return;
      e.preventDefault();
      button.setPointerCapture(e.pointerId);
      startLook(e, true);
      press(e);
    });
    button.addEventListener('pointermove', e => { if (looks.has(e.pointerId)) drag(e); });
    button.addEventListener('pointerup', lift);
    button.addEventListener('pointercancel', e => { lost = true; lift(e); });
    button.addEventListener('contextmenu', e => e.preventDefault()); // a long press must not open the browser's menu
  }
  wire(buttons.action, e => hold(e.pointerId));
  wire(buttons.voice, e => { voicers.add(e.pointerId); input.onVoice(); });
  wire(buttons.jump, () => input.onJump());

  // ---------- keys ----------
  addEventListener('keydown', e => {
    if (!input.on || e.ctrlKey || e.metaKey || e.altKey) return;
    if (e.code.startsWith('Arrow') || e.code === 'Space') e.preventDefault(); // or the page scrolls, or a button is pressed
    if (e.repeat) return;
    keys.add(e.code);
    if (e.code === 'KeyE') hold('key');
    if (e.code === 'KeyQ') { voicers.add('key'); input.onVoice(); }
    if (e.code === 'Space') input.onJump();
    if (e.code === 'Escape') input.onPause(); // a hidden mouse swallows Esc; then onMouseFree is called instead
  });
  addEventListener('keyup', e => {
    keys.delete(e.code);
    if (e.code === 'KeyE') holders.delete('key');
    if (e.code === 'KeyQ') voicers.delete('key');
  });
  addEventListener('blur', release);

  // ---------- the hidden mouse ----------
  // Must be called straight from a click. If the browser refuses, dragging still turns the view.
  async function hideMouse() {
    if (phone || input.locked || input.showMouse || !canvas.requestPointerLock) return;
    try { await canvas.requestPointerLock(); } catch { /* refused */ }
  }
  function freeMouse() { if (document.pointerLockElement) document.exitPointerLock(); }
  document.addEventListener('pointerlockchange', () => {
    const was = input.locked;
    input.locked = document.pointerLockElement === canvas;
    document.body.classList.toggle('locked', input.locked);
    if (input.locked) looks.clear();
    else { holders.delete('mouse'); if (was) input.onMouseFree(); }
  });
  document.addEventListener('mousemove', e => {
    if (!input.locked || !input.on) return;
    const k = MOUSE * settings.lookSpeed; // clamped, because some browsers now and then report one huge jump
    addYaw -= clamp(e.movementX, -250, 250) * k;
    addPitch -= clamp(e.movementY, -250, 250) * k * way(); // the setting changes only up and down here: nobody wants a hidden mouse to turn left when it goes right
  });
  document.addEventListener('mousedown', e => { if (input.locked && input.on && e.button === 0) hold('mouse'); });
  document.addEventListener('mouseup', e => { if (e.button === 0) holders.delete('mouse'); });

  return input;
}
