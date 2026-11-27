// The archipelago: a heightfield of sea plus island bumps, a terrain mesh
// the renderer draws, and the runway / ring geometry the missions use.

import { CONFIG, ISLANDS, RUNWAYS, RING_COURSE, DROP_ZONE } from './config.js';
import { makeFractalNoise } from './random.js';

const detail = makeFractalNoise(1337, 3);

// Runway elevations are fixed per strip; the terrain is flattened to them.
const RUNWAY_ELEV = { home: 18, karang: 14 };

function islandHeight(x, z) {
  let h = 0;
  for (const isl of ISLANDS) {
    const dx = x - isl.x;
    const dz = z - isl.z;
    const d = Math.sqrt(dx * dx + dz * dz);
    if (d > isl.radius * 1.6) continue;
    const t = d / isl.radius;
    if (isl.kind === 'volcano') {
      // steep cone
      h += isl.height * Math.pow(Math.max(0, 1 - t), 1.25);
    } else {
      // smooth dome, nearly sea level at the rim
      h += isl.height * Math.exp(-t * t * 3.0);
    }
  }
  return h;
}

// Distance from a point to a runway's centre line (along its heading).
function runwayLocal(rw, x, z) {
  const h = (rw.heading * Math.PI) / 180;
  const fx = Math.sin(h);
  const fz = -Math.cos(h);
  const dx = x - rw.x;
  const dz = z - rw.z;
  return {
    along: dx * fx + dz * fz, // metres along the strip, + = heading dir
    across: dx * -fz + dz * fx, // metres across the strip
  };
}

function runwayFlatten(x, z) {
  // Returns {elev, weight} — weight 1 inside the strip, fading to 0
  // 45 m outside it. The strip is flattened to its fixed elevation.
  let best = null;
  for (const rw of RUNWAYS) {
    const loc = runwayLocal(rw, x, z);
    const halfL = rw.length / 2 + 45;
    const halfW = rw.width / 2 + 45;
    if (Math.abs(loc.along) > halfL || Math.abs(loc.across) > halfW) continue;
    const edge =
      Math.min(
        (halfL - Math.abs(loc.along)) / 45,
        (halfW - Math.abs(loc.across)) / 45,
        1,
      );
    const w = Math.max(0, Math.min(1, edge));
    const elev = RUNWAY_ELEV[rw.id] ?? 20;
    if (!best || w > best.weight) best = { elev, weight: w };
  }
  return best;
}

export function terrainHeight(x, z) {
  const base = islandHeight(x, z);
  // gentle roughness on land only
  const rough = base > 1 ? detail(x / 700, z / 700) * 5 * Math.min(1, base / 40) : 0;
  let h = base + rough;
  const flat = runwayFlatten(x, z);
  if (flat) h = h * (1 - flat.weight) + flat.elev * flat.weight;
  return Math.max(0, h);
}

export function runwayElevation(id) {
  return RUNWAY_ELEV[id] ?? 20;
}

// Colour for a terrain point: sand at the shore, grass, jungle, rock and
// dark volcanic stone at the top. Returns [r, g, b] 0..255.
export function terrainColor(x, z, h) {
  if (h <= 0.6) return [13, 94, 138]; // sea
  if (h <= 3) return [232, 217, 160]; // sand
  const n = detail(x / 260, z / 260) * 0.5 + 0.5; // 0..1 variation
  if (h <= 42) {
    // grass, varied
    return [88 + n * 30, 158 + n * 26, 66 + n * 18];
  }
  if (h <= 120) {
    // jungle
    return [42 + n * 18, 118 + n * 22, 48 + n * 14];
  }
  if (h <= 200) {
    // rock
    return [138 + n * 20, 127 + n * 18, 114 + n * 16];
  }
  // volcano top
  return [93 + n * 16, 83 + n * 14, 72 + n * 12];
}

// ---- terrain mesh ----
// A grid of quads over the world, each split into two triangles. Colours
// are baked per triangle; shading by the sun is added at draw time.

export function buildTerrainMesh() {
  const size = CONFIG.worldSize;
  const cell = CONFIG.meshCell;
  const n = Math.round(size / cell); // cells per side
  const half = size / 2;
  const tris = [];
  // heights on the (n+1)x(n+1) vertex grid
  const H = new Float32Array((n + 1) * (n + 1));
  for (let j = 0; j <= n; j++) {
    for (let i = 0; i <= n; i++) {
      const x = -half + i * cell;
      const z = -half + j * cell;
      H[j * (n + 1) + i] = terrainHeight(x, z);
    }
  }
  for (let j = 0; j < n; j++) {
    for (let i = 0; i < n; i++) {
      const x0 = -half + i * cell;
      const z0 = -half + j * cell;
      const x1 = x0 + cell;
      const z1 = z0 + cell;
      const h00 = H[j * (n + 1) + i];
      const h10 = H[j * (n + 1) + i + 1];
      const h01 = H[(j + 1) * (n + 1) + i];
      const h11 = H[(j + 1) * (n + 1) + i + 1];
      const cx = x0 + cell / 2;
      const cz = z0 + cell / 2;
      const hm = (h00 + h10 + h01 + h11) / 4;
      const col = terrainColor(cx, cz, hm);
      tris.push(
        { a: [x0, h00, z0], b: [x1, h10, z0], c: [x1, h11, z1], col },
        { a: [x0, h00, z0], b: [x1, h11, z1], c: [x0, h01, z1], col },
      );
    }
  }
  return tris;
}

