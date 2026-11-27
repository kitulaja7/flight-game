// MERPATI AIR — Island Hopper. Game loop, states (menu / playing /
// paused / over), mission wiring and the Space-drop action.

import { CONFIG, RUNWAYS, missionById, clamp } from './config.js';
import { createInput, attachInput, clearInput } from './input.js';
import { createPlane, resetPlane, stepPlane } from './physics.js';
import { createMission, updateMission, missionProgress } from './missions.js';
import { initHUD, updateHUD, showBanner } from './hud.js';
import { renderScene } from './render.js';
import { applyShot } from './shots.js';
import { terrainHeight } from './world.js';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');

const game = {
  state: 'menu', // menu | playing | paused | over
  view: 'chase', // chase | cockpit
  plane: createPlane(),
  mission: createMission('dogfight'),
  input: createInput(),
  time: 0,
  progressText: '',
  runways: RUNWAYS,
  shotMode: null,
  lastTs: 0,
};

function resize() {
  canvas.width = window.innerWidth;
  canvas.height = window.innerHeight;
}
window.addEventListener('resize', resize);
resize();

// Space is the trigger: held down, the guns fire until they overheat.
// The combat update reads input.action directly, so there is no
// edge-triggered flag to carry here.

attachInput(game.input, canvas, {
  onCamera: () => {
    if (game.state !== 'playing') return;
    game.view = game.view === 'chase' ? 'cockpit' : 'chase';
    showBanner(game.view === 'chase' ? 'CHASE CAMERA' : 'COCKPIT CAMERA', '', 1.2);
  },
  onPause: () => {
    if (game.state === 'playing') {
      game.state = 'paused';
      document.getElementById('pause-overlay').classList.add('show');
    } else if (game.state === 'paused') {
      game.state = 'playing';
      document.getElementById('pause-overlay').classList.remove('show');
    }
  },
  onRestart: () => {
    if (game.state === 'playing' || game.state === 'over' || game.state === 'paused') {
      startMission(game.mission.id);
    }
  },
  onMenu: () => {
    if (game.state === 'playing' || game.state === 'paused' || game.state === 'over') {
      showMenu();
    }
  },
});

function startMission(id, opts) {
  const quiet = opts && opts.quiet;
  game.mission = createMission(id);
  const plane = game.plane;
  resetPlane(plane, {
    x: 560, y: terrainHeight(560, -160) + 1.6, z: -160,
    heading: 180, speed: 0, throttle: 0, onGround: true,
  });
  game.view = 'chase';
  game.state = 'playing';
  game.time = 0;
  clearInput(game.input);
  document.body.classList.remove('in-menu');
  document.getElementById('menu-overlay').classList.remove('show');
  document.getElementById('end-overlay').classList.remove('show');
  document.getElementById('pause-overlay').classList.remove('show');
  if (!quiet) {
    showBanner('MISSION ' + game.mission.num + ' — ' + game.mission.name, game.mission.goal, 4);
  }
  return game.mission;
}
game.startMission = startMission;

function showMenu() {
  game.state = 'menu';
  document.body.classList.add('in-menu');
  document.getElementById('menu-overlay').classList.add('show');
  document.getElementById('end-overlay').classList.remove('show');
  document.getElementById('pause-overlay').classList.remove('show');
}
game.showMenu = showMenu;

function showEnd(won) {
  game.state = 'over';
  const el = document.getElementById('end-overlay');
  document.getElementById('end-title').textContent = won ? 'MISSION COMPLETE' : 'MISSION FAILED';
  document.getElementById('end-title').className = won ? 'won' : 'lost';
  document.getElementById('end-reason').textContent = game.mission.endReason;
  document.getElementById('end-score').textContent = 'SCORE ' + game.mission.score;
  const par = game.mission.par;
  document.getElementById('end-par').textContent =
    'Par ' + par + ' — ' + (game.mission.score >= par ? 'beat par!' : 'under par, fly it again.');
  el.classList.add('show');
}

// ---- menu buttons ----
document.querySelectorAll('[data-mission]').forEach((btn) => {
  btn.addEventListener('click', () => startMission(btn.dataset.mission));
});
document.getElementById('btn-resume').addEventListener('click', () => {
  game.state = 'playing';
  document.getElementById('pause-overlay').classList.remove('show');
});
document.getElementById('btn-restart-pause').addEventListener('click', () => startMission(game.mission.id));
document.getElementById('btn-menu-pause').addEventListener('click', showMenu);
document.getElementById('btn-retry').addEventListener('click', () => startMission(game.mission.id));
document.getElementById('btn-menu-end').addEventListener('click', showMenu);
document.getElementById('btn-free').addEventListener('click', () => {
  startMission('dogfight');
  showBanner('FREE FLIGHT', 'No clock — hunt the raiders at your own pace. M to return to the menu.', 4);
});

