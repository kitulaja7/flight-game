// Deterministic screenshot scenes: ?shot=cover|drop|landing|cockpit sets
// the plane, the mission and the camera so a screenshot is reproducible.
// Combat extras are placed relative to the plane: enemies ahead of the
// nose, tracers in flight, a fireball where a raider just went down.

import { CONFIG, degToRad } from './config.js';
import { spawnEnemyAt, spawnExplosionAt, spawnBulletAt } from './combat.js';

export const SHOTS = {
  // cover: dogfight — two raiders ahead, a tracer in flight, one fireball.
  // The raiders sit CLOSE (150–230 m) and one hangs against the sky, so
  // the enemy model actually reads as an aircraft — at 240–330 m they
  // shrank to red diamonds. Slight nose-up pitch so the chase horizon
  // shows climb and the velocity vector separates from the nose.
  cover: {
    mission: 'dogfight',
    view: 'chase',
    plane: { x: 880, y: 160, z: -520, heading: 50, speed: 42, throttle: 0.75, fuel: 82, damage: 0, pitch: 0.08 },
    missionState: { kills: 2, score: 500, timeLeft: 210 },
    combat: {
      enemies: [
        { ahead: 150, right: -20, up: 18, heading: 235 },
        { ahead: 230, right: 70, up: -8, heading: 210 },
      ],
      tracers: [{ ahead: 110, right: 6, up: 2 }],
      explosions: [{ ahead: 260, right: -60, up: 12, size: 18 }],
    },
  },
  // strafing run: low over the beach, boats and shore guns ahead, one boat
  // already burning — the plane sits low (70 m) and close to the beach
  // so the targets read as boats and guns, not distant posts. The plane
  // is close enough to boat1 that its fireball projects well below the
  // wing line — in the first take it sat on the right wingtip and read
  // as our own plane burning.
  drop: {
    mission: 'strafe',
    view: 'chase',
    plane: { x: 1950, y: 70, z: -750, heading: 130, speed: 38, throttle: 0.6, fuel: 64, damage: 0 },
    missionState: { targetsDown: 1, score: 200, timeLeft: 210 },
    combat: {
      explosions: [{ at: 'boat1', up: 4, size: 16 }],
    },
  },
  // landing: wave stopped, short final to Merpati Field from the north,
  // offset right of the centreline so the strip reads beside the plane
  landing: {
    mission: 'intercept',
    view: 'chase',
    plane: { x: 610, y: 68, z: -480, heading: 172, speed: 26, throttle: 0.35, fuel: 48, damage: 0 },
    missionState: { kills: 4, score: 1250, timeLeft: 80 },
    combat: {},
  },
  // cockpit: instruments lit, a raider and a tracer dead ahead
  cockpit: {
    mission: 'dogfight',
    view: 'cockpit',
    plane: { x: 700, y: 200, z: -250, heading: 40, speed: 44, throttle: 0.8, fuel: 71, damage: 0 },
    missionState: { kills: 1, score: 250, timeLeft: 240 },
    combat: {
      enemies: [{ ahead: 210, right: 12, up: 4, heading: 225 }],
      tracers: [{ ahead: 110, right: -4, up: 0 }],
    },
  },
};

function placeAhead(plane, ahead, right, up) {
  const h = plane.heading;
  const fx = Math.sin(h);
  const fz = -Math.cos(h);
  const rx = -fz;
  const rz = fx;
  return {
    x: plane.x + fx * ahead + rx * right,
    y: plane.y + up,
    z: plane.z + fz * ahead + rz * right,
  };
}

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
  p.pitch = sp.pitch ?? 0;
  p.roll = sp.roll ?? 0;
  p.speed = sp.speed;
  p.throttle = sp.throttle;
  p.fuel = sp.fuel;
  p.damage = sp.damage;
  // frozen shot: vertical speed is what the physics would give for this
  // throttle/pitch/speed, so VSI, AoA and the velocity vector read true
  // in the stills instead of sitting at zero
  const climbPower = (p.throttle - 0.42) * CONFIG.climbRate * 2;
  p.verticalSpeed = Math.sin(p.pitch) * p.speed + climbPower * 0.35 - CONFIG.sinkRate * 0.25;
  p.onGround = false;
  p.crashed = false;
  p.landed = false;
  const m = game.mission;
  // score and clock live on the mission; kills / targets down live on
  // the combat state, so assign them separately
  if (shot.missionState) {
    if (shot.missionState.score !== undefined) m.score = shot.missionState.score;
    if (shot.missionState.timeLeft !== undefined) m.timeLeft = shot.missionState.timeLeft;
    if (shot.missionState.kills !== undefined) m.combat.kills = shot.missionState.kills;
    if (shot.missionState.targetsDown !== undefined) {
      m.combat.targetsDown = shot.missionState.targetsDown;
      // mark the first target destroyed so the beach reads as hit
      const first = m.combat.targets[0];
      if (first && shot.missionState.targetsDown > 0) first.alive = false;
    }
  }
  // combat set dressing, placed relative to the plane
  const c = m.combat;
  c.enemies = [];
  c.bullets = [];
  c.explosions = [];
  const spec = shot.combat || {};
  for (const e of spec.enemies || []) {
    const pos = placeAhead(p, e.ahead, e.right, e.up);
    spawnEnemyAt(c, pos.x, pos.y, pos.z, e.heading);
  }
  for (const t of spec.tracers || []) {
    const pos = placeAhead(p, t.ahead, t.right, t.up);
    const fwd = [Math.sin(p.heading), 0, -Math.cos(p.heading)];
    spawnBulletAt(c, pos.x, pos.y, pos.z, fwd[0] * 170, 0, fwd[2] * 170, false);
  }
  for (const x of spec.explosions || []) {
    if (x.at) {
      const target = c.targets.find((tg) => tg.id === x.at);
      if (target) spawnExplosionAt(c, target.x, target.y + (x.up || 0), target.z, x.size);
    } else {
      const pos = placeAhead(p, x.ahead, x.right, x.up);
      spawnExplosionAt(c, pos.x, pos.y, pos.z, x.size);
    }
  }
  game.view = shot.view;
  game.state = 'playing';
  game.time = 12.5; // fixed sun/clouds
  return true;
}
