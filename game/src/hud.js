// The HUD: DOM instruments (altitude, speed, heading, throttle, fuel,
// damage), a compass tape, a minimap and the message banner. The 3D canvas
// draws the world; this file draws everything the pilot reads.

import { CONFIG, msToKnots, mToFeet, formatClock, clamp, radToDeg } from './config.js';
import { terrainHeight } from './world.js';

let els = null;
let bannerTimer = 0;
let bannerText = '';

export function initHUD(doc) {
  els = {
    missionName: doc.getElementById('hud-mission'),
    objective: doc.getElementById('hud-objective'),
    clock: doc.getElementById('hud-clock'),
    score: doc.getElementById('hud-score'),
    alt: doc.getElementById('hud-alt'),
    vsi: doc.getElementById('hud-vsi'),
    agl: doc.getElementById('hud-agl'),
    spd: doc.getElementById('hud-spd'),
    hdg: doc.getElementById('hud-hdg'),
    thr: doc.getElementById('hud-thr'),
    gForce: doc.getElementById('hud-g'),
    rpm: doc.getElementById('hud-rpm'),
    aoa: doc.getElementById('hud-aoa'),
    thrFill: doc.getElementById('hud-thr-fill'),
    fuelFill: doc.getElementById('hud-fuel-fill'),
    fuelText: doc.getElementById('hud-fuel-text'),
    dmgFill: doc.getElementById('hud-dmg-fill'),
    dmgText: doc.getElementById('hud-dmg-text'),
    heatFill: doc.getElementById('hud-heat-fill'),
    heatText: doc.getElementById('hud-heat-text'),
    overheat: doc.getElementById('hud-overheat'),
    banner: doc.getElementById('hud-banner'),
    bannerSub: doc.getElementById('hud-banner-sub'),
    compass: doc.getElementById('hud-compass'),
    minimap: doc.getElementById('hud-minimap'),
    stall: doc.getElementById('hud-stall'),
    fuelWarn: doc.getElementById('hud-fuelwarn'),
  };
  return els;
}

export function showBanner(text, sub, seconds) {
  bannerText = text;
  bannerTimer = seconds || 2.5;
  if (!els) return;
  els.banner.textContent = text;
  els.bannerSub.textContent = sub || '';
  els.banner.parentElement.classList.add('show');
}

export function updateHUD(state, dt) {
  if (!els) return;
  const { plane, mission } = state;
  els.missionName.textContent = mission.name + ' — ' + mission.title;
  els.objective.textContent = state.progressText || '';
  els.clock.textContent = formatClock(mission.timeLeft);
  els.clock.classList.toggle('urgent', mission.timeLeft < 30);
  els.score.textContent = 'SCORE ' + mission.score;
  els.alt.textContent = mToFeet(plane.y).toLocaleString('en-US');
  // vertical speed, signed, in feet per minute (1 m/s = 196.85 ft/min)
  const vsFpm = Math.round(plane.verticalSpeed * 196.85);
  if (els.vsi) els.vsi.textContent = (vsFpm >= 0 ? '+' : '') + vsFpm.toLocaleString('en-US');
  // radar altitude: height above the terrain below, not above sea level
  const aglFt = Math.round((plane.y - terrainHeight(plane.x, plane.z)) * 3.28084);
  if (els.agl) els.agl.textContent = aglFt.toLocaleString('en-US');
  els.spd.textContent = msToKnots(plane.speed);
  const hdg = Math.round((((plane.heading * 180) / Math.PI) % 360 + 360) % 360);
  els.hdg.textContent = String(hdg).padStart(3, '0') + '°';
  els.thr.textContent = Math.round(plane.throttle * 100) + '%';
  els.thrFill.style.width = plane.throttle * 100 + '%';
  // G-force: the load factor of a coordinated turn, 1/cos(bank) — an
  // arcade readout, it follows the bank and nothing else
  if (els.gForce) els.gForce.textContent = (1 / Math.max(Math.cos(plane.roll), 0.45)).toFixed(1);
  // RPM: a throttle-derived engine readout (cosmetic — this floatplane
  // has no engine simulation behind it, and the gauge does not pretend
  // otherwise); throttle % already carries the same information
  if (els.rpm) els.rpm.textContent = 'RPM ' + Math.round(600 + 1900 * plane.throttle).toLocaleString('en-US');
  // angle of attack: pitch minus the flight-path angle, in degrees.
  // The stall warning already exists; the number says how close it is.
  if (els.aoa) {
    const horiz = Math.max(plane.speed * Math.cos(plane.pitch), 0.1);
    const fpa = Math.atan2(plane.verticalSpeed, horiz);
    const aoaDeg = radToDeg(plane.pitch - fpa);
    els.aoa.textContent = 'AoA ' + aoaDeg.toFixed(0) + '°';
    els.aoa.classList.toggle('hot', aoaDeg > 12);
  }
  els.fuelFill.style.width = plane.fuel + '%';
  els.fuelText.textContent = Math.round(plane.fuel) + '%';
  els.fuelFill.classList.toggle('low', plane.fuel < 25);
  els.dmgFill.style.width = plane.damage + '%';
  els.dmgText.textContent = Math.round(plane.damage) + '%';
  els.dmgFill.classList.toggle('bad', plane.damage > 50);

  // cannon heat: the guns lock out while overheated
  const combat = mission.combat;
  if (combat && els.heatFill) {
    els.heatFill.style.width = combat.heat + '%';
    els.heatText.textContent =
      combat.overheatTimer > 0 ? 'OVERHEAT!' : Math.round(combat.heat) + '%';
    els.heatFill.classList.toggle('hot', combat.overheatTimer > 0 || combat.heat > 80);
    els.overheat.classList.toggle('show', combat.overheatTimer > 0);
  }

  // stall + fuel warnings
  const stalled = !plane.onGround && plane.speed < CONFIG.stallSpeed;
  els.stall.classList.toggle('show', stalled);
  els.fuelWarn.classList.toggle('show', plane.fuel < 20 && plane.fuel > 0);

  if (bannerTimer > 0) {
    bannerTimer -= dt;
    if (bannerTimer <= 0) els.banner.parentElement.classList.remove('show');
  }

  drawCompass(els.compass, plane.heading);
  drawMinimap(els.minimap, state);
}

