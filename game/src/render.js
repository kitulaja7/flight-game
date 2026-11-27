// The renderer: a small software 3D engine on Canvas 2D. The terrain is a
// heightfield mesh drawn far-to-near with sun shading and haze; the plane
// is a baked 3D model (see plane-model.js) drawn through the same
// pipeline in chase view, or a dashboard in cockpit view.

import { CONFIG, PALETTE, clamp, lerp } from './config.js';
import { buildTerrainMesh, runwayPolys, ringFrame, ringRadius, terrainHeight } from './world.js';
import { mulberry32 } from './random.js';
import { PLANE_PALETTE, PLANE_VERTS, PLANE_FACES, PROP_VERTS, PROP_FACES, PROP_HUB, PROP_RADIUS } from './plane-model.js';

const FOV = 68; // degrees
const SUN = norm3(0.45, 0.75, 0.35);
const HORIZON = [216, 236, 247];

function norm3(x, y, z) {
  const l = Math.hypot(x, y, z) || 1;
  return [x / l, y / l, z / l];
}

function dot3(a, b) {
  return a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
}

function cross3(a, b) {
  return [
    a[1] * b[2] - a[2] * b[1],
    a[2] * b[0] - a[0] * b[2],
    a[0] * b[1] - a[1] * b[0],
  ];
}

// Fixed clouds, seeded so every run shows the same sky.
const CLOUDS = (() => {
  const rand = mulberry32(20261127);
  const out = [];
  for (let i = 0; i < 14; i++) {
    out.push({
      x: (rand() - 0.5) * 4200,
      y: 380 + rand() * 180,
      z: (rand() - 0.5) * 4200,
      s: 90 + rand() * 160,
      a: 0.5 + rand() * 0.35,
    });
  }
  return out;
})();

let terrainCache = null;
let runwayCache = null;

export function getTerrain() {
  if (!terrainCache) terrainCache = buildTerrainMesh();
  if (!runwayCache) runwayCache = runwayPolys();
  return { terrain: terrainCache, runway: runwayCache };
}

// ---- camera ----
export function makeCamera(plane, view, W, H) {
  const fwd = [Math.sin(plane.heading), 0, -Math.cos(plane.heading)];
  const upW = [0, 1, 0];
  let pos;
  let look;
  if (view === 'cockpit') {
    pos = [
      plane.x + fwd[0] * 1.4,
      plane.y + 1.1,
      plane.z + fwd[2] * 1.4,
    ];
    look = [
      plane.x + fwd[0] * 60,
      plane.y + Math.sin(plane.pitch) * 30,
      plane.z + fwd[2] * 60,
    ];
  } else {
    // chase: behind and above, looking past the plane
    pos = [
      plane.x - fwd[0] * 17,
      plane.y + 5.2,
      plane.z - fwd[2] * 17,
    ];
    look = [
      plane.x + fwd[0] * 30,
      plane.y - 1.5,
      plane.z + fwd[2] * 30,
    ];
  }
  let f = norm3(look[0] - pos[0], look[1] - pos[1], look[2] - pos[2]);
  let right = norm3(...cross3(f, upW));
  let up = cross3(right, f);
  // bank the horizon with the plane, half as much
  const roll = plane.roll * 0.5;
  const cr = Math.cos(roll);
  const sr = Math.sin(roll);
  const r2 = [
    right[0] * cr + up[0] * sr,
    right[1] * cr + up[1] * sr,
    right[2] * cr + up[2] * sr,
  ];
  const u2 = [
    up[0] * cr - right[0] * sr,
    up[1] * cr - right[1] * sr,
    up[2] * cr - right[2] * sr,
  ];
  const focal = (H / 2) / Math.tan(((FOV / 2) * Math.PI) / 180);
  return { pos, fwd: f, right: r2, up: u2, focal, W, H };
}

export function project(cam, p) {
  const dx = p[0] - cam.pos[0];
  const dy = p[1] - cam.pos[1];
  const dz = p[2] - cam.pos[2];
  const cz = dx * cam.fwd[0] + dy * cam.fwd[1] + dz * cam.fwd[2];
  if (cz < 0.6) return null;
  const cx = dx * cam.right[0] + dy * cam.right[1] + dz * cam.right[2];
  const cy = dx * cam.up[0] + dy * cam.up[1] + dz * cam.up[2];
  return {
    x: cam.W / 2 + (cx / cz) * cam.focal,
    y: cam.H / 2 - (cy / cz) * cam.focal,
    z: cz,
  };
}