// ---- runway geometry ----
// Returns flat quads (as triangles) for the strip surface, its centre
// dashes and threshold bars, slightly above the terrain so they never
// z-fight with it.

export function runwayPolys() {
  const out = [];
  for (const rw of RUNWAYS) {
    const h = (rw.heading * Math.PI) / 180;
    const fx = Math.sin(h);
    const fz = -Math.cos(h);
    const rx = -fz; // right vector across the strip
    const rz = fx;
    const elev = runwayElevation(rw.id) + 0.4;
    const L = rw.length / 2;
    const W = rw.width / 2;
    const corner = (a, c) => [
      rw.x + fx * a + rx * c,
      elev,
      rw.z + fz * a + rz * c,
    ];
    const dark = rw.surface === 'dirt' ? [168, 132, 92] : [60, 65, 72];
    out.push(
      { a: corner(-L, -W), b: corner(L, -W), c: corner(L, W), col: dark },
      { a: corner(-L, -W), b: corner(L, W), c: corner(-L, W), col: dark },
    );
    // centre dashes
    const dashCol = [242, 242, 232];
    for (let d = -L + 18; d < L - 10; d += 32) {
      const a0 = d;
      const a1 = Math.min(d + 16, L - 8);
      out.push(
        { a: corner(a0, -1.1), b: corner(a1, -1.1), c: corner(a1, 1.1), col: dashCol },
        { a: corner(a0, -1.1), b: corner(a1, 1.1), c: corner(a0, 1.1), col: dashCol },
      );
    }
    // threshold bars at both ends
    for (const end of [-1, 1]) {
      const a0 = end * L - (end > 0 ? 10 : 0);
      const a1 = a0 + 10;
      out.push(
        { a: corner(a0, -W + 2), b: corner(a1, -W + 2), c: corner(a1, W - 2), col: dashCol },
        { a: corner(a0, -W + 2), b: corner(a1, W - 2), c: corner(a0, W - 2), col: dashCol },
      );
    }
  }
  return out;
}

// ---- rings ----
// Ring i is a vertical circle; its plane faces the course direction
// (from the previous ring to the next one).
export function ringFrame(i) {
  const cur = RING_COURSE[i];
  const prev = RING_COURSE[Math.max(0, i - 1)];
  const next = RING_COURSE[Math.min(RING_COURSE.length - 1, i + 1)];
  let dx = next.x - prev.x;
  let dz = next.z - prev.z;
  const len = Math.hypot(dx, dz) || 1;
  dx /= len;
  dz /= len;
  // in-plane right vector (horizontal), up is world up
  return { center: cur, right: { x: dz, z: -dx }, up: { x: 0, y: 1, z: 0 } };
}

export function ringRadius() {
  return 26;
}

// Is the plane's position inside ring i (within its radius, near its plane)?
export function insideRing(i, px, py, pz) {
  const cur = RING_COURSE[i];
  const frame = ringFrame(i);
  const dx = px - cur.x;
  const dy = py - cur.y;
  const dz = pz - cur.z;
  // distance along the course direction (the ring plane's normal)
  const nx = -frame.right.z;
  const nz = frame.right.x;
  const distAlong = dx * nx + dz * nz;
  if (Math.abs(distAlong) > 14) return false;
  // radial distance from the ring centre in the ring plane
  const radial = Math.sqrt(
    Math.pow(dx * frame.right.x + dz * frame.right.z, 2) + dy * dy,
  );
  return radial < ringRadius() - 2;
}

export function dropZone() {
  return DROP_ZONE;
}

// Is (x,z) over a runway strip, and how far along / across it?
export function runwayAt(x, z) {
  for (const rw of RUNWAYS) {
    const h = (rw.heading * Math.PI) / 180;
    const fx = Math.sin(h);
    const fz = -Math.cos(h);
    const dx = x - rw.x;
    const dz = z - rw.z;
    const along = dx * fx + dz * fz;
    const across = dx * -fz + dz * fx;
    if (Math.abs(along) <= rw.length / 2 && Math.abs(across) <= rw.width / 2) {
      return { runway: rw, along, across };
    }
  }
  return null;
}
