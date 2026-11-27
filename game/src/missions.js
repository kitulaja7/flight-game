// Missions (war version): three combat sorties with different goals, a
// clock, a score, and a clear way to win or lose. The game loop calls
// updateMission every frame; it returns events the HUD and the end screen
// read. Combat itself lives in combat.js; this file decides win and loss.

import { COMBAT, missionById, clamp } from './config.js';
import { createCombat, updateCombat, hostilesLeft } from './combat.js';

export function createMission(id) {
  const def = missionById(id);
  const m = {
    id: def.id,
    num: def.num,
    name: def.name,
    title: def.title,
    goal: def.goal,
    brief: def.brief,
    timeLeft: def.timeLimit,
    timeLimit: def.timeLimit,
    par: def.par,
    elapsed: 0,
    score: 0,
    state: 'flying', // flying | won | lost
    endReason: '',
    events: [],
    combat: createCombat(def.id),
  };
  return m;
}

function lose(m, reason) {
  if (m.state !== 'flying') return;
  m.state = 'lost';
  m.endReason = reason;
  m.events.push({ type: 'missionLost', reason });
}

function win(m, reason, bonus) {
  if (m.state !== 'flying') return;
  m.state = 'won';
  m.endReason = reason;
  const timeBonus = Math.max(0, Math.round(m.timeLeft)) * 5;
  m.score += (bonus || 0) + timeBonus;
  m.events.push({ type: 'missionWon', reason, score: m.score });
}

export function updateMission(m, plane, input, dt) {
  m.events = [];
  if (m.state !== 'flying') return m;
  m.elapsed += dt;
  m.timeLeft -= dt;

  // shared lose conditions
  if (plane.crashed) {
    lose(m, plane.events.find((e) => e.type === 'crashed')?.cause || 'Crashed');
    return m;
  }
  if (m.timeLeft <= 0) {
    lose(m, 'Out of time — the clock ran out.');
    return m;
  }
  if (m.combat.baseHp <= 0) {
    lose(m, 'Merpati Field is gone — the base was destroyed.');
    return m;
  }
  if (
    plane.fuel <= 0 &&
    plane.onGround &&
    plane.landedRunway !== 'home' &&
    plane.landedRunway !== 'karang'
  ) {
    // out of fuel on the water or a field, not on a strip: stuck
    lose(m, 'Out of fuel, down away from any strip.');
    return m;
  }

  // combat runs every frame; its events become mission events
  updateCombat(m.combat, plane, input, dt);
  for (const ev of m.combat.events) {
    m.events.push(ev);
    if (ev.type === 'kill') m.score += COMBAT.killScore;
    if (ev.type === 'targetDown') m.score += COMBAT.targetScore;
  }

  if (m.id === 'dogfight') updateDogfight(m, plane, dt);
  else if (m.id === 'strafe') updateStrafe(m, plane, dt);
  else if (m.id === 'intercept') updateIntercept(m, plane, dt);
  return m;
}

function updateDogfight(m, plane, dt) {
  // win the moment the fifth raider goes down
  if (m.combat.kills >= 5) {
    win(m, 'All five raiders down — the islands are clear!', 400);
  }
}

function updateStrafe(m, plane, dt) {
  // stage 1: destroy all five ground targets; stage 2: land home
  if (m.combat.targetsDown < 5) return;
  const landEv = plane.events.find((e) => e.type === 'landed' || e.type === 'hardLanding');
  if (landEv && landEv.runway === 'home') {
    const landBonus = landEv.type === 'landed' ? 300 : 100;
    win(m, 'All ground targets destroyed, and home on the runway.', landBonus);
  } else if (landEv && landEv.runway === 'water') {
    lose(m, 'Ditched in the sea on the way home.');
  }
}

function updateIntercept(m, plane, dt) {
  // stage 1: stop the wave; stage 2: land home
  if (m.combat.kills < 4) return;
  const landEv = plane.events.find((e) => e.type === 'landed' || e.type === 'hardLanding');
  if (landEv && landEv.runway === 'home') {
    const landBonus = landEv.type === 'landed' ? 300 : 100;
    win(m, 'Wave stopped, base safe, and home on the runway.', landBonus);
  } else if (landEv && landEv.runway === 'water') {
    lose(m, 'Ditched in the sea on the way home.');
  }
}

// Progress text for the HUD objective line.
export function missionProgress(m) {
  const left = hostilesLeft(m.combat);
  if (m.id === 'dogfight') return `Raiders down ${m.combat.kills} / 5 — ${left} left`;
  if (m.id === 'strafe') {
    if (m.combat.targetsDown < 5) {
      return `Targets destroyed ${m.combat.targetsDown} / 5 — ${left} left`;
    }
    return 'All targets down — land at Merpati Field';
  }
  if (m.combat.kills < 4) {
    return `Wave raiders down ${m.combat.kills} / 4 — base ${m.combat.baseHp}%`;
  }
  return 'Wave stopped — land at Merpati Field';
}