function mixColor(c1, c2, t) {
  return [
    Math.round(lerp(c1[0], c2[0], t)),
    Math.round(lerp(c1[1], c2[1], t)),
    Math.round(lerp(c1[2], c2[2], t)),
  ];
}

// ---- sky, sun, clouds ----
function drawSky(ctx, cam, time) {
  const W = cam.W;
  const H = cam.H;
  const g = ctx.createLinearGradient(0, 0, 0, H);
  g.addColorStop(0, PALETTE.skyTop);
  g.addColorStop(0.45, PALETTE.skyMid);
  g.addColorStop(0.62, PALETTE.skyHorizon);
  g.addColorStop(1, '#9fc4dd');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, W, H);

  // sun: a bright disc with a soft glow, fixed in the world sky
  const sunDir = SUN;
  const sunPos = [
    cam.pos[0] + sunDir[0] * 3000,
    cam.pos[1] + sunDir[1] * 3000,
    cam.pos[2] + sunDir[2] * 3000,
  ];
  const s = project(cam, sunPos);
  if (s && s.z > 0) {
    const glow = ctx.createRadialGradient(s.x, s.y, 4, s.x, s.y, 150);
    glow.addColorStop(0, 'rgba(255,244,200,0.95)');
    glow.addColorStop(0.25, 'rgba(255,236,170,0.55)');
    glow.addColorStop(1, 'rgba(255,236,170,0)');
    ctx.fillStyle = glow;
    ctx.fillRect(s.x - 150, s.y - 150, 300, 300);
    ctx.fillStyle = '#fff6cf';
    ctx.beginPath();
    ctx.arc(s.x, s.y, 26, 0, Math.PI * 2);
    ctx.fill();
  }

  // clouds, drifting slowly with time
  for (const c of CLOUDS) {
    const drift = time * 2.5;
    const p = project(cam, [c.x + drift, c.y, c.z]);
    if (!p || p.z < 0) continue;
    const scale = cam.focal / p.z;
    const w = c.s * scale;
    if (w < 4 || p.x < -w || p.x > W + w || p.y < -40 || p.y > H * 0.7) continue;
    ctx.fillStyle = `rgba(255,255,255,${c.a})`;
    ctx.beginPath();
    ctx.ellipse(p.x, p.y, w, w * 0.32, 0, 0, Math.PI * 2);
    ctx.ellipse(p.x - w * 0.5, p.y + w * 0.08, w * 0.6, w * 0.24, 0, 0, Math.PI * 2);
    ctx.ellipse(p.x + w * 0.55, p.y + w * 0.06, w * 0.55, w * 0.22, 0, 0, Math.PI * 2);
    ctx.fill();
  }
}

// ---- terrain ----
function toCamSpace(cam, p) {
  const dx = p[0] - cam.pos[0];
  const dy = p[1] - cam.pos[1];
  const dz = p[2] - cam.pos[2];
  return {
    x: dx * cam.right[0] + dy * cam.right[1] + dz * cam.right[2],
    y: dx * cam.up[0] + dy * cam.up[1] + dz * cam.up[2],
    z: dx * cam.fwd[0] + dy * cam.fwd[1] + dz * cam.fwd[2],
  };
}

function toScreen(cam, c) {
  return {
    x: cam.W / 2 + (c.x / c.z) * cam.focal,
    y: cam.H / 2 - (c.y / c.z) * cam.focal,
    z: c.z,
  };
}

// Clip a camera-space polygon against the near plane (z >= NEAR).
// Without this, any triangle with one vertex behind the camera is dropped
// whole and the bottom of the frame shows bare sky.
const NEAR = 0.6;
function clipNear(poly) {
  const out = [];
  for (let i = 0; i < poly.length; i++) {
    const a = poly[i];
    const b = poly[(i + 1) % poly.length];
    const aIn = a.z >= NEAR;
    const bIn = b.z >= NEAR;
    if (aIn) out.push(a);
    if (aIn !== bIn) {
      const t = (NEAR - a.z) / (b.z - a.z);
      out.push({ x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t, z: NEAR });
    }
  }
  return out;
}

