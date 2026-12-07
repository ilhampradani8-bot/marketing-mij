import fs from 'node:fs';
import path from 'node:path';

const DEMO_DIR = '/root/lemo-opuscar/styles/assembly-line-diagram/demo';

/**
 * Menyalin lib.js & paper.js asli Lemo-Opuscar assembly-line-diagram ke folder job
 * dan membangun index.html + world.js + film.js dinamis (1080x1920, tanpa subtitle bawah).
 */
export function writeLemoAssemblyLineProject({ workDir, script, timings, width = 1080, height = 1920 }) {
  fs.copyFileSync(path.join(DEMO_DIR, 'lib.js'), path.join(workDir, 'lib.js'));
  fs.copyFileSync(path.join(DEMO_DIR, 'paper.js'), path.join(workDir, 'paper.js'));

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
  html, body { margin: 0; background: #F2ECE0; overflow: hidden; width: 100%; height: 100%; }
  #stage { width: 100vw; height: 100vh; display: block; position: absolute; left: 0; top: 0; }
</style></head>
<body>
<div id="stage"></div>
<script src="lib.js"></script>
<script src="paper.js"></script>
<script src="film.js"></script>
</body></html>`;

  const filmJs = `const DATA = ${payload};
const FONT_UI = 'system-ui, -apple-system, Segoe UI, sans-serif';
FONT.en = FONT_UI; FONT.sans = FONT_UI; FONT.zh = FONT_UI;

window.DUR = DATA.totalDurationSec;
window.READY = false;
window.EV = DATA.scenes.map((s, i) => ({ t: s.startSec + 0.2, type: i === DATA.scenes.length - 1 ? 'ding' : 'click', station: i + 1 }));

const _stage = document.getElementById('stage');
const ST_COUNT = 6;
const ST_Y = [420, 1020, 1620, 2220, 2820, 3420];

function packet(x, y, k = 1, o = {}) {
  const col = o.col || C.red, colL = o.colL || C.redL, label = o.label || 'DATA';
  const W = 122, H = 78;
  out(\`<g transform="translate(\${f1(x)} \${f1(y)}) scale(\${k})">\`);
  shadow(R(-W / 2, -H, W, H, 8), 10, 8, C.groundD);
  shape(R(-W / 2, -H, W, H, 8), col, 3);
  fillOnly(R(-W / 2 + 8, -H + 8, W - 16, 14, 4), colL);
  shape(R(-W / 2 + 16, -H + 30, W - 32, 34, 4), C.cream, 2.2);
  txt(0, -H + 55, label, 22, { fam: FONT_UI, w: 900, anchor: 'middle', fill: C.ink });
  if (o.flag) {
    line([[10, -H], [10, -H - 36]], 2.6);
    const fw = Math.max(82, tw(o.flag, 18, 800, FONT_UI) + 20);
    shape(R(10, -H - 64, fw, 30, 3), C.sun, 2.2);
    txt(10 + fw / 2, -H - 43, o.flag, 17, { fam: FONT_UI, w: 900, anchor: 'middle', fill: C.ink });
  }
  out('</g>');
}

function drawFactory(t, activeStation) {
  fillOnly(R(-400, -400, 1900, 4900), C.paper);
  const fx = 60, fw = 960, fy = 160, fh = 3620;
  shadow(R(fx, fy, fw, fh, 36), 22, 18, C.shade);
  shape(R(fx, fy, fw, fh, 36), C.blush, 4);
  shape(R(fx + 44, fy + 44, fw - 88, fh - 88, 22), C.ground, 3.5);
  for (let i = 0; i < 5; i++) slab(fx + 44, ST_Y[i] + 290, fw - 88, 28);

  const pipeCols = [[C.red, C.redL], [C.sun, C.sunL], [C.red, C.redL], [C.teal, C.tealL], [C.teal, C.tealL]];
  for (let i = 0; i < 5; i++) {
    pipe([[540, ST_Y[i] + 180], [540, ST_Y[i + 1] - 180]], 28, pipeCols[i][0], pipeCols[i][1]);
    flange(540, ST_Y[i] + 240, 28, true);
    chev(540, ST_Y[i] + 310, 0, C.cream);
  }

  const labels = DATA.scenes.slice(0, 6).map((s, idx) => ({
    en: String(s.tag || s.headline || ('STEP ' + (idx + 1))).slice(0, 14).toUpperCase(),
    sub: String(s.propLabel || 'PROCESS').slice(0, 14).toUpperCase(),
  }));

  const frames = [C.red, C.sun, C.red, C.sun, C.teal, C.teal];
  for (let i = 0; i < 6; i++) {
    const r = room(160, ST_Y[i] - 180, 760, 360, frames[i]);
    if (i === 0 || i === 5) {
      belt([r.x + 50, r.fl - 24], [r.x + r.w - 50, r.fl - 24], 1);
      lamp(r.x + 150, r.y, r.y + 42, activeStation >= i + 1);
      lamp(r.x + r.w - 150, r.y, r.y + 42, activeStation >= i + 1);
    }
    if (i === 1 || i === 4) {
      const spin = activeStation >= i + 1 ? t * 90 : t * 18;
      gear(r.x + 190, r.y + 150, 56, 10, spin, C.sun);
      gear(r.x + 286, r.y + 195, 38, 8, -spin * 1.3, C.teal);
      gauge(r.x + r.w - 130, r.y + 130, 50, 0.35 + 0.45 * Math.abs(Math.sin(t * 1.4)));
    }
    if (i === 2) {
      belt([r.x + 50, r.fl - 24], [r.x + r.w - 50, r.fl - 24], 1);
      const open = activeStation >= 3 ? ss(seg(t, DATA.scenes[2]?.startSec || 12, (DATA.scenes[2]?.startSec || 12) + 2)) : 0;
      out(\`<g transform="translate(\${r.x + 440} \${r.fl - 80}) rotate(\${lerp(0, -68, open)})">\`);
      shape(R(-12, -12, 180, 18, 4), C.red, 2.5);
      out('</g>');
    }
    if (i === 3) {
      shape(R(r.x + 120, r.y + 85, 200, 110, 8), C.sunL, 2.6);
      shape(R(r.x + 390, r.y + 85, 210, 110, 8), C.tealL, 2.6);
    }
    const act = activeStation === i + 1 ? Math.sin(t * 7) * 18 : 0;
    worker(r.x + 210, r.fl, { s: 1.25, cap: frames[i], front: [85 + act, -20], back: [-20, 0] });
    plaque(180, ST_Y[i] - 208, labels[i].en, labels[i].sub, { n: activeStation >= i + 1 ? i + 1 : 0, size: 26, zs: 22 });
  }
}

function getCamera(t) {
  const sc = DATA.scenes;
  const keys = [[0, [540, ST_Y[0] + 60, 1.06]]];
  for (let i = 0; i < Math.min(6, sc.length); i++) {
    keys.push([sc[i].startSec + 0.5, [540, ST_Y[i] + 40, 1.12]]);
  }
  const last = sc[sc.length - 1];
  keys.push([last.startSec + 0.8, [540, 1980, 0.45]]);
  keys.push([DATA.totalDurationSec, [540, 1980, 0.44]]);
  return {
    x: steps(keys.map(k => [k[0], k[1][0]]), t),
    y: steps(keys.map(k => [k[0], k[1][1]]), t),
    z: steps(keys.map(k => [k[0], k[1][2]]), t),
  };
}

function getPacketPos(t) {
  const sc = DATA.scenes;
  const keys = [[0, [240, ST_Y[0] + 115]]];
  for (let i = 0; i < Math.min(6, sc.length); i++) {
    keys.push([sc[i].startSec + 0.7, [540, ST_Y[i] + 115]]);
  }
  keys.push([DATA.totalDurationSec, [820, ST_Y[5] + 240]]);
  return [
    steps(keys.map(k => [k[0], k[1][0]]), t),
    steps(keys.map(k => [k[0], k[1][1]]), t),
  ];
}

window.render = function (t) {
  S.length = 0; UID = 0;
  const sc = DATA.scenes;
  let activeIdx = 0;
  for (let i = 0; i < sc.length; i++) if (t >= sc[i].startSec) activeIdx = i;
  const activeStation = Math.min(6, activeIdx + 1);
  const cam = getCamera(t);
  ZL = cam.z; KS = Math.pow(cam.z, -0.55);

  out('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1080 1920" width="1080" height="1920">');
  out(\`<g transform="translate(540 960) scale(\${cam.z}) translate(\${-cam.x} \${-cam.y})">\`);
  drawFactory(t, activeStation);
  const [px, py] = getPacketPos(t);
  packet(px, py, 1, { col: activeStation >= 5 ? C.teal : activeStation >= 2 ? C.sun : C.red, colL: activeStation >= 5 ? C.tealL : activeStation >= 2 ? C.sunL : C.redL, label: 'FLOW', flag: activeStation >= 6 ? 'READY' : 'STEP ' + activeStation });
  out('</g>');

  KS = 1; ZL = 1;
  const last = sc[sc.length - 1];
  if (t >= last.startSec) {
    const p = eo(seg(t, last.startSec + 0.6, last.startSec + 1.4));
    const w = 780, h = 150, x = (1080 - w) / 2, y = lerp(1960, 1520, p);
    out(\`<g opacity="\${f1(p * 100) / 100}">\`);
    shadow(R(x, y, w, h, 8), 12, 10, C.groundD);
    shape(R(x, y, w, h, 8), C.cream, 4);
    fillOnly(R(x + 12, y + 12, 16, h - 24, 3), C.red);
    txt(x + 56, y + 72, DATA.brand.toUpperCase(), 52, { fam: FONT_UI, w: 900, ls: 2 });
    txt(x + 56, y + 116, 'CUSTOM WEB & BUSINESS SYSTEMS · MIJDIGITAL.MY', 22, { fam: FONT_UI, w: 700, fill: C.tealD });
    out('</g>');
  }
  out('</svg>');
  _stage.innerHTML = S.join('');
};

window.render(0);
window.READY = true;
`;

  fs.writeFileSync(path.join(workDir, 'index.html'), indexHtml, 'utf8');
  fs.writeFileSync(path.join(workDir, 'film.js'), filmJs, 'utf8');
}
