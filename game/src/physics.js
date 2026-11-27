// Arcade flight model: throttle sets a target speed, pitch trades speed
// for altitude, bank turns the nose, and the wing stalls below a minimum
// speed. Landings and crashes are decided here; missions read the events.

import { CONFIG, clamp, degToRad, radToDeg } from './config.js';
import { terrainHeight, runwayAt } from './world.js';

export function createPlane() {
  return {
    x: 560, y: 19.6, z: -160, // on Merpati Field, heading south over the sea
    heading: degToRad(180),
    pitch: 0,
    roll: 0,
    speed: 0,
    throttle: 0,
    fuel: CONFIG.fuelCapacity,
    damage: 0,
    verticalSpeed: 0,
    onGround: true,
    engineOut: false,
    crashed: false,
    landed: false,
    landedRunway: null,
    // per-frame events, read and cleared by the game
    events: [],
  };
}

export function resetPlane(plane, spot) {
  const p = createPlane();
  if (spot) {
    p.x = spot.x;
    p.y = spot.y;
    p.z = spot.z;
    p.heading = degToRad(spot.heading ?? 90);
    p.speed = spot.speed ?? 0;
    p.throttle = spot.throttle ?? 0;
    p.onGround = spot.onGround ?? false;
  }
  Object.assign(plane, p);
  plane.events = [];
  return plane;
}

export function stepPlane(plane, input, dt) {
  plane.events = [];
  if (plane.crashed) return plane;

  // --- throttle ---
  if (plane.engineOut) {
    plane.throttle = 0;
  } else {
    if (input.throttleUp) plane.throttle = clamp(plane.throttle + dt * 0.55, 0, 1);
    if (input.throttleDown) plane.throttle = clamp(plane.throttle - dt * 0.7, 0, 1);
  }

  // --- attitude ---
  const rollTarget = clamp(input.roll, -1, 1) * 0.9; // max bank ~52 deg
  const pitchTarget = clamp(input.pitch, -1, 1) * 0.42; // max pitch ~24 deg
  // on the ground she cannot bank, but the pilot can pull back to rotate
  const rollRate = plane.onGround ? 0 : CONFIG.rollRate;
  const pitchRate = plane.onGround ? CONFIG.pitchRate * 0.6 : CONFIG.pitchRate;
  plane.roll += clamp(rollTarget - plane.roll, -rollRate * dt, rollRate * dt);
  plane.pitch += clamp(pitchTarget - plane.pitch, -pitchRate * dt, pitchRate * dt);
  // hands off: the wing levels itself
  if (Math.abs(input.roll) < 0.05 && !plane.onGround) {
    plane.roll -= Math.sign(plane.roll) * Math.min(Math.abs(plane.roll), CONFIG.autoLevel * dt);
  }

  // --- speed ---
  const targetSpeed = plane.throttle * CONFIG.maxSpeed;
  const accel = plane.throttle * CONFIG.maxSpeed > plane.speed ? CONFIG.accel : CONFIG.accel * 0.6;
  plane.speed += clamp(targetSpeed - plane.speed, -accel * dt, accel * dt);
  plane.speed = Math.max(0, plane.speed - CONFIG.drag * plane.speed * dt * 0.15);

  // --- turn: bank turns the nose. Positive roll banks RIGHT (right
  // wing down) and turns the nose right, so the heading increases:
  // yawRate carries the same sign as the roll.
  const turnAuthority = clamp(plane.speed / CONFIG.cruiseSpeed, 0.25, 1);
  if (!plane.onGround && plane.speed > 2) {
    const yawRate = Math.tan(plane.roll) * (CONFIG.gravity / Math.max(plane.speed, 12)) * CONFIG.turnFactor * turnAuthority;
    plane.heading += yawRate * dt;
  }

  // --- vertical ---
  const stalled = plane.speed < CONFIG.stallSpeed;
  let vs;
  if (plane.onGround) {
    vs = 0;
  } else if (stalled) {
    // the nose drops and she sinks
    vs = -CONFIG.sinkRate * 2.2 - (CONFIG.stallSpeed - plane.speed) * 0.35;
    plane.pitch += (-0.18 - plane.pitch) * dt * 1.5;
  } else {
    const climbPower = (plane.throttle - 0.42) * CONFIG.climbRate * 2;
    vs = Math.sin(plane.pitch) * plane.speed + climbPower * 0.35 - CONFIG.sinkRate * 0.25;
  }
  plane.verticalSpeed = vs;

  // --- integrate ---
  const fx = Math.sin(plane.heading);
  const fz = -Math.cos(plane.heading);
  plane.x += fx * plane.speed * Math.cos(plane.pitch) * dt;
  plane.z += fz * plane.speed * Math.cos(plane.pitch) * dt;
  plane.y += vs * dt;
  if (plane.y > CONFIG.maxAlt) {
    plane.y = CONFIG.maxAlt;
    plane.verticalSpeed = Math.min(plane.verticalSpeed, 0);
  }

  // --- fuel ---
  const burn = plane.throttle > 0.05
    ? CONFIG.fuelBurnIdle + plane.throttle * CONFIG.fuelBurn
    : CONFIG.fuelBurnIdle;
  plane.fuel = Math.max(0, plane.fuel - burn * dt);
  if (plane.fuel <= 0 && !plane.engineOut) {
    plane.engineOut = true;
    plane.events.push({ type: 'fuelOut' });
  }

  // --- ground ---
  groundCheck(plane);
  return plane;
}