function drawTerrain(ctx, cam) {
  const { terrain, runway } = getTerrain();
  const items = [];
  const pushTri = (t, flat) => {
    const clipped = clipNear([toCamSpace(cam, t.a), toCamSpace(cam, t.b), toCamSpace(cam, t.c)]);
    if (clipped.length < 3) return;
    const pts = clipped.map((c) => toScreen(cam, c));
    const depth = clipped.reduce((s, c) => s + c.z, 0) / clipped.length;
    items.push({ pts, aw: t.a, bw: t.b, cw: t.c, col: t.col, depth, sea: t.col[1] === 94, flat });
  };
  for (const t of terrain) pushTri(t, false);
  for (const t of runway) pushTri(t, true);
  items.sort((a, b) => b.depth - a.depth);
  for (const it of items) {
    let col = it.col;
    if (!it.flat) {
      // sun shading from the face normal (world space)
      const e1 = [it.bw[0] - it.aw[0], it.bw[1] - it.aw[1], it.bw[2] - it.aw[2]];
      const e2 = [it.cw[0] - it.aw[0], it.cw[1] - it.aw[1], it.cw[2] - it.aw[2]];
      const n = norm3(...cross3(e1, e2));
      const shade = it.sea ? 0.92 : 0.74 + 0.26 * Math.max(0, dot3(n, SUN));
      col = [col[0] * shade, col[1] * shade, col[2] * shade];
      // haze with distance
      const haze = clamp(it.depth / CONFIG.fogDistance, 0, 0.72);
      col = mixColor(col, HORIZON, haze);
    }
    ctx.fillStyle = `rgb(${col[0]},${col[1]},${col[2]})`;
    ctx.beginPath();
    ctx.moveTo(it.pts[0].x, it.pts[0].y);
    for (let i = 1; i < it.pts.length; i++) ctx.lineTo(it.pts[i].x, it.pts[i].y);
    ctx.closePath();
    ctx.fill();
  }
}

// ---- rings, drop zone, shadow ----
function occluded(cam, target) {
  // Is the straight line camera -> target blocked by terrain?
  for (let i = 1; i < 12; i++) {
    const t = i / 12;
    const x = lerp(cam.pos[0], target[0], t);
    const y = lerp(cam.pos[1], target[1], t);
    const z = lerp(cam.pos[2], target[2], t);
    if (terrainHeight(x, z) > y + 2) return true;
  }
  return false;
}

export function drawRings(ctx, cam, rings, nextIndex) {
  for (let i = 0; i < rings.length; i++) {
    const frame = ringFrame(i);
    const c = frame.center;
    if (occluded(cam, [c.x, c.y, c.z])) continue;
    const pts = [];
    const R = ringRadius();
    for (let k = 0; k <= 24; k++) {
      const a = (k / 24) * Math.PI * 2;
      const px = c.x + frame.right.x * Math.cos(a) * R;
      const py = c.y + Math.sin(a) * R;
      const pz = c.z + frame.right.z * Math.cos(a) * R;
      const p = project(cam, [px, py, pz]);
      if (!p) {
        pts.length = 0;
        break;
      }
      pts.push(p);
    }
    if (pts.length < 8) continue;
    const done = i < nextIndex;
    const next = i === nextIndex;
    ctx.save();
    if (next) {
      ctx.shadowColor = PALETTE.ringNext;
      ctx.shadowBlur = 18;
    }
    ctx.strokeStyle = done
      ? PALETTE.ringDone
      : next
        ? PALETTE.ringNext
        : 'rgba(240,240,240,0.85)';
    ctx.lineWidth = next ? 7 : 5;
    ctx.lineJoin = 'round';
    ctx.beginPath();
    ctx.moveTo(pts[0].x, pts[0].y);
    for (const p of pts) ctx.lineTo(p.x, p.y);
    ctx.closePath();
    ctx.stroke();
    ctx.restore();
    if (next) {
      const cp = project(cam, [c.x, c.y, c.z]);
      if (cp) {
        ctx.fillStyle = '#1c2430';
        ctx.font = 'bold 15px system-ui, sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText('NEXT', cp.x, cp.y - 34);
      }
    }
  }
}