// ---- compass tape ----
function drawCompass(canvas, heading) {
  const ctx = canvas.getContext('2d');
  const W = canvas.width;
  const H = canvas.height;
  ctx.clearRect(0, 0, W, H);
  ctx.fillStyle = 'rgba(12,18,26,0.72)';
  ctx.fillRect(0, 0, W, H);
  const hdgDeg = ((heading * 180) / Math.PI % 360 + 360) % 360;
  const pxPerDeg = W / 120; // 120 degrees visible
  ctx.font = 'bold 13px system-ui, sans-serif';
  ctx.textAlign = 'center';
  const labels = { 0: 'N', 45: 'NE', 90: 'E', 135: 'SE', 180: 'S', 225: 'SW', 270: 'W', 315: 'NW' };
  for (let d = -60; d <= 60; d += 5) {
    const deg = Math.round((hdgDeg + d + 360) % 360);
    const x = W / 2 + d * pxPerDeg;
    const major = deg % 45 === 0;
    const mid = deg % 15 === 0;
    ctx.strokeStyle = major ? '#f2f2e8' : '#7d8894';
    ctx.lineWidth = major ? 2 : 1;
    ctx.beginPath();
    ctx.moveTo(x, H - 8);
    ctx.lineTo(x, H - (major ? 22 : mid ? 16 : 12));
    ctx.stroke();
    if (major) {
      ctx.fillStyle = '#f2f2e8';
      ctx.fillText(labels[deg] || String(deg).padStart(3, '0'), x, 18);
    }
  }
  // centre caret
  ctx.fillStyle = '#ffb400';
  ctx.beginPath();
  ctx.moveTo(W / 2 - 7, 0);
  ctx.lineTo(W / 2 + 7, 0);
  ctx.lineTo(W / 2, 9);
  ctx.closePath();
  ctx.fill();
}

// ---- minimap ----
function drawMinimap(canvas, state) {
  const ctx = canvas.getContext('2d');
  const W = canvas.width;
  const H = canvas.height;
  const { plane, mission } = state;
  const scale = W / (CONFIG.worldSize + 400);
  const toX = (x) => W / 2 + x * scale;
  const toY = (z) => H / 2 + z * scale;
  ctx.clearRect(0, 0, W, H);
  // sea
  ctx.fillStyle = '#0d5e8a';
  ctx.fillRect(0, 0, W, H);
  // islands (sampled heightfield, coarse)
  const step = 120;
  for (let z = -2200; z <= 2200; z += step) {
    for (let x = -2200; x <= 2200; x += step) {
      const h = terrainHeight(x, z);
      if (h <= 0.6) continue;
      ctx.fillStyle = h > 120 ? '#8a7f72' : h > 42 ? '#2f7a33' : '#5da244';
      ctx.fillRect(toX(x) - 2, toY(z) - 2, 5, 5);
    }
  }
  // runways
  ctx.fillStyle = '#e8e8e8';
  for (const rw of state.runways) {
    const h = (rw.heading * Math.PI) / 180;
    const fx = Math.sin(h);
    const fz = -Math.cos(h);
    const x0 = rw.x - fx * rw.length / 2;
    const z0 = rw.z - fz * rw.length / 2;
    const x1 = rw.x + fx * rw.length / 2;
    const z1 = rw.z + fz * rw.length / 2;
    ctx.strokeStyle = '#f2f2e8';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(toX(x0), toY(z0));
    ctx.lineTo(toX(x1), toY(z1));
    ctx.stroke();
  }
  // raiders (red), ground targets (orange), the base (white ring)
  const combat = mission.combat;
  if (combat) {
    for (const e of combat.enemies) {
      if (!e.alive) continue;
      ctx.fillStyle = '#ff5a3c';
      ctx.beginPath();
      ctx.arc(toX(e.x), toY(e.z), 4, 0, Math.PI * 2);
      ctx.fill();
    }
    for (const t of combat.targets) {
      if (!t.alive) continue;
      ctx.fillStyle = '#ff9f1c';
      ctx.fillRect(toX(t.x) - 3, toY(t.z) - 3, 6, 6);
    }
    if (mission.id === 'intercept') {
      ctx.strokeStyle = '#f2f2e8';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(toX(560), toY(0), 7, 0, Math.PI * 2);
      ctx.stroke();
    }
  }
  // plane: a small triangle pointing along the heading
  const px = toX(plane.x);
  const py = toY(plane.z);
  ctx.save();
  ctx.translate(px, py);
  ctx.rotate(plane.heading);
  ctx.fillStyle = '#ffffff';
  ctx.strokeStyle = '#23272e';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(0, -7);
  ctx.lineTo(5, 6);
  ctx.lineTo(0, 3);
  ctx.lineTo(-5, 6);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  ctx.restore();
}