// ---- the loop ----
function frame(ts) {
  const dt = Math.min(0.05, (ts - game.lastTs) / 1000 || 0.016);
  game.lastTs = ts;
  game.time += dt;

  // In shot mode (?shot=...) the scene is frozen exactly as applyShot
  // placed it: tracers live 1.4 s and fireballs 1.1 s, so a running sim
  // would have nothing left to show by the time the screenshot is taken.
  // The prop still spins and the clouds still drift with game.time.
  if (game.state === 'playing' && !game.shotMode) {
    // Space held = guns firing; the combat update reads it directly
    stepPlane(game.plane, game.input, dt);
    updateMission(game.mission, game.plane, game.input, dt);

    // plane events -> banners
    for (const ev of game.plane.events) {
      if (ev.type === 'takeoff') showBanner('AIRBORNE', 'Gear up — she flies.', 2);
      if (ev.type === 'landed') showBanner('LANDED', ev.runway === 'home' ? 'Merpati Field — welcome home.' : 'Down safe on the strip.', 2.5);
      if (ev.type === 'hardLanding') showBanner('HARD LANDING', 'That one hurt the airframe. Damage +30.', 2.5);
      if (ev.type === 'waterLanding') showBanner('SPLASHDOWN', 'Floats down — she is floating.', 2.5);
      if (ev.type === 'fuelOut') showBanner('FUEL EMPTY', 'Engine out — glide her down.', 3);
      if (ev.type === 'crashed') showBanner('CRASHED', ev.cause + '.', 3);
    }
    for (const ev of game.mission.events) {
      if (ev.type === 'kill') showBanner('RAIDER DOWN', 'Kill ' + ev.kills + ' — +250 points', 1.8);
      if (ev.type === 'hit') showBanner('HIT', 'Rounds on target.', 0.9);
      if (ev.type === 'targetDown') showBanner('TARGET DESTROYED', ev.targetsDown + ' down — +200 points', 2.2);
      if (ev.type === 'targetHit') showBanner('HIT', 'Rounds on the target.', 0.9);
      if (ev.type === 'overheat') showBanner('GUNS OVERHEATED', 'Ease off the trigger — let them cool.', 2.2);
      if (ev.type === 'playerHit') showBanner('TAKING FIRE', 'Hull ' + Math.round(game.plane.damage) + '% — break away!', 1.6);
      if (ev.type === 'baseHit') showBanner('BASE HIT', 'A raider got through — base ' + ev.baseHp + '%.', 2.5);
      if (ev.type === 'reinforcement') showBanner('REINFORCEMENTS', 'More raiders inbound.', 2);
      if (ev.type === 'pickup') {
        // progress is shown on the objective line; no banner spam
      }
    }

    if (game.mission.state !== 'flying') {
      showEnd(game.mission.state === 'won');
    }
  }
  // the objective line reads live even in a frozen shot scene
  if (game.state === 'playing') {
    game.progressText = missionProgress(game.mission);
  }

  // draw
  ctx.clearRect(0, 0, canvas.width, canvas.height);
  document.body.classList.toggle('cockpit', game.view === 'cockpit' && game.state !== 'menu');
  if (game.state !== 'menu') {
    renderScene(ctx, canvas.width, canvas.height, {
      plane: game.plane,
      view: game.view,
      time: game.time,
      mission: game.mission,
    });
    updateHUD(game, dt);
  } else {
    // menu backdrop: slow orbit over the islands
    const orbit = game.time * 0.02;
    const ghost = {
      ...game.plane,
      x: Math.sin(orbit) * 900,
      y: 320,
      z: Math.cos(orbit) * 900,
      heading: orbit + Math.PI / 2,
      pitch: -0.08,
      roll: 0,
    };
    renderScene(ctx, canvas.width, canvas.height, {
      plane: ghost,
      view: 'chase',
      time: game.time,
      mission: game.mission,
    });
  }

  requestAnimationFrame(frame);
}

// ---- boot ----
initHUD(document);
const params = new URLSearchParams(window.location.search);
const shot = params.get('shot');
if (shot) {
  game.shotMode = shot;
  // start the mission first so the world exists, then place the plane
  startMission('dogfight', { quiet: true });
  applyShot(game, shot);
  document.getElementById('menu-overlay').classList.remove('show');
} else {
  showMenu();
}

// test hook: the CDP probe reads the live state through this
window.__game = game;
window.__MERPATI = { version: 1 };
requestAnimationFrame(frame);