export function drawDropZone(ctx, cam, zone) {
  const pts = [];
  for (let k = 0; k <= 28; k++) {
    const a = (k / 28) * Math.PI * 2;
    const px = zone.x + Math.cos(a) * zone.radius;
    const pz = zone.z + Math.sin(a) * zone.radius;
    const p = project(cam, [px, terrainHeight(px, pz) + 1.2, pz]);
    if (!p) return;
    pts.push(p);
  }
  ctx.save();
  ctx.strokeStyle = '#ffd23e';
  ctx.lineWidth = 4;
  ctx.setLineDash([14, 10]);
  ctx.beginPath();
  ctx.moveTo(pts[0].x, pts[0].y);
  for (const p of pts) ctx.lineTo(p.x, p.y);
  ctx.closePath();
  ctx.stroke();
  ctx.setLineDash([]);
  ctx.restore();
}

function drawShadow(ctx, cam, plane) {
  if (plane.onGround) return;
  const g = terrainHeight(plane.x, plane.z);
  const alt = plane.y - g;
  if (alt > 260) return;
  const p = project(cam, [plane.x, g + 0.8, plane.z]);
  if (!p) return;
  const scale = cam.focal / p.z;
  const w = Math.max(6, 26 * scale * (1 - alt / 300));
  ctx.fillStyle = `rgba(10,20,30,${0.28 * (1 - alt / 300)})`;
  ctx.beginPath();
  ctx.ellipse(p.x, p.y, w, w * 0.32, 0, 0, Math.PI * 2);
  ctx.fill();
}

// ---- the plane (chase view): a real 3D model ----
// The baked "Floatplane" model (vinish.dev, CC BY 4.0, recoloured to the
// red-white PK-MRP livery) is transformed through the same software-3D
// pipeline as the terrain: yaw/pitch/roll from the flight model, sun
// shading from the face normals, backface culling, depth-sorted
// triangles. The propeller spins around its hub; a soft blur disc sells
// the motion at speed. Model space: metres, nose +Z, up +Y, left wing +X,
// origin at the floats' keel (y = 0 on the ground).
function mat3Mul(a, b) {
  const o = new Array(9);
  for (let r = 0; r < 3; r++) {
    for (let c = 0; c < 3; c++) {
      o[r * 3 + c] = a[r * 3] * b[c] + a[r * 3 + 1] * b[3 + c] + a[r * 3 + 2] * b[6 + c];
    }
  }
  return o;
}

function mat3Vec(m, x, y, z) {
  return [
    m[0] * x + m[1] * y + m[2] * z,
    m[3] * x + m[4] * y + m[5] * z,
    m[6] * x + m[7] * y + m[8] * z,
  ];
}

function rotX(a) {
  const c = Math.cos(a);
  const s = Math.sin(a);
  return [1, 0, 0, 0, c, -s, 0, s, c];
}

function rotY(a) {
  const c = Math.cos(a);
  const s = Math.sin(a);
  return [c, 0, s, 0, 1, 0, -s, 0, c];
}

function rotZ(a) {
  const c = Math.cos(a);
  const s = Math.sin(a);
  return [c, -s, 0, s, c, 0, 0, 0, 1];
}

