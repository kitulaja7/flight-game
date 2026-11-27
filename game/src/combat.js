// Combat: raiders, guns, tracers, explosions and ground targets.
// The player fires with Space (held); the cannon heats up and locks out
// when overheated. Raiders are the same "Floatplane" model as the player
// (vinish.dev, CC BY 4.0 — credit in README and on the menu), recoloured
// dark grey-green at draw time; the ground targets are simple boats and
// shore guns drawn from boxes. No DOM here: this file runs in Node tests.

import { COMBAT, GROUND_TARGETS, RAIDER_SPAWNS, INTERCEPT_SPAWNS, degToRad, clamp } from './config.js';
import { terrainHeight } from './world.js';
import { damagePlane } from './physics.js';

// Raider skin: the player's white skin and red wings become dark
// grey-green and olive; the dark trim, glass and metal stay as they are.
export const ENEMY_PALETTE = [
  [88, 94, 80], [58, 66, 48], [58, 66, 48], [58, 63, 71], [22, 50, 74],
  [86, 93, 102], [44, 49, 56], [255, 42, 26], [34, 224, 106],
  [200, 204, 210], [20, 23, 28],
];

export function createCombat(missionId) {
  const c = {
    missionId,
    bullets: [], // {x,y,z,vx,vy,vz,life,enemy}
    enemies: [], // {x,y,z,heading,pitch,roll,speed,hp,alive,fireTimer}
    targets: GROUND_TARGETS.map((t) => ({
      ...t,
      y: t.kind === 'boat' ? 1 : terrainHeight(t.x, t.z) + 1,
      hp: COMBAT.targetHp,
      alive: true,
    })),
    explosions: [], // {x,y,z,age,life,size}
    heat: 0,
    overheatTimer: 0,
    fireTimer: 0,
    kills: 0,
    targetsDown: 0,
    baseHp: COMBAT.baseHp,
    spawnQueue: 0,
    spawnTimer: 2,
    events: [],
    time: 0, // combat clock, drives the raiders' weave
    // intercept raiders start far out; dogfight raiders start closer in
    spawnList: missionId === 'intercept' ? INTERCEPT_SPAWNS : RAIDER_SPAWNS,
  };
  if (missionId === 'dogfight') {
    c.spawnQueue = 5;
    spawnRaider(c, 0);
    spawnRaider(c, 1);
    c.spawnQueue -= 2;
  }
  if (missionId === 'intercept') {
    c.spawnQueue = 4;
    spawnRaider(c, 0);
    spawnRaider(c, 3);
    c.spawnQueue -= 2;
  }
  return c;
}

export function spawnRaider(c, spawnIndex) {
  const list = c.spawnList || RAIDER_SPAWNS;
  const s = list[spawnIndex % list.length];
  c.enemies.push({
    x: s.x, y: s.y, z: s.z,
    heading: degToRad(s.heading),
    pitch: 0, roll: 0,
    speed: COMBAT.enemySpeed,
    hp: COMBAT.enemyHp,
    alive: true,
    fireTimer: 1.5 + Math.random() * 2,
    seed: Math.random() * Math.PI * 2,
  });
  return c.enemies[c.enemies.length - 1];
}

// Test/shot helpers: place one raider, explosion or tracer exactly.
export function spawnEnemyAt(c, x, y, z, headingDeg) {
  const e = {
    x, y, z, heading: degToRad(headingDeg),
    pitch: 0, roll: 0, speed: COMBAT.enemySpeed,
    hp: COMBAT.enemyHp, alive: true, fireTimer: 99,
    seed: Math.random() * Math.PI * 2,
  };
  c.enemies.push(e);
  return e;
}

export function spawnExplosionAt(c, x, y, z, size) {
  c.explosions.push({ x, y, z, age: 0, life: 1.1, size: size || 14 });
}

export function spawnBulletAt(c, x, y, z, vx, vy, vz, enemy) {
  c.bullets.push({ x, y, z, vx, vy, vz, life: COMBAT.bulletLife, enemy: !!enemy });
}

