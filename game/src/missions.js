// Missions: three sorties with different goals, a clock, a score, and a
// clear way to win or lose. The game loop calls updateMission every frame;
// it returns events the HUD and the end screen read.

import { CONFIG, RING_COURSE, DROP_ZONE, PICKUP_POINT, missionById, clamp } from './config.js';
import { insideRing } from './world.js';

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
    // mission 1
    rings: RING_COURSE.map((r) => ({ ...r })),
    nextRing: 0,
    ringsHit: 0,
    // mission 2
    dropZone: { ...DROP_ZONE },
    dropped: false,
    dropError: null,
    returned: false,
    // mission 3
    pickupPoint: { ...PICKUP_POINT },
    passenger: false,
    pickupTimer: 0,
    pickedUp: false,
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

export function updateMission(m, plane, dt) {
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

  if (m.id === 'rings') updateRings(m, plane, dt);
  else if (m.id === 'cargo') updateCargo(m, plane, dt);
  else if (m.id === 'rescue') updateRescue(m, plane, dt);
  return m;
}

function updateRings(m, plane, dt) {
  if (m.nextRing >= m.rings.length) return;
  if (insideRing(m.nextRing, plane.x, plane.y, plane.z)) {
    m.nextRing++;
    m.ringsHit++;
    m.score += 150;
    m.events.push({ type: 'ring', n: m.ringsHit, total: m.rings.length });
    if (m.nextRing >= m.rings.length) {
      win(m, 'All 6 rings flown — clean run!', 400);
    }
  }
}

function updateCargo(m, plane, dt) {
  // stage 1: drop the crate over the beach circle
  if (!m.dropped) {
    const dz = Math.hypot(plane.x - m.dropZone.x, plane.z - m.dropZone.z);
    const over = dz < m.dropZone.radius;
    const low = plane.y < 130;
    m.events.push({ type: 'dropHint', over, low, dist: Math.round(dz) });
    if (plane.consumeDrop) {
      const used = plane.consumeDrop();
      if (used) {
        if (over && low) {
          m.dropped = true;
          m.dropError = Math.round(dz);
          const acc = Math.max(0, 500 - dz * 6);
          m.score += Math.round(acc);
          m.events.push({ type: 'dropped', error: m.dropError, points: Math.round(acc) });
        } else {
          m.events.push({ type: 'dropMiss', over, low });
        }
      }
    }
    return;
  }
  // stage 2: land back at Merpati Field
  const landEv = plane.events.find((e) => e.type === 'landed' || e.type === 'hardLanding');
  if (landEv && landEv.runway === 'home') {
    const landBonus = landEv.type === 'landed' ? 300 : 100;
    win(m, `Crate delivered ${m.dropError} m off the mark, and home on the runway.`, landBonus);
  } else if (landEv && landEv.runway === 'water') {
    lose(m, 'Ditched in the sea on the way home.');
  }
}

function updateRescue(m, plane, dt) {
  // stage 1: land on Karang Strip and wait while the fisherman climbs in.
  // The pickup timer runs while the plane SITS on the strip: the landing
  // event itself lasts one frame, so it can never time a 3-second pickup.
  if (!m.pickedUp) {
    if (plane.onGround && plane.landedRunway === 'karang') {
      m.pickupTimer += dt;
      m.events.push({ type: 'pickup', progress: clamp(m.pickupTimer / 3, 0, 1) });
      if (m.pickupTimer >= 3) {
        m.pickedUp = true;
        m.passenger = true;
        m.score += 250;
        m.events.push({ type: 'pickedUp' });
      }
      return;
    }
    const landEv = plane.events.find((e) => e.type === 'landed' || e.type === 'hardLanding');
    if (landEv && landEv.runway === 'home') {
      m.events.push({ type: 'wrongStrip', where: 'home' });
    } else if (landEv && landEv.runway === 'water') {
      lose(m, 'Ditched in the sea before the pickup.');
    }
    return;
  }
  // stage 2: take off and land back home with the passenger
  if (plane.onGround && plane.landedRunway === 'home' && plane.speed < 2) {
    win(m, 'Fisherman home safe — Merpati Field, wheels down.', 350);
    return;
  }
  const landEv = plane.events.find((e) => e.type === 'landed' || e.type === 'hardLanding');
  if (landEv && landEv.runway === 'water') {
    lose(m, 'Ditched in the sea on the way home.');
  }
}

// Progress text for the HUD objective line.
export function missionProgress(m) {
  if (m.id === 'rings') return `Rings ${m.ringsHit} / ${m.rings.length}`;
  if (m.id === 'cargo') {
    if (!m.dropped) return 'Drop the crate over the beach circle';
    return 'Crate dropped — land at Merpati Field';
  }
  if (!m.pickedUp) return 'Land on Karang Strip to pick up the fisherman';
  return 'Passenger aboard — land at Merpati Field';
}