function drawPlaneModel(ctx, cam, plane, time) {
  // the model's origin (floats' keel) sits 1.6 m below the plane's
  // reference point, so the floats touch the ground when onGround
  const ox = plane.x;
  const oy = plane.y - 1.6;
  const oz = plane.z;
  // yaw: model nose +Z must point along the flight forward vector
  // (sin h, 0, -cos h); pitch: nose up for positive pitch; roll: positive
  // roll banks left (left wing +X goes down)
  const R = mat3Mul(
    rotY(Math.PI - plane.heading),
    mat3Mul(rotX(-plane.pitch), rotZ(-plane.roll)),
  );
  const spin = plane.throttle > 0.05 ? 8 + plane.throttle * 30 : 0.6;
  const th = time * spin;
  const ct = Math.cos(th);
  const st = Math.sin(th);
  const hx = PROP_HUB[0];
  const hy = PROP_HUB[1];

  const items = [];
  const drawGroup = (verts, faces, isProp) => {
    for (const g of faces) {
      const baseCol = PLANE_PALETTE[g.c];
      const f = g.f;
      for (let i = 0; i < f.length; i += 3) {
        const w = [];
        let mx = 0;
        let my = 0;
        for (let k = 0; k < 3; k++) {
          let x = verts[f[i + k] * 3];
          let y = verts[f[i + k] * 3 + 1];
          const z = verts[f[i + k] * 3 + 2];
          mx += x;
          my += y;
          if (isProp) {
            // spin around the hub axis (+Z through PROP_HUB), model space
            const dx = x - hx;
            const dy = y - hy;
            x = hx + dx * ct - dy * st;
            y = hy + dx * st + dy * ct;
          }
          const r = mat3Vec(R, x, y, z);
          w.push([ox + r[0], oy + r[1], oz + r[2]]);
        }
        // livery: the outboard wing panels are red, the rest of the white
        // skin stays white (red wings + white fuselage + red belly stripe)
        let col = baseCol;
        if (!isProp && g.c === 0 && Math.abs(mx / 3) > 0.8 && my / 3 > 2.95) {
          col = PLANE_PALETTE[1];
        }
        // face normal, world space (sun shading + backface culling)
        const e1 = [w[1][0] - w[0][0], w[1][1] - w[0][1], w[1][2] - w[0][2]];
        const e2 = [w[2][0] - w[0][0], w[2][1] - w[0][1], w[2][2] - w[0][2]];
        const n = norm3(...cross3(e1, e2));
        // front faces point toward the camera: normal against view dir
        if (n[0] * cam.fwd[0] + n[1] * cam.fwd[1] + n[2] * cam.fwd[2] >= 0) continue;
        const p0 = project(cam, w[0]);
        const p1 = project(cam, w[1]);
        const p2 = project(cam, w[2]);
        if (!p0 || !p1 || !p2) continue;
        const depth = (p0.z + p1.z + p2.z) / 3;
        const lit = Math.max(0, dot3(n, SUN));
        const shade = 0.52 + 0.48 * lit;
        items.push({
          p0,
          p1,
          p2,
          depth,
          col: [col[0] * shade, col[1] * shade, col[2] * shade],
        });
      }
    }
  };
  drawGroup(PLANE_VERTS, PLANE_FACES, false);
  drawGroup(PROP_VERTS, PROP_FACES, true);
  items.sort((a, b) => b.depth - a.depth);
  for (const it of items) {
    ctx.fillStyle = `rgb(${it.col[0] | 0},${it.col[1] | 0},${it.col[2] | 0})`;
    ctx.beginPath();
    ctx.moveTo(it.p0.x, it.p0.y);
    ctx.lineTo(it.p1.x, it.p1.y);
    ctx.lineTo(it.p2.x, it.p2.y);
    ctx.closePath();
    ctx.fill();
  }

  // prop blur disc: a soft translucent disc at the hub, seen from behind
  const hubW = mat3Vec(R, PROP_HUB[0], PROP_HUB[1], PROP_HUB[2]);
  const hp = project(cam, [ox + hubW[0], oy + hubW[1], oz + hubW[2]]);
  if (hp) {
    const r = (PROP_RADIUS * cam.focal) / hp.z;
    ctx.fillStyle = 'rgba(225,230,235,0.2)';
    ctx.beginPath();
    ctx.ellipse(hp.x, hp.y, r, r, 0, 0, Math.PI * 2);
    ctx.fill();
  }
}