function forwardVector(heading, pitch) {
  const cp = Math.cos(pitch);
  return [
    Math.sin(heading) * cp,
    Math.sin(pitch),
    -Math.cos(heading) * cp,
  ];
}

function fireGuns(c, plane) {
  // Arcade gun convergence: if a raider sits near the nose, the guns
  // lead it — the tracer flies at where the raider will be, not where
  // it is. Without this a manoeuvring raider at 200 m is unhittable.
  const f = forwardVector(plane.heading, plane.pitch);
  const muzzleSpeed = plane.speed + COMBAT.bulletSpeed;
  let dir = f;
  let best = null;
  let bestD = 1e9;
  for (const e of c.enemies) {
    if (!e.alive) continue;
    const dx = e.x - plane.x;
    const dy = e.y - plane.y;
    const dz = e.z - plane.z;
    const d = Math.hypot(dx, dy, dz);
    if (d > 380 || d >= bestD) continue;
    const dot = (dx * f[0] + dy * f[1] + dz * f[2]) / d;
    if (dot < 0.90) continue; // outside ~26 degrees of the nose
    best = e;
    bestD = d;
  }
  if (best) {
    const flight = bestD / muzzleSpeed;
    const ef = forwardVector(best.heading, best.pitch);
    const px = best.x + ef[0] * best.speed * flight - plane.x;
    const py = best.y + ef[1] * best.speed * flight - plane.y;
    const pz = best.z + ef[2] * best.speed * flight - plane.z;
    const l = Math.hypot(px, py, pz) || 1;
    dir = [px / l, py / l, pz / l];
  } else {
    // same convergence for ground targets: boats and shore guns sit
    // still, so the guns aim straight at the nearest one near the nose
    let bt = null;
    let btD = 1e9;
    for (const t of c.targets) {
      if (!t.alive) continue;
      const dx = t.x - plane.x;
      const dy = t.y + 2 - plane.y;
      const dz = t.z - plane.z;
      const d = Math.hypot(dx, dy, dz);
      if (d > 380 || d >= btD) continue;
      const dot = (dx * f[0] + dy * f[1] + dz * f[2]) / d;
      if (dot < 0.90) continue; // outside ~26 degrees of the nose
      bt = { x: dx, y: dy, z: dz };
      btD = d;
    }
    if (bt) {
      const l = Math.hypot(bt.x, bt.y, bt.z) || 1;
      dir = [bt.x / l, bt.y / l, bt.z / l];
    }
  }
  const bx = plane.x + dir[0] * 7;
  const by = plane.y + 0.6 + dir[1] * 7;
  const bz = plane.z + dir[2] * 7;
  c.bullets.push({
    x: bx, y: by, z: bz,
    vx: dir[0] * muzzleSpeed, vy: dir[1] * muzzleSpeed, vz: dir[2] * muzzleSpeed,
    life: COMBAT.bulletLife, enemy: false,
  });
  c.heat = Math.min(100, c.heat + COMBAT.heatPerShot);
  if (c.heat >= 100) {
    c.overheatTimer = COMBAT.overheatLock;
    c.events.push({ type: 'overheat' });
  }
}

