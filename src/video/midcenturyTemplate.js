import fs from 'node:fs';
import path from 'node:path';

const DEMO_ENGINE_DIR = '/root/lemo-opuscar/styles/midcentury-toon/demo/engine';

/**
 * Menyalin engine asli Lemo-Opuscar midcentury-toon (toon.js, chars.js, icons.js)
 * ke folder job dan membangun index.html + film.js yang 100% animasi aktif tanpa subtitle.
 */
export function writeLemoMidcenturyProject({ workDir, script, timings, width = 1080, height = 1920 }) {
  const engineOut = path.join(workDir, 'engine');
  fs.mkdirSync(engineOut, { recursive: true });
  for (const file of ['toon.js', 'chars.js', 'icons.js']) {
    fs.copyFileSync(path.join(DEMO_ENGINE_DIR, file), path.join(engineOut, file));
  }

  const mergedScenes = (timings.scenes || []).map((st, idx) => ({
    ...(script.scenes?.[idx] || {}),
    ...st,
  }));
  const payload = JSON.stringify({
    title: script.title,
    brand: script.brand || 'MIJ Digital',
    totalDurationSec: timings.totalDurationSec,
    scenes: mergedScenes,
  });

  const indexHtml = `<!doctype html>
<html lang="${script.language || 'en'}"><head><meta charset="utf-8">
<title>${String(script.title || 'MIJ Digital').replace(/</g, '&lt;')}</title>
<style>
  html, body { margin: 0; width: 100%; height: 100%; overflow: hidden; background: #F4EAD5; }
  canvas { display: block; width: 100%; height: 100%; }
</style>
</head>
<body>
<canvas id="c" width="${width}" height="${height}"></canvas>
<script type="module" src="film.js"></script>
</body></html>`;

  const filmJs = `import {
  PAL, setClock, twos, clamp, lerp, seg, ss, eo, back, TAU,
  shape, plane, star, sparkle, rays, boomerang, kidney, arrow,
  text, rrect, rect, ellipse, ink, paperFinish,
} from './engine/toon.js';
import { drawOwner, drawHand } from './engine/chars.js';

const DATA = ${payload};
const W = ${width}, H = ${height};
const canvas = document.getElementById('c');
const ctx = canvas.getContext('2d');
const FONT_DISP = 'system-ui, -apple-system, Segoe UI, sans-serif';

window.DUR = DATA.totalDurationSec;
window.READY = false;
window.EV = DATA.scenes.map((s, i) => ({ t: s.startSec + 0.15, type: i === DATA.scenes.length - 1 ? 'ding' : 'pop', idx: i }));

const BG_MAP = {
  paper: { bg: PAL.paper, floor: PAL.paperD, accent: PAL.coral },
  mustard: { bg: PAL.mustardL, floor: PAL.mustard, accent: PAL.coral },
  blue: { bg: PAL.blueL, floor: PAL.blue, accent: PAL.coral },
  teal: { bg: PAL.tealL, floor: PAL.teal, accent: PAL.mustard },
  avocado: { bg: PAL.avocadoL, floor: PAL.avocado, accent: PAL.tealD },
};

function drawCustomer(x, y, s, dir, t, face = 'neutral', carryingBag = false) {
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(s * dir, s);
  const walk = Math.sin(twos(t, 12) * 9) * 18;
  ctx.save(); ctx.globalAlpha = 0.15; ctx.fillStyle = PAL.ink;
  ctx.beginPath(); ctx.ellipse(0, 4, 60, 10, 0, 0, TAU); ctx.fill(); ctx.restore();
  ink(ctx, [[-16, -150], [-18 - walk, 0]], 20, { seed: 201, color: PAL.inkSoft });
  ink(ctx, [[16, -150], [18 + walk, 0]], 20, { seed: 202, color: PAL.inkSoft });
  shape(ctx, rrect(-42, -310, 84, 170, 26), { fill: PAL.teal, line: 4, seed: 203 });
  shape(ctx, ellipse(0, -370, 46, 52, 24), { fill: PAL.skin, line: 4, seed: 204 });
  shape(ctx, ellipse(-4, -408, 44, 24, 18), { fill: PAL.brown, line: 3, seed: 205 });
  ctx.fillStyle = PAL.ink;
  ctx.beginPath(); ctx.arc(14, -372, 5, 0, TAU); ctx.fill();
  if (face === 'happy') ink(ctx, [[6, -346], [18, -338], [28, -348]], 3.5, { seed: 206 });
  else ink(ctx, [[8, -342], [24, -346]], 3.5, { seed: 207 });
  if (carryingBag) {
    shape(ctx, rrect(36, -210, 62, 74, 8), { fill: PAL.mustard, line: 3.5, seed: 208 });
    ink(ctx, [[48, -210], [67, -238], [86, -210]], 4, { seed: 209 });
  }
  ctx.restore();
}

function drawTitleBadge(idx, tag, accent, enterProg) {
  const y = lerp(-120, 74, eo(enterProg));
  const w = 720, h = 86, x = (W - w) / 2;
  shape(ctx, rrect(x + 8, y + 8, w, h, 18), { fill: PAL.ink, line: 0, alpha: 0.16, off: [0, 0], grain: 0 });
  shape(ctx, rrect(x, y, w, h, 18), { fill: PAL.white, line: 4, seed: 12 });
  shape(ctx, ellipse(x + 48, y + 43, 26, 26, 20), { fill: accent, line: 3, seed: 13 });
  text(ctx, String(idx + 1), x + 48, y + 54, { font: \`900 28px \${FONT_DISP}\`, fill: PAL.white, align: 'center', off: [0, 0] });
  text(ctx, String(tag || 'STEP').slice(0, 22), x + 94, y + 55, { font: \`900 34px \${FONT_DISP}\`, fill: PAL.ink, off: [2, 2] });
}

function drawAction(sc, idx, t, localT, dur) {
  const act = sc.action || ['customer_leave','push_door','sweep_clutter','speed_burst','mobile_tap','shield_block','flow_order','split_compare','four_medals','cta_wave'][idx % 10];
  const t2 = twos(t, 12);
  const label = String(sc.propLabel || sc.headline || '').slice(0, 14);
  const face = sc.face || 'smile';

  if (act === 'customer_leave') {
    const custX = localT < dur * 0.5 ? lerp(1150, 680, eo(seg(localT, 0.4, dur * 0.4))) : lerp(680, 1250, ss(seg(localT, dur * 0.5, dur * 0.9)));
    drawCustomer(custX, 1520, 1.4, localT < dur * 0.5 ? -1 : 1, t * 1.4, 'uhoh', false);
    const wave = Math.sin(t2 * 6) * 0.55;
    drawOwner(ctx, { x: 280, y: 1540, s: 1.75, dir: 1, view: 'q', face: 'uhoh', blink: (t % 3) > 2.85 ? 1 : 0, armF: { a1: -0.7 + wave, a2: -1.1 + wave * 0.5 }, armB: { a1: 1.7, a2: 1.5 }, handF: 'open' }, t);
    const p = 1 + Math.sin(t * 5) * 0.08;
    shape(ctx, ellipse(540, 520 + Math.sin(t * 2.5) * 18, 130 * p, 130 * p, 30), { fill: PAL.white, line: 5, seed: 31 });
    star(ctx, 650, 420, 48 * p, { n: 10, fill: PAL.coral, rot: t2 * 0.8 });
    text(ctx, label || '0', 540, 550, { font: \`900 54px \${FONT_DISP}\`, fill: PAL.coral, align: 'center', off: [3, 2] });
  } else if (act === 'push_door') {
    const slide = eo(seg(localT, 0.8, dur - 1.2)) * 240;
    shape(ctx, rrect(480, 520, 460, 860, 16), { fill: PAL.ink, line: 4, seed: 41 });
    shape(ctx, rrect(496, 536, 428, 844, 10), { fill: PAL.paper, line: 0, seed: 42 });
    shape(ctx, rrect(496 + slide, 536, 428, 844, 10), { fill: PAL.coral, line: 5, seed: 43 });
    const j = Math.sin(t2 * 14) * 6;
    drawOwner(ctx, { x: 340 + slide * 0.35 + j, y: 1540, s: 1.65, dir: 1, view: 'q', face: 'uhoh', armF: { a1: -0.15, a2: -0.15 }, armB: { a1: 0.1, a2: 0 }, handF: 'flat', handB: 'flat' }, t);
    const cx = 860, cy = 380;
    shape(ctx, ellipse(cx, cy, 105, 105, 28), { fill: PAL.white, line: 5, seed: 45 });
    const ang = t * 2.8 - Math.PI / 2;
    ink(ctx, [[cx, cy], [cx + Math.cos(ang) * 74, cy + Math.sin(ang) * 74]], 8, { seed: 46, color: PAL.coral });
  } else if (act === 'sweep_clutter') {
    const sweep = ss(seg(localT, dur * 0.55, dur * 0.88));
    const flyX = sweep * 1200;
    for (let b = 0; b < 4; b++) {
      const drop = eo(seg(localT, b * 0.5, b * 0.5 + 0.6));
      ctx.save();
      ctx.translate(560 + flyX * (1 + b * 0.15), lerp(-200, 1180 - b * 190, drop) - sweep * 160);
      ctx.rotate(sweep * (b % 2 ? 0.5 : -0.4));
      shape(ctx, rrect(-200, -76, 400, 152, 16), { fill: b % 2 ? PAL.coral : PAL.kraft, line: 5, seed: 50 + b });
      ctx.restore();
    }
    const armS = lerp(1.2, -1.3, sweep);
    drawOwner(ctx, { x: 240, y: 1540, s: 1.7, dir: 1, view: 'q', face: sweep > 0.3 ? 'smile' : 'neutral', armF: { a1: armS, a2: armS - 0.3 }, armB: { a1: 1.6, a2: 1.4 }, handF: 'flat' }, t);
  } else if (act === 'speed_burst') {
    rays(ctx, W / 2, 760, 20, 620, PAL.mustard, { alpha: 0.35, rot: t * 0.7 });
    const jumpY = Math.abs(Math.sin(t * 4.5)) * 65;
    drawOwner(ctx, { x: 270, y: 1540 - jumpY, s: 1.68, dir: 1, view: 'q', face: 'happy', armF: { a1: -1.4, a2: -1.7 }, armB: { a1: -1.6, a2: -1.9 }, handF: 'open', handB: 'open' }, t);
    const pop = back(seg(localT, 0.2, 0.8));
    shape(ctx, ellipse(690, 740, 230 * pop, 230 * pop, 36), { fill: PAL.white, line: 6, seed: 60 });
    const needle = lerp(-Math.PI, -0.25, eo(seg(localT, 0.5, 2.0)));
    ink(ctx, [[690, 740], [690 + Math.cos(needle) * 170, 740 + Math.sin(needle) * 170]], 12, { seed: 61, color: PAL.coral });
    text(ctx, label || 'FAST', 690, 860, { font: \`900 72px \${FONT_DISP}\`, fill: PAL.tealD, align: 'center', off: [3, 2] });
  } else if (act === 'mobile_tap') {
    const px = 540, py = 860;
    shape(ctx, rrect(px - 230, py - 420, 460, 840, 42), { fill: PAL.ink, line: 5, seed: 70 });
    shape(ctx, rrect(px - 204, py - 380, 408, 760, 26), { fill: PAL.white, line: 0, seed: 71 });
    const sy = Math.sin(t * 2.2) * 45;
    shape(ctx, rrect(px - 170, py - 330 + sy, 340, 200, 16), { fill: PAL.mustardL, line: 3, seed: 72 });
    shape(ctx, rrect(px - 170, py - 100 + sy, 340, 140, 16), { fill: PAL.blueL, line: 3, seed: 73 });
    const btnSc = 1 + Math.abs(Math.sin(t * 4)) * 0.08;
    shape(ctx, rrect(px - 160 * btnSc, py + 210 - 50 * btnSc, 320 * btnSc, 100 * btnSc, 20), { fill: PAL.teal, line: 4, seed: 74 });
    text(ctx, label || 'TAP NOW', px, py + 224, { font: \`900 34px \${FONT_DISP}\`, fill: PAL.white, align: 'center', off: [0, 0] });
    drawHand(ctx, px + 140, py + 260 + Math.abs(Math.sin(t * 4)) * 45, -2.3, 'point', 1, 2.1, PAL.white);
  } else if (act === 'shield_block') {
    const sd = back(seg(localT, 0.3, 1.2));
    const cx = 620, cy = lerp(-300, 740, clamp(sd, 0, 1.1));
    rays(ctx, cx, 740, 16, 420, PAL.white, { alpha: 0.35, rot: -t * 0.5 });
    shape(ctx, [[cx, cy - 230], [cx + 200, cy - 150], [cx + 170, cy + 70], [cx, cy + 230], [cx - 170, cy + 70], [cx - 200, cy - 150]], { fill: PAL.teal, line: 6, seed: 80 });
    ink(ctx, [[cx - 75, cy + 10], [cx - 15, cy + 70], [cx + 85, cy - 60]], 20, { seed: 81, color: PAL.white });
    const bp = (localT % 2.4) / 2.4;
    const bx = bp < 0.5 ? lerp(1150, cx + 190, bp * 2) : lerp(cx + 190, 1250, (bp - 0.5) * 2);
    shape(ctx, ellipse(bx, 700 - Math.sin(bp * Math.PI) * 140, 44, 34, 20), { fill: PAL.coral, line: 4, seed: 82 });
    drawOwner(ctx, { x: 230, y: 1540, s: 1.65, dir: 1, view: 'q', face: 'proud', armF: { a1: -0.4, a2: -0.9 }, armB: { a1: 1.8, a2: 1.5 }, handF: 'point' }, t);
  } else if (act === 'flow_order') {
    const pts = [[240, 520], [540, 820], [840, 1120]];
    const cols = [PAL.mustard, PAL.coral, PAL.teal];
    const labs = ['SEE', 'TAP', 'DONE'];
    for (let i = 0; i < 3; i++) {
      shape(ctx, ellipse(pts[i][0], pts[i][1], 115, 115, 28), { fill: cols[i], line: 5, seed: 90 + i });
      text(ctx, labs[i], pts[i][0], pts[i][1] + 14, { font: \`900 36px \${FONT_DISP}\`, fill: PAL.white, align: 'center', off: [2, 2] });
      if (i < 2) arrow(ctx, [pts[i][0] + 90, pts[i][1] + 90], [pts[i + 1][0] - 90, pts[i + 1][1] - 90], { w: 10, color: PAL.ink });
    }
    const u = (localT * 0.35) % 1;
    const ex = lerp(240, 840, u), ey = lerp(520, 1120, u) - Math.sin(u * TAU) * 50;
    shape(ctx, rrect(ex - 55, ey - 38, 110, 76, 10), { fill: PAL.white, line: 4, seed: 95 });
    ink(ctx, [[ex - 50, ey - 32], [ex, ey + 10], [ex + 50, ey - 32]], 4, { seed: 96 });
  } else if (act === 'split_compare') {
    plane(ctx, rect(0, 220, W, 760), PAL.coralL);
    plane(ctx, rect(0, 980, W, 760), PAL.tealL);
    ink(ctx, [[0, 980], [W, 980]], 8, { seed: 100 });
    drawCustomer(lerp(300, 1180, (localT * 0.45) % 1), 910, 1.25, 1, t * 1.5, 'uhoh', false);
    text(ctx, 'OLD → LEAVE', 540, 340, { font: \`900 44px \${FONT_DISP}\`, fill: PAL.coralD, align: 'center', off: [2, 2] });
    drawCustomer(lerp(140, 760, eo((localT * 0.35) % 1)), 1660, 1.35, 1, t, 'happy', true);
    text(ctx, 'CUSTOM → BUY!', 540, 1050, { font: \`900 44px \${FONT_DISP}\`, fill: PAL.tealDD, align: 'center', off: [2, 2] });
  } else if (act === 'chat_chaos') {
    // Banyak balon chat berjatuhan dan bergetar di atas kepala pemilik toko yang kewalahan
    drawOwner(ctx, { x: 260, y: 1540, s: 1.65, dir: 1, view: 'q', face: 'uhoh', armF: { a1: -1.1, a2: -1.4 }, armB: { a1: -1.9, a2: -2.2 }, handF: 'open', handB: 'open' }, t);
    const msgs = ['BOOKING?', 'PRICE?', 'WHERE?', 'CANCEL!', 'HELLO?!'];
    for (let m = 0; m < 5; m++) {
      const drop = (localT * 0.6 + m * 0.22) % 1;
      const mx = 520 + (m % 2) * 260 + Math.sin(t * 4 + m) * 18;
      const my = lerp(350, 1180, drop);
      shape(ctx, rrect(mx - 120, my - 44, 240, 88, 18), { fill: m % 2 ? PAL.coral : PAL.mustard, line: 4, seed: 140 + m });
      text(ctx, msgs[m], mx, my + 12, { font: \`900 30px \${FONT_DISP}\`, fill: PAL.white, align: 'center', off: [0, 0] });
    }
  } else if (act === 'calendar_book') {
    // Kalender meja besar dengan slot tanggal yang tercentang otomatis satu per satu!
    const cx = 620, cy = 780;
    shape(ctx, rrect(cx - 240, cy - 220, 480, 440, 20), { fill: PAL.white, line: 5, seed: 150 });
    shape(ctx, rrect(cx - 240, cy - 220, 480, 96, 16), { fill: PAL.teal, line: 5, seed: 151 });
    text(ctx, label || 'BOOKED 24/7', cx, cy - 158, { font: \`900 34px \${FONT_DISP}\`, fill: PAL.white, align: 'center', off: [0, 0] });
    for (let r = 0; r < 2; r++) {
      for (let c = 0; c < 3; c++) {
        const idxSlot = r * 3 + c;
        const sx = cx - 165 + c * 165, sy = cy - 40 + r * 140;
        const checked = localT > idxSlot * 0.45 + 0.3;
        shape(ctx, rrect(sx - 56, sy - 46, 112, 92, 12), { fill: checked ? PAL.mustardL : PAL.paperD, line: 3.5, seed: 160 + idxSlot });
        if (checked) {
          ink(ctx, [[sx - 24, sy + 2], [sx - 4, sy + 22], [sx + 28, sy - 18]], 10, { seed: 170 + idxSlot, color: PAL.tealD });
        }
      }
    }
    drawOwner(ctx, { x: 220, y: 1540, s: 1.55, dir: 1, view: 'q', face: 'happy', armF: { a1: -0.5, a2: -0.8 }, armB: { a1: 1.7, a2: 1.4 }, handF: 'point' }, t);
  } else if (act === 'cloud_vault') {
    // Brankas/Cloud aman dengan ikon gembok berputar & sinar bintang
    rays(ctx, 540, 740, 16, 460, PAL.mustardL, { alpha: 0.4, rot: t * 0.35 });
    shape(ctx, rrect(300, 520, 480, 420, 32), { fill: PAL.blue, line: 6, seed: 180 });
    shape(ctx, ellipse(540, 730, 125, 125, 28), { fill: PAL.white, line: 5, seed: 181 });
    const rot = t2 * 1.5;
    for (let k = 0; k < 4; k++) {
      const a = rot + (k * Math.PI) / 2;
      ink(ctx, [[540, 730], [540 + Math.cos(a) * 85, 730 + Math.sin(a) * 85]], 10, { seed: 182 + k, color: PAL.ink });
    }
    text(ctx, label || 'AUTO SAVED', 540, 1020, { font: \`900 42px \${FONT_DISP}\`, fill: PAL.ink, align: 'center', off: [2, 2] });
  } else if (act === 'four_medals') {
    const cx = [320, 760, 320, 760], cy = [580, 580, 1040, 1040];
    const cols = [PAL.coral, PAL.mustard, PAL.teal, PAL.blue];
    const labs = ['LIGHT', 'FAST', 'MOBILE', 'SAFE'];
    for (let i = 0; i < 4; i++) {
      const pop = back(seg(localT, i * 0.5, i * 0.5 + 0.45));
      if (pop <= 0.05) continue;
      const r = 160 * pop * (1 + Math.sin(t * 3 + i) * 0.04);
      star(ctx, cx[i], cy[i], r * 1.18, { n: 12, fill: cols[i], rot: t2 * 0.3 * (i % 2 ? 1 : -1), seed: 110 + i });
      shape(ctx, ellipse(cx[i], cy[i], r * 0.78, r * 0.78, 28), { fill: PAL.white, line: 4, seed: 120 + i });
      text(ctx, labs[i], cx[i], cy[i] + 14, { font: \`900 36px \${FONT_DISP}\`, fill: PAL.ink, align: 'center', off: [0, 0] });
    }
  } else {
    rays(ctx, W / 2, 760, 24, 650, PAL.mustardL, { alpha: 0.45, rot: t * 0.35 });
    const pop = back(seg(localT, 0.2, 0.9));
    shape(ctx, rrect(100, 520, W - 200, 440 * clamp(pop, 0.1, 1.05), 26), { fill: PAL.white, line: 6, seed: 130 });
    shape(ctx, rrect(136, 556, 26, 368, 8), { fill: PAL.coral, line: 0, seed: 131 });
    text(ctx, DATA.brand.toUpperCase(), W / 2 + 16, 700, { font: \`900 78px \${FONT_DISP}\`, fill: PAL.ink, align: 'center', off: [4, 3] });
    text(ctx, 'FAST CUSTOM WEBSITES', W / 2 + 16, 778, { font: \`800 30px \${FONT_DISP}\`, fill: PAL.tealD, align: 'center', off: [0, 0] });
    shape(ctx, rrect(W / 2 - 210, 825, 440, 76, 16), { fill: PAL.teal, line: 4, seed: 132 });
    text(ctx, 'mijdigital.my', W / 2 + 10, 876, { font: \`900 38px \${FONT_DISP}\`, fill: PAL.white, align: 'center', off: [0, 0] });
    const wave = Math.sin(t2 * 5) * 0.4;
    drawOwner(ctx, { x: 540, y: 1620, s: 1.45, dir: 1, view: 'front', face: 'happy', armF: { a1: -0.9 + wave, a2: -1.3 }, armB: { a1: -2.2 - wave, a2: -1.8 }, handF: 'open', handB: 'open' }, t);
  }
}

window.render = function (t) {
  setClock(t);
  const sc = DATA.scenes;
  let activeIdx = sc.length - 1;
  for (let i = 0; i < sc.length; i++) {
    if (t < sc[i].endSec) { activeIdx = i; break; }
  }
  const st = sc[activeIdx];
  const localT = Math.max(0, t - st.startSec);
  const bg = BG_MAP[st.bgPalette] || BG_MAP[Object.keys(BG_MAP)[activeIdx % 5]];

  const camZ = 1 + 0.04 * ss(clamp(localT / Math.max(1, st.durationSec)));
  ctx.save();
  ctx.translate(W / 2, H / 2);
  ctx.scale(camZ, camZ);
  ctx.translate(-W / 2, -H / 2);

  ctx.fillStyle = bg.bg;
  ctx.fillRect(-100, -100, W + 200, H + 200);
  if ((st.action || '') !== 'split_compare' && activeIdx !== 7) {
    plane(ctx, rect(-100, 1380, W + 200, H - 1200), bg.floor);
  }
  const drift = Math.sin(t * 0.8) * 30;
  shape(ctx, boomerang(900 + drift, 300, 100, 0.3 + t * 0.1), { fill: bg.accent, line: 0, alpha: 0.18, grain: 0.2 });
  shape(ctx, kidney(160 - drift, 1220, 115, -0.2), { fill: PAL.ink, line: 0, alpha: 0.08, grain: 0.2 });

  drawAction(st, activeIdx, t, localT, st.durationSec);
  ctx.restore();

  drawTitleBadge(activeIdx, st.tag || st.headline, bg.accent, clamp(localT / 0.4, 0, 1));
  paperFinish(ctx, W, H, 0.8);
};

window.render(0);
window.READY = true;
`;

  fs.writeFileSync(path.join(workDir, 'index.html'), indexHtml, 'utf8');
  fs.writeFileSync(path.join(workDir, 'film.js'), filmJs, 'utf8');
}
