// Deterministic screenshot scenes: ?shot=cover|drop|landing|cockpit sets
// the plane, the mission and the camera so a screenshot is reproducible.

import { degToRad } from './config.js';

export const SHOTS = {
  // cover: mid ring-run, ring 2 ahead over the sea, full HUD
  cover: {
    mission: 'rings',
    view: 'chase',
    plane: { x: 880, y: 160, z: -520, heading: 50, speed: 42, throttle: 0.75, fuel: 82, damage: 0 },
    missionState: { nextRing: 1, ringsHit: 1, score: 150, timeLeft: 142 },
  },
  // cargo drop: low over the beach circle on Pulau Karang
  drop: {
    mission: 'cargo',
    view: 'chase',
    plane: { x: 1820, y: 95, z: -900, heading: 130, speed: 38, throttle: 0.6, fuel: 64, damage: 0 },
    missionState: { score: 0, timeLeft: 210 },
  },
  // landing: short final to Merpati Field from the north, offset right of
  // the centreline so the strip reads beside the plane, not behind it
  landing: {
    mission: 'rescue',
    view: 'chase',
    plane: { x: 610, y: 68, z: -480, heading: 172, speed: 26, throttle: 0.35, fuel: 48, damage: 0 },
    missionState: { pickedUp: true, passenger: true, score: 250, timeLeft: 96 },
  },
  // cockpit: instruments lit, next ring ahead over the sea
  cockpit: {
    mission: 'rings',
    view: 'cockpit',
    plane: { x: 700, y: 200, z: -250, heading: 40, speed: 44, throttle: 0.8, fuel: 71, damage: 0 },
    missionState: { nextRing: 1, ringsHit: 1, score: 150, timeLeft: 132 },
  },
};

export function applyShot(game, name) {
  const shot = SHOTS[name];
  if (!shot) return false;
  game.startMission(shot.mission, { quiet: true });
  const p = game.plane;
  const sp = shot.plane;
  p.x = sp.x;
  p.y = sp.y;
  p.z = sp.z;
  p.heading = degToRad(sp.heading);
  p.pitch = 0;
  p.roll = 0;
  p.speed = sp.speed;
  p.throttle = sp.throttle;
  p.fuel = sp.fuel;
  p.damage = sp.damage;
  p.onGround = false;
  p.crashed = false;
  p.landed = false;
  const m = game.mission;
  Object.assign(m, shot.missionState || {});
  if (shot.mission === 'rings') {
    m.nextRing = shot.missionState.nextRing;
    m.ringsHit = shot.missionState.ringsHit;
  }
  game.view = shot.view;
  game.state = 'playing';
  game.time = 12.5; // fixed sun/clouds
  return true;
}