// ---- the per-frame update: guns, bullets, raider AI, explosions ----
export function updateCombat(c, plane, input, dt) {
  c.events = [];
  if (plane.crashed) return c;
  c.time += dt;
  c.fireTimer -= dt;
  c.overheatTimer -= dt;
  c.heat = Math.max(0, c.heat - COMBAT.heatCool * dt);

  // player guns: Space held, one shot per interval, silent when hot
  if (input.action && c.overheatTimer <= 0 && c.fireTimer <= 0) {
    fireGuns(c, plane);
    c.fireTimer = COMBAT.fireInterval;
  }

  // bullets fly, then check hits
  for (const b of c.bullets) {
    b.x += b.vx * dt;
    b.y += b.vy * dt;
    b.z += b.vz * dt;
    b.life -= dt;
  }
  c.bullets = c.bullets.filter((b) => b.life > 0 && b.y > -2 && b.y < 950);

  for (const b of c.bullets) {
    if (b.life <= 0) continue;
    if (!b.enemy) {
      // player tracer vs raiders
      for (const e of c.enemies) {
        if (!e.alive) continue;
        const d = Math.hypot(b.x - e.x, b.y - e.y, b.z - e.z);
        if (d < COMBAT.enemyHitRadius) {
          b.life = 0;
          e.hp -= 1;
          c.events.push({ type: 'hit', enemy: e });
          if (e.hp <= 0) {
            e.alive = false;
            c.kills += 1;
            spawnExplosionAt(c, e.x, e.y, e.z, 18);
            c.events.push({ type: 'kill', kills: c.kills });
          }
          break;
        }
      }
      if (b.life <= 0) continue;
      // player tracer vs ground targets
      for (const t of c.targets) {
        if (!t.alive) continue;
        const d = Math.hypot(b.x - t.x, b.y - t.y, b.z - t.z);
        if (d < COMBAT.targetHitRadius) {
          b.life = 0;
          t.hp -= 1;
          c.events.push({ type: 'targetHit', target: t });
          if (t.hp <= 0) {
            t.alive = false;
            c.targetsDown += 1;
            spawnExplosionAt(c, t.x, t.y + 3, t.z, 16);
            c.events.push({ type: 'targetDown', targetsDown: c.targetsDown });
          }
          break;
        }
      }
    } else {
      // raider tracer vs the player
      const d = Math.hypot(b.x - plane.x, b.y - plane.y, b.z - plane.z);
      if (d < 7) {
        b.life = 0;
        damagePlane(plane, COMBAT.enemyDamage, 'Shot down by a raider');
        c.events.push({ type: 'playerHit', damage: plane.damage });
      }
    }
  }
  c.bullets = c.bullets.filter((b) => b.life > 0);

  // raider AI: hunt the player (dogfight) or push for the base
  // (intercept), banking into every turn; raiders that get through to
  // Merpati Field damage the base instead of the player.
  const baseX = 560;
  const baseZ = 0;
  for (const e of c.enemies) {
    if (!e.alive) continue;
    const dxP = plane.x - e.x;
    const dyP = plane.y - e.y;
    const dzP = plane.z - e.z;
    const distP = Math.hypot(dxP, dyP, dzP);
    let tx;
    let tz;
    let wantY = e.y;
    if ((e.breakaway || 0) > 0) {
      // breaking away after a base hit: fly straight out, do not steer
      e.breakaway -= dt;
      tx = e.x + Math.sin(e.heading) * 1000;
      tz = e.z - Math.cos(e.heading) * 1000;
      wantY = 120;
    } else if (c.missionId === 'intercept' && distP > 260) {
      // push for the base while the player is far away
      tx = baseX;
      tz = baseZ;
      wantY = 120;
    } else {
      tx = plane.x;
      tz = plane.z;
      wantY = clamp(plane.y + 10, 70, 320);
    }
    const wantHeading = Math.atan2(tx - e.x, -(tz - e.z))
      // raiders weave gently instead of turning straight at the player
      // every frame: predictable enough to lead, lively enough to chase
      + Math.sin(c.time * 0.5 + e.seed) * 0.3;
    let dh = wantHeading - e.heading;
    while (dh > Math.PI) dh -= Math.PI * 2;
    while (dh < -Math.PI) dh += Math.PI * 2;
    const turn = clamp(dh, -COMBAT.enemyTurn * dt, COMBAT.enemyTurn * dt);
    e.heading += turn;
    e.roll = clamp(-turn / dt / COMBAT.enemyTurn, -1, 1) * -0.55;
    e.pitch = clamp((wantY - e.y) * 0.004, -0.2, 0.2);
    const f = forwardVector(e.heading, e.pitch);
    e.x += f[0] * e.speed * dt;
    e.y = clamp(e.y + f[1] * e.speed * dt, 50, 420);
    e.z += f[2] * e.speed * dt;

    // raiders open fire when close and roughly facing the player
    e.fireTimer -= dt;
    if (e.fireTimer <= 0 && distP < COMBAT.enemyFireRange && !plane.onGround) {
      const toP = [dxP / (distP || 1), dyP / (distP || 1), dzP / (distP || 1)];
      const facing = f[0] * toP[0] + f[1] * toP[1] + f[2] * toP[2];
      if (facing > 0.55) {
        const lead = distP / (COMBAT.enemyBulletSpeed + e.speed);
        const px = plane.x + Math.sin(plane.heading) * plane.speed * lead;
        const py = plane.y + plane.verticalSpeed * lead;
        const pz = plane.z - Math.cos(plane.heading) * plane.speed * lead;
        const d = [px - e.x, py - e.y, pz - e.z];
        const l = Math.hypot(d[0], d[1], d[2]) || 1;
        const spread = 0.10; // raider aim is loose — a head-on pass
        // should sting, not shred: at 300 m this is ~30 m off the mark
        const sx = (Math.random() - 0.5) * spread;
        const sy = (Math.random() - 0.5) * spread;
        const sp = COMBAT.enemyBulletSpeed + e.speed;
        c.bullets.push({
          x: e.x + f[0] * 7, y: e.y + f[1] * 7, z: e.z + f[2] * 7,
          vx: (d[0] / l + sx) * sp, vy: (d[1] / l + sy) * sp, vz: (d[2] / l) * sp,
          life: COMBAT.bulletLife, enemy: true,
        });
        e.fireTimer = COMBAT.enemyFireInterval * (0.8 + Math.random() * 0.5);
      } else {
        e.fireTimer = 0.5;
      }
    }

    // intercept: a raider that reaches the base damages it — then it
    // turns away and comes back for another pass, so it stays killable
    // and the mission is lost only when the base itself is destroyed.
    // After a hit it breaks away for 15 s (flies ~570 m out) before
    // turning back — without the breakaway the AI turns it around
    // immediately and it hits the base again ~18 s later.
    if (c.missionId === 'intercept' && (e.baseCooldown || 0) <= 0) {
      const dBase = Math.hypot(e.x - baseX, e.z - baseZ);
      if (dBase < COMBAT.baseRadius && e.y < 130) {
        c.baseHp = Math.max(0, c.baseHp - COMBAT.baseDamage);
        spawnExplosionAt(c, e.x, 24, e.z, 20);
        c.events.push({ type: 'baseHit', baseHp: c.baseHp });
        e.heading += Math.PI; // break away, then re-attack
        e.baseCooldown = 9;
        e.breakaway = 15;
      }
    }
    e.baseCooldown = Math.max(0, (e.baseCooldown || 0) - dt);
  }
  c.enemies = c.enemies.filter((e) => e.alive);

  // reinforcements arrive in waves while the queue lasts
  if (c.spawnQueue > 0) {
    c.spawnTimer -= dt;
    if (c.spawnTimer <= 0 && c.enemies.length < 3) {
      spawnRaider(c, Math.floor(Math.random() * (c.spawnList || RAIDER_SPAWNS).length));
      c.spawnQueue -= 1;
      c.spawnTimer = 7;
      c.events.push({ type: 'reinforcement' });
    }
  }

  // explosions age out
  for (const x of c.explosions) x.age += dt;
  c.explosions = c.explosions.filter((x) => x.age < x.life);
  return c;
}

// How many hostiles are still a threat, for the HUD objective line.
export function hostilesLeft(c) {
  if (c.missionId === 'dogfight') return 5 - c.kills;
  if (c.missionId === 'strafe') return 5 - c.targetsDown;
  if (c.missionId === 'intercept') return 4 - c.kills;
  return 0;
}