// ---- ground contact ----
function groundCheck(plane) {
  const ground = terrainHeight(plane.x, plane.z);
  const strip = runwayAt(plane.x, plane.z);
  const clearance = plane.y - ground;

  if (plane.onGround) {
    // rolling on the ground: stay glued, allow takeoff
    plane.y = ground + 1.6;
    if (plane.speed > CONFIG.stallSpeed + 4 && plane.pitch > 0.06) {
      plane.onGround = false;
      plane.events.push({ type: 'takeoff' });
    }
    return;
  }

  if (clearance > 1.6) return; // still flying

  // Touching down. Decide: landing, hard landing, water landing, crash.
  const vs = -plane.verticalSpeed; // positive = descending speed
  const aligned = strip
    ? Math.abs(Math.sin(plane.heading - degToRad(strip.runway.heading))) < 0.35 ||
      Math.abs(Math.sin(plane.heading - degToRad(strip.runway.heading + 180))) < 0.35
    : false;
  const gentle = Math.abs(plane.roll) < 0.45 && vs < CONFIG.hardLandingVs;

  if (strip && gentle && aligned) {
    plane.onGround = true;
    plane.y = ground + 1.6;
    plane.pitch = 0;
    plane.roll = 0;
    plane.landed = true;
    plane.landedRunway = strip.runway.id;
    plane.events.push({ type: 'landed', runway: strip.runway.id, vs });
    return;
  }
  if (strip && vs < CONFIG.crashVs && Math.abs(plane.roll) < 0.8) {
    // hard landing on the strip: it hurts, but she stays in one piece
    plane.onGround = true;
    plane.y = ground + 1.6;
    plane.damage = Math.min(100, plane.damage + 30);
    plane.speed *= 0.55;
    plane.pitch = 0;
    plane.roll = 0;
    plane.landed = true;
    plane.landedRunway = strip.runway.id;
    plane.events.push({ type: 'hardLanding', runway: strip.runway.id, vs });
    return;
  }
  if (ground <= 0.6 && vs < 3.5 && Math.abs(plane.roll) < 0.5) {
    // floats down on the water: a splash landing, she floats
    plane.onGround = true;
    plane.y = 1.2;
    plane.pitch = 0;
    plane.roll = 0;
    plane.landed = true;
    plane.landedRunway = 'water';
    plane.events.push({ type: 'waterLanding', vs });
    return;
  }
  // anything else is a crash
  plane.y = ground + 1.0;
  plane.crashed = true;
  plane.speed = 0;
  const cause = ground <= 0.6
    ? 'Ditched in the sea at speed'
    : vs >= CONFIG.crashVs
      ? 'Slammed into the ground'
      : 'Clipped the terrain';
  plane.events.push({ type: 'crashed', cause, vs });
}

export function damagePlane(plane, amount, reason) {
  plane.damage = Math.min(100, plane.damage + amount);
  if (plane.damage >= 100 && !plane.crashed) {
    plane.crashed = true;
    plane.speed = 0;
    plane.events.push({ type: 'crashed', cause: reason || 'Airframe gave out', vs: 0 });
  }
}
