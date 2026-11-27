// MERPATI AIR — Island Hopper. Configuration: physics constants, the
// archipelago layout, runways, rings and the three missions.
// All numbers are in metres / metres-per-second / degrees.

export const CONFIG = {
  worldSize: 4400, // terrain spans -2200..2200 on x and z
  meshCell: 110, // terrain grid cell size (m)
  maxSpeed: 58, // m/s at full throttle (~112 kt)
  cruiseSpeed: 42,
  stallSpeed: 17, // below this the wing stops flying
  minSpeed: 8,
  accel: 7, // m/s^2 towards throttle target
  drag: 0.12,
  gravity: 9.81,
  climbRate: 6.5, // m/s vertical at full power, level pitch
  sinkRate: 3.2, // m/s sink gliding at cruise
  rollRate: 1.9, // rad/s at full deflection
  pitchRate: 1.1, // rad/s at full deflection
  turnFactor: 0.9, // how much bank turns the nose
  autoLevel: 0.9, // rad/s roll back to level, hands off
  fuelCapacity: 100,
  fuelBurn: 0.22, // %/s at full throttle — a full tank lasts ~370 s flat
  // out, covering a 360 s mission with a small margin; fuel stays a
  // decision (ease off or run dry), not a trap
  fuelBurnIdle: 0.05, // %/s at idle
  damageMax: 100,
  hardLandingVs: 4.5, // vertical speed (m/s) that hurts on touchdown
  crashVs: 8, // vertical speed that destroys the plane
  maxAlt: 900,
  fogDistance: 2600,
};

// Islands: Gaussian bumps on the sea. height(x,z) sums them plus noise.
// kind drives the palette: 'home' | 'karang' | 'volcano' | 'islet' | 'rock'.
export const ISLANDS = [
  { name: 'Pulau Merpati', x: 0, z: 0, radius: 720, height: 118, kind: 'home' },
  { name: 'Pulau Karang', x: 1560, z: -820, radius: 520, height: 86, kind: 'karang' },
  { name: 'Pulau Api', x: -1380, z: 980, radius: 640, height: 265, kind: 'volcano' },
  { name: 'Pulau Kecil', x: -900, z: -1250, radius: 300, height: 42, kind: 'islet' },
  { name: 'Pulau Daun', x: 1150, z: 1180, radius: 380, height: 64, kind: 'islet' },
  { name: 'Batu Tiga', x: 620, z: -1520, radius: 130, height: 14, kind: 'rock' },
  { name: 'Batu Satu', x: -1780, z: -420, radius: 110, height: 9, kind: 'rock' },
];

// Runways: flat strips carved into the terrain. heading in degrees,
// 0 = north (-z), 90 = east (+x). length/width in metres.
export const RUNWAYS = [
  {
    id: 'home',
    name: 'Merpati Field',
    island: 'Pulau Merpati',
    x: 560, z: 0, heading: 180, length: 420, width: 26,
    surface: 'asphalt',
  },
  {
    id: 'karang',
    name: 'Karang Strip',
    island: 'Pulau Karang',
    x: 1980, z: -820, heading: 90, length: 260, width: 18,
    surface: 'dirt',
  },
];

// Mission 1 rings: a course around the islands. Each ring is a vertical
// circle the plane must fly through, radius 26 m.
export const RING_COURSE = [
  { x: 420, y: 150, z: -260 },
  { x: 1080, y: 170, z: -700 },
  { x: 1560, y: 150, z: -820 },
  { x: 900, y: 190, z: 420 },
  { x: -420, y: 210, z: 760 },
  { x: -1150, y: 300, z: 700 },
];

// Mission 2 drop zone: a marked circle on the beach of Pulau Karang.
export const DROP_ZONE = { x: 2000, y: 4, z: -700, radius: 55 };

// Mission 3 pickup point: the far (west) end of Karang Strip.
export const PICKUP_POINT = { x: 1850, y: 6, z: -820 };

export const MISSIONS = [
  {
    id: 'dogfight',
    num: 1,
    name: 'PERTEMPURAN UDARA',
    title: 'Dogfight',
    goal: 'Shoot down all 5 raiders over the islands before the clock runs out.',
    brief: 'Five raiders are coming in over the islands. Guns hot, watch the cannon heat — an overheated gun will not fire.',
    timeLimit: 360,
    par: 1500,
  },
  {
    id: 'strafe',
    num: 2,
    name: 'SERGAP DARAT',
    title: 'Strafing Run',
    goal: 'Destroy all 5 ground targets on Pulau Karang, then land back at Merpati Field.',
    brief: 'Raider boats and shore guns are dug in on Pulau Karang. Strafe them low and fast, then bring her home to the runway.',
    timeLimit: 360,
    par: 1500,
  },
  {
    id: 'intercept',
    num: 3,
    name: 'CEGAT GELOMBANG',
    title: 'Intercept',
    goal: 'Stop the 4-raider wave before it reaches Merpati Field, then land.',
    brief: 'A wave of four raiders is inbound for Merpati Field from the east sea. Every raider that gets through damages the base — lose the base and the mission is lost.',
    timeLimit: 360,
    par: 1600,
  },
];

