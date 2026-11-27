// Keyboard + mouse input. One shared object: the physics and the menus
// read the same keys. Arrow keys steer, W/S work the throttle, Space is
// the mission action, C swaps the camera, P pauses, R restarts, M opens
// the mission menu. Mouse steers while the left button is held, and all
// menu buttons are clickable.

export function createInput() {
  return {
    pitch: 0, // -1..1, +1 = nose up (ArrowUp / W is throttle, so pitch is arrows)
    roll: 0, // -1..1, +1 = roll right
    throttleUp: false,
    throttleDown: false,
    action: false, // Space, edge-triggered by the game
    actionPressed: false,
    keys: {},
    mouseDown: false,
    mouseX: 0,
    mouseY: 0,
    mouseSteer: 0, // -1..1 from pointer position while dragging
    mousePitch: 0,
  };
}

const KEYMAP = {
  ArrowUp: 'pitchUp',
  ArrowDown: 'pitchDown',
  ArrowLeft: 'rollLeft',
  ArrowRight: 'rollRight',
  KeyW: 'throttleUp',
  KeyS: 'throttleDown',
  KeyA: 'rollLeft',
  KeyD: 'rollRight',
  Space: 'action',
  KeyC: 'camera',
  KeyP: 'pause',
  KeyR: 'restart',
  KeyM: 'menu',
  Escape: 'menu',
  Enter: 'confirm',
};

export function attachInput(input, canvas, callbacks) {
  const cb = callbacks || {};
  const pressed = {};

  function recompute() {
    const k = input.keys;
    input.pitch =
      (k.pitchUp ? 1 : 0) - (k.pitchDown ? 1 : 0) + (input.mouseDown ? input.mousePitch : 0);
    input.roll =
      (k.rollRight ? 1 : 0) - (k.rollLeft ? 1 : 0) + (input.mouseDown ? input.mouseSteer : 0);
    input.pitch = Math.max(-1, Math.min(1, input.pitch));
    input.roll = Math.max(-1, Math.min(1, input.roll));
    input.throttleUp = !!k.throttleUp;
    input.throttleDown = !!k.throttleDown;
  }

  window.addEventListener('keydown', (e) => {
    const name = KEYMAP[e.code];
    if (!name) return;
    if (e.code === 'Space' || e.code.startsWith('Arrow')) e.preventDefault();
    if (e.repeat) return;
    if (name === 'action') {
      input.action = true;
      input.actionPressed = true;
    } else if (name === 'camera') {
      if (cb.onCamera) cb.onCamera();
    } else if (name === 'pause') {
      if (cb.onPause) cb.onPause();
    } else if (name === 'restart') {
      if (cb.onRestart) cb.onRestart();
    } else if (name === 'menu') {
      if (cb.onMenu) cb.onMenu();
    } else if (name === 'confirm') {
      if (cb.onConfirm) cb.onConfirm();
    } else {
      input.keys[name] = true;
    }
    recompute();
  });

  window.addEventListener('keyup', (e) => {
    const name = KEYMAP[e.code];
    if (!name) return;
    if (name === 'action') {
      input.action = false;
    } else if (input.keys[name] !== undefined) {
      input.keys[name] = false;
    }
    recompute();
  });

  window.addEventListener('blur', () => {
    input.keys = {};
    input.mouseDown = false;
    recompute();
  });

  canvas.addEventListener('mousedown', (e) => {
    input.mouseDown = true;
    input.mouseX = e.clientX;
    input.mouseY = e.clientY;
  });
  window.addEventListener('mouseup', () => {
    input.mouseDown = false;
    input.mouseSteer = 0;
    input.mousePitch = 0;
    recompute();
  });
  window.addEventListener('mousemove', (e) => {
    if (!input.mouseDown) return;
    const rect = canvas.getBoundingClientRect();
    const nx = (e.clientX - rect.left) / rect.width - 0.5;
    const ny = (e.clientY - rect.top) / rect.height - 0.5;
    input.mouseSteer = Math.max(-1, Math.min(1, nx * 2.4));
    input.mousePitch = Math.max(-1, Math.min(1, -ny * 2.0));
    recompute();
  });

  // The game clears this once a frame after reading it.
  input.consumeAction = function consumeAction() {
    const v = input.actionPressed;
    input.actionPressed = false;
    return v;
  };
  return input;
}

// Called when the game changes state (menu -> flying, crash -> menu) so a
// key held across the change does not leak into the new state.
export function clearInput(input) {
  input.keys = {};
  input.pitch = 0;
  input.roll = 0;
  input.throttleUp = false;
  input.throttleDown = false;
  input.action = false;
  input.actionPressed = false;
  input.mouseDown = false;
  input.mouseSteer = 0;
  input.mousePitch = 0;
}