// ---- cockpit view: dashboard with live gauges ----
function drawCockpit(ctx, cam, plane, time) {
  const W = cam.W;
  const H = cam.H;
  const panelH = 178;
  // panel
  const g = ctx.createLinearGradient(0, H - panelH, 0, H);
  g.addColorStop(0, '#23272e');
  g.addColorStop(1, '#101216');
  ctx.fillStyle = g;
  ctx.fillRect(0, H - panelH, W, panelH);
  ctx.fillStyle = '#39404a';
  ctx.fillRect(0, H - panelH, W, 4);

  const cy = H - panelH / 2 + 8;
  // attitude indicator (artificial horizon)
  drawAttitude(ctx, W * 0.5, cy, 62, plane);
  // airspeed dial
  drawDial(ctx, W * 0.5 - 150, cy, 52, plane.speed * 1.94384, 0, 140, 'KT');
  // altimeter dial
  drawDial(ctx, W * 0.5 + 150, cy, 52, plane.y * 3.28084, 0, 3000, 'FT');
  // (fuel, throttle and hull live on the DOM HUD at the right; the panel
  // does not repeat them)
  // heading tape
  ctx.fillStyle = '#dfe6ec';
  ctx.font = 'bold 20px system-ui, sans-serif';
  ctx.textAlign = 'center';
  const hdg = Math.round(((plane.heading * 180) / Math.PI % 360 + 360) % 360);
  ctx.fillText(String(hdg).padStart(3, '0') + '°', W * 0.5, H - panelH + 26);
  // yoke
  ctx.strokeStyle = '#4a515c';
  ctx.lineWidth = 7;
  ctx.beginPath();
  ctx.arc(W * 0.5, H + 26, 74, Math.PI * 1.15, Math.PI * 1.85);
  ctx.stroke();
}

function drawAttitude(ctx, x, y, r, plane) {
  ctx.save();
  ctx.beginPath();
  ctx.arc(x, y, r, 0, Math.PI * 2);
  ctx.clip();
  ctx.translate(x, y);
  ctx.rotate(-plane.roll);
  const dy = Math.tan(plane.pitch) * r * 1.6;
  ctx.fillStyle = '#3f8fd2';
  ctx.fillRect(-r * 2, -r * 2 + dy, r * 4, r * 2);
  ctx.fillStyle = '#8a6b46';
  ctx.fillRect(-r * 2, dy, r * 4, r * 2);
  ctx.fillStyle = '#f2f2e8';
  ctx.fillRect(-r * 2, dy - 2, r * 4, 4);
  ctx.restore();
  ctx.strokeStyle = '#dfe6ec';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.arc(x, y, r, 0, Math.PI * 2);
  ctx.stroke();
  // fixed wings marker
  ctx.strokeStyle = '#ffb400';
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.moveTo(x - r - 6, y);
  ctx.lineTo(x - 12, y);
  ctx.moveTo(x + 12, y);
  ctx.lineTo(x + r + 6, y);
  ctx.stroke();
}

function drawDial(ctx, x, y, r, value, min, max, label) {
  ctx.fillStyle = '#14171c';
  ctx.beginPath();
  ctx.arc(x, y, r, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = '#5a636e';
  ctx.lineWidth = 2;
  ctx.stroke();
  const frac = clamp((value - min) / (max - min), 0, 1);
  const ang = -Math.PI * 0.75 + frac * Math.PI * 1.5;
  ctx.strokeStyle = '#ffb400';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(x, y);
  ctx.lineTo(x + Math.cos(ang) * (r - 8), y + Math.sin(ang) * (r - 8));
  ctx.stroke();
  ctx.fillStyle = '#dfe6ec';
  ctx.font = 'bold 15px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(Math.round(value).toString(), x, y + r - 12);
  ctx.font = '10px system-ui, sans-serif';
  ctx.fillStyle = '#8a939e';
  ctx.fillText(label, x, y - r + 16);
}

function drawBarGauge(ctx, x, y, w, h, frac, color, label) {
  ctx.fillStyle = '#14171c';
  ctx.fillRect(x, y, w, h);
  ctx.fillStyle = color;
  ctx.fillRect(x, y, w * clamp(frac, 0, 1), h);
  ctx.fillStyle = '#8a939e';
  ctx.font = '10px system-ui, sans-serif';
  ctx.textAlign = 'left';
  ctx.fillText(label, x, y - 5);
}

// ---- main entry ----
export function renderScene(ctx, W, H, state) {
  const { plane, view, time, mission } = state;
  const cam = makeCamera(plane, view, W, H);
  drawSky(ctx, cam, time);
  drawTerrain(ctx, cam);
  if (mission) {
    if (mission.id === 'rings') {
      drawRings(ctx, cam, mission.rings, mission.nextRing);
    }
    if (mission.id === 'cargo' && !mission.dropped) {
      drawDropZone(ctx, cam, mission.dropZone);
    }
  }
  drawShadow(ctx, cam, plane);
  if (view === 'chase') {
    drawPlaneModel(ctx, cam, plane, time);
  } else {
    drawCockpit(ctx, cam, plane, time);
  }
  return cam;
}