// ---- combat: guns, enemies, ground targets (war version) ----
// All speeds in m/s, all distances in metres. The raiders are a fictional
// force — no real country, no real military markings, no borrowed names.
export const COMBAT = {
  bulletSpeed: 200, // added to the firing plane's own speed
  bulletLife: 2.0, // seconds a tracer lives
  fireInterval: 0.12, // seconds between shots while Space is held
  heatPerShot: 6, // cannon heat per shot, 0..100
  heatCool: 26, // heat shed per second
  overheatLock: 2.0, // seconds the guns stay silent after overheating
  enemyHitRadius: 9, // metres from a bullet to score a hit on a raider
  enemyHp: 2, // hits to bring a raider down
  enemySpeed: 38, // raider cruise speed
  enemyTurn: 0.30, // rad/s, how fast a raider can turn onto the player
  // (the player turns ~0.28 rad/s at 40 m/s, so the raiders stay
  // lively but a pilot can hold a firing solution on their tail)
  enemyFireRange: 380, // raiders open fire inside this range
  enemyFireInterval: 2.5, // seconds between raider shots
  enemyBulletSpeed: 120,
  enemyDamage: 3, // hull damage per raider hit on the player
  targetHitRadius: 14, // metres from a bullet to hit a ground target
  targetHp: 2, // hits to destroy a boat or a shore gun
  baseRadius: 260, // a raider inside this of Merpati Field hits the base
  baseDamage: 15, // base damage per raider that gets through
  baseHp: 100,
  killScore: 250,
  targetScore: 200,
};

// Ground targets for the strafing run: three raider boats off the beach of
// Pulau Karang and two shore guns dug in on the sand.
export const GROUND_TARGETS = [
  { id: 'boat1', kind: 'boat', x: 2050, z: -640, heading: 160 },
  { id: 'boat2', kind: 'boat', x: 2180, z: -720, heading: 200 },
  { id: 'boat3', kind: 'boat', x: 1930, z: -560, heading: 120 },
  { id: 'gun1', kind: 'gun', x: 2000, z: -700, heading: 90 },
  { id: 'gun2', kind: 'gun', x: 2110, z: -790, heading: 270 },
];

// Raider spawn points: waves approach from the sea, at combat altitude.
export const RAIDER_SPAWNS = [
  { x: -1400, y: 190, z: -1600, heading: 135 },
  { x: 1800, y: 210, z: 1400, heading: 315 },
  { x: -1900, y: 170, z: 900, heading: 45 },
  { x: 1200, y: 230, z: -1900, heading: 160 },
  { x: -600, y: 200, z: 1900, heading: 350 },
  { x: 2000, y: 180, z: 300, heading: 260 },
];

// Intercept wave: raiders start far out (~2700–3100 m from Merpati Field)
// and come in as ONE wave from the east sea, spread laterally — the
// player scrambles, meets the wave head-on, and kills them in one furball
// instead of ping-ponging across the map.
export const INTERCEPT_SPAWNS = [
  { x: 3200, y: 200, z: -800, heading: 250 },
  { x: 3400, y: 210, z: 200, heading: 260 },
  { x: 3000, y: 180, z: 900, heading: 280 },
  { x: 3600, y: 220, z: -200, heading: 255 },
];

export const PALETTE = {
  skyTop: '#2f6fd0',
  skyMid: '#7fb2e8',
  skyHorizon: '#d8ecf7',
  seaDeep: '#0d5e8a',
  seaNear: '#2fa8a0',
  seaGlitter: '#bfe8ef',
  sand: '#e8d9a0',
  grass: '#5da244',
  jungle: '#2f7a33',
  rock: '#8a7f72',
  volcano: '#5d5348',
  runway: '#3c4148',
  runwayLine: '#f2f2e8',
  ringNext: '#ffb400',
  ringDone: '#37c978',
  ringTodo: '#e8e8e8',
  planeRed: '#d23c28',
  planeWhite: '#f4f1e8',
  planeDark: '#23272e',
};

// ---- helpers shared by physics, missions and the HUD ----

export function missionById(id) {
  return MISSIONS.find((m) => m.id === id) || MISSIONS[0];
}

export function runwayById(id) {
  return RUNWAYS.find((r) => r.id === id) || RUNWAYS[0];
}

// m/s -> knots, metres -> feet, for the instruments.
export function msToKnots(v) {
  return Math.round(v * 1.94384);
}
export function mToFeet(m) {
  return Math.round(m * 3.28084);
}

// Heading in degrees, 0 = north. Forward vector for a heading (radians)
// is (sin h, 0, -cos h) with north = -z, east = +x, so heading 0 points
// north (-z) and 90 points east (+x).
export function headingToVector(h) {
  return { x: Math.sin(h), z: -Math.cos(h) };
}
export function vectorToHeading(x, z) {
  return Math.atan2(x, -z);
}
export function degToRad(d) {
  return (d * Math.PI) / 180;
}
export function radToDeg(r) {
  return (r * 180) / Math.PI;
}
export function clamp(v, lo, hi) {
  return v < lo ? lo : v > hi ? hi : v;
}
export function lerp(a, b, t) {
  return a + (b - a) * t;
}
export function formatClock(seconds) {
  const s = Math.max(0, Math.ceil(seconds));
  const m = Math.floor(s / 60);
  const r = s % 60;
  return m + ':' + (r < 10 ? '0' : '') + r;
}
