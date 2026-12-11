// Generează infograficul „Moldova aleargă” (1080x1350): node build.js
// Citește date/raioane.geojson + date/curse-2026.json, scrie infografic.html și infografic.png.
const fs = require('fs'), path = require('path');
const dir = __dirname;
const geo = JSON.parse(fs.readFileSync(path.join(dir, 'date/raioane.geojson')));
const curse = JSON.parse(fs.readFileSync(path.join(dir, 'date/curse-2026.json'))).curse;

const NUME = { Chisinau: 'Chișinău', Straseni: 'Strășeni', 'Stefan Voda': 'Ștefan Vodă', Edinet: 'Edineț',
  SIngerei: 'Sîngerei', Falesti: 'Fălești', Transnistria: 'Transnistria', Balti: 'Bălți' };
const nr = {};
curse.forEach(c => { nr[c.unitate] = (nr[c.unitate] || 0) + 1; });
const unitati = new Set(geo.features.map(f => f.properties.shapeName));
Object.keys(nr).forEach(u => { if (!unitati.has(u)) throw new Error('Unitate necunoscută: ' + u); });

// ---- proiecție: plan înclinat (rotire + turtire pe verticală) ----
const ROT = 12 * Math.PI / 180, SQUASH = 0.68, K = Math.cos(47 * Math.PI / 180);
const proj = ([lon, lat]) => {
  const x = (lon - 28.5) * K, y = -(lat - 47.2);
  return [x * Math.cos(ROT) - y * Math.sin(ROT), (x * Math.sin(ROT) + y * Math.cos(ROT)) * SQUASH];
};
const rings = f => (f.geometry.type === 'Polygon' ? [f.geometry.coordinates] : f.geometry.coordinates).map(p => p[0].map(proj));
let all = geo.features.flatMap(f => rings(f).flat());
const minX = Math.min(...all.map(p => p[0])), maxX = Math.max(...all.map(p => p[0]));
const minY = Math.min(...all.map(p => p[1])), maxY = Math.max(...all.map(p => p[1]));
const BOX = { x: 262, y: 395, w: 556, h: 520 };
const S = Math.min(BOX.w / (maxX - minX), BOX.h / (maxY - minY));
const ox = BOX.x + (BOX.w - (maxX - minX) * S) / 2, oy = BOX.y + (BOX.h - (maxY - minY) * S) / 2;
const scr = p => [ox + (p[0] - minX) * S, oy + (p[1] - minY) * S];

const inaltime = n => (n ? 12 + 20 * Math.sqrt(n) : 8);
// rampă secvențială, o singură nuanță (albastru-navy), deschis -> închis
const culoare = n => (n >= 4 ? ['#0d1b2e', '#050b14'] : n >= 2 ? ['#2b4a6b', '#162a40'] : n === 1 ? ['#5b88b3', '#365a7e'] : ['#ffffff', '#8fb9da']);

const units = geo.features.map((f, i) => {
  const rs = rings(f).map(r => {
    const out = [];
    r.map(scr).forEach(p => { const l = out[out.length - 1]; if (!l || Math.hypot(p[0] - l[0], p[1] - l[1]) > 0.9) out.push(p); });
    return out;
  }).filter(r => r.length > 3);
  const big = rs.reduce((a, b) => (b.length > a.length ? b : a));
  const cx = big.reduce((s, p) => s + p[0], 0) / big.length, cy = big.reduce((s, p) => s + p[1], 0) / big.length;
  const key = f.properties.shapeName, n = nr[key] || 0;
  return { id: 'u' + i, key, n, h: inaltime(n), cx, cy, bottom: Math.max(...rs.flat().map(p => p[1])),
    d: rs.map(r => 'M' + r.map(p => p[0].toFixed(1) + ' ' + p[1].toFixed(1)).join('L') + 'Z').join('') };
});
units.sort((a, b) => a.bottom - b.bottom);

let defs = '', harta = '';
for (const u of units) {
  const [top, side] = culoare(u.n);
  defs += `<path id="${u.id}" d="${u.d}"/>`;
  harta += `<g fill="${side}">`;
  for (let k = 0; k < u.h; k += 1) harta += `<use href="#${u.id}" y="${-k}"/>`;
  harta += `</g><use href="#${u.id}" y="${-u.h}" fill="${top}" stroke="${u.n ? side : '#6f9cc0'}" stroke-width="1" stroke-linejoin="round"/>`;
}

// ---- etichete cu linii de legătură, pe două coloane ----
const cuCurse = units.filter(u => u.n);
const mid = BOX.x + BOX.w / 2;
const col = { st: cuCurse.filter(u => u.cx < mid), dr: cuCurse.filter(u => u.cx >= mid) };
// echilibrează coloanele
while (col.st.length - col.dr.length > 1) { col.st.sort((a, b) => a.cx - b.cx); col.dr.push(col.st.pop()); }
while (col.dr.length - col.st.length > 1) { col.dr.sort((a, b) => b.cx - a.cx); col.st.push(col.dr.pop()); }
let etichete = '';
const Y0 = 400, Y1 = 920;
for (const side of ['st', 'dr']) {
  const list = col[side].sort((a, b) => (a.cy - a.h) - (b.cy - b.h));
  const pas = (Y1 - Y0) / list.length;
  list.forEach((u, i) => {
    const y = Y0 + pas * (i + 0.5), st = side === 'st';
    const x = st ? 72 : 1008, tx = u.cx, ty = u.cy - u.h, xe = st ? 232 : 848;
    etichete += `<path d="M${xe} ${y}L${st ? xe + 24 : xe - 24} ${y}L${tx.toFixed(1)} ${ty.toFixed(1)}" fill="none" stroke="#0d1b2e" stroke-width="1.5" opacity=".55"/>` +
      `<circle cx="${tx.toFixed(1)}" cy="${ty.toFixed(1)}" r="6" fill="#c6f432" stroke="#0d1b2e" stroke-width="2"/>` +
      `<text x="${x}" y="${y - 4}" text-anchor="${st ? 'start' : 'end'}" class="en">${NUME[u.key] || u.key}</text>` +
      `<text x="${x}" y="${y + 22}" text-anchor="${st ? 'start' : 'end'}" class="ec">${u.n} ${u.n === 1 ? 'cursă' : u.n < 20 ? 'curse' : 'de curse'}</text>`;
  });
}

// ---- cifre derivate din date ----
const LUNI = ['I', 'F', 'M', 'A', 'M', 'I', 'I', 'A', 'S', 'O', 'N', 'D'];
const peLuna = Array(12).fill(0);
curse.forEach(c => { peLuna[+c.data.slice(5, 7) - 1]++; });
const trail = curse.filter(c => c.tip === 'trail').length, sosea = curse.length - trail;
const lunga = curse.reduce((a, b) => ((b.maxKm || 0) > (a.maxKm || 0) ? b : a));
const maxL = Math.max(...peLuna);
const BW = 26, BG = 10, BH = 96;
const bare = peLuna.map((v, i) => {
  const h = v / maxL * BH, x = i * (BW + BG);
  return `<path d="M${x} ${BH}V${BH - h + 4}a4 4 0 0 1 4-4h${BW - 8}a4 4 0 0 1 4 4V${BH}Z" fill="#2b4a6b"/>` +
    `<text x="${x + BW / 2}" y="${BH - h - 8}" text-anchor="middle" class="bv">${v}</text>` +
    `<text x="${x + BW / 2}" y="${BH + 24}" text-anchor="middle" class="bl">${LUNI[i]}</text>`;
}).join('');

const html = `<!doctype html>
<html lang="ro">
<head>
<meta charset="utf-8">
<title>iRun – Moldova aleargă 2026</title>
<style>
  @font-face{font-family:'Archivo Black';src:url(../carusel-inscriere/fonturi/ArchivoBlack-Regular.ttf) format('truetype');font-weight:400}
  @font-face{font-family:'Inter';src:url(../carusel-inscriere/fonturi/Inter-500.ttf) format('truetype');font-weight:500}
  @font-face{font-family:'Inter';src:url(../carusel-inscriere/fonturi/Inter-600.ttf) format('truetype');font-weight:600}
  @font-face{font-family:'Inter';src:url(../carusel-inscriere/fonturi/Inter-700.ttf) format('truetype');font-weight:700}
  @font-face{font-family:'Inter';src:url(../carusel-inscriere/fonturi/Inter-800.ttf) format('truetype');font-weight:800 900}
  :root{--navy:#0d1b2e;--ice:#dcecf7;--frost:#9cc7e4;--spring:#c6f432;--mut:#4a607a}
  *{box-sizing:border-box;margin:0;padding:0}
  body{background:#222;font-family:'Inter',sans-serif;padding:40px;display:flex;justify-content:center}
  .slide{width:1080px;height:1350px;position:relative;overflow:hidden;background:var(--ice);color:var(--navy)}
  .brand{position:absolute;top:56px;left:72px;font-weight:900;font-size:36px;letter-spacing:-1px}
  .brand span{color:#5a8f00}
  .tag{position:absolute;top:56px;right:72px;background:var(--navy);color:var(--spring);font-weight:700;font-size:22px;letter-spacing:3px;padding:10px 18px}
  h1{position:absolute;top:132px;left:72px;right:72px;font-family:'Archivo Black';font-weight:400;font-size:84px;line-height:.95;letter-spacing:-2.5px;white-space:nowrap;text-transform:uppercase}
  .sub{position:absolute;top:240px;left:72px;width:800px;font-weight:500;font-size:27px;line-height:1.3;color:var(--mut)}
  .sub b{color:var(--navy);font-weight:800}
  svg.map{position:absolute;left:0;top:0}
  .en{font:800 24px 'Inter';fill:var(--navy)}
  .ec{font:500 19px 'Inter';fill:var(--mut)}
  .leg{position:absolute;left:72px;top:330px;display:flex;gap:18px;align-items:center;font-weight:600;font-size:18px;color:var(--mut)}
  .leg i{display:inline-block;width:18px;height:18px;border-radius:4px;margin-right:7px;vertical-align:-3px;border:1px solid #6f9cc0}
  .row{position:absolute;left:72px;right:72px;top:950px;height:306px;display:flex;gap:20px}
  .card{background:#fff;border-radius:24px;box-shadow:0 6px 0 rgba(13,27,46,.08);padding:24px 28px}
  .card h3{font-weight:800;font-size:21px;margin-bottom:4px}
  .card p.h{font-weight:500;font-size:16px;color:var(--mut)}
  .c1{flex:0 0 486px}
  .c2{flex:1;display:flex;flex-direction:column;justify-content:space-between}
  .bv{font:700 17px 'Inter';fill:var(--navy)} .bl{font:600 16px 'Inter';fill:var(--mut)}
  .split{display:flex;gap:2px;height:16px;margin:10px 0 7px}
  .split div{height:100%} .split .a{background:#2b4a6b;border-radius:4px 0 0 4px} .split .b{background:#8fb3d3;border-radius:0 4px 4px 0}
  .splitl{display:flex;justify-content:space-between;font-weight:700;font-size:17px}
  .splitl span{font-weight:500;color:var(--mut)}
  .stat{display:flex;align-items:baseline;gap:12px;border-top:1px solid #e3ecf3;padding-top:9px}
  .stat b{font-family:'Archivo Black';font-weight:400;font-size:30px;letter-spacing:-1px;flex:0 0 128px}
  .stat span{font-weight:500;font-size:16px;line-height:1.25;color:var(--mut)}
  .src{position:absolute;left:72px;right:72px;bottom:28px;font-weight:500;font-size:14.5px;line-height:1.35;color:var(--mut)}
</style>
</head>
<body>
<div class="slide">
  <div class="brand">i<span>R</span>un club</div>
  <div class="tag">SEZONUL 2026</div>
  <h1>Moldova aleargă</h1>
  <p class="sub"><b>${curse.length} de curse</b> de alergare în <b>${cuCurse.length} raioane și municipii</b>, din ianuarie până în decembrie.</p>
  <div class="leg">Curse în 2026:
    <span><i style="background:#fff"></i>0</span><span><i style="background:#5b88b3;border-color:#365a7e"></i>1</span>
    <span><i style="background:#2b4a6b;border-color:#162a40"></i>2–3</span><span><i style="background:#0d1b2e;border-color:#050b14"></i>11 (Chișinău)</span>
  </div>
  <svg class="map" width="1080" height="1350" viewBox="0 0 1080 1350">
    <defs>${defs}</defs>
    ${harta}
    ${etichete}
  </svg>
  <div class="row">
    <div class="card c1">
      <h3>Curse pe lună</h3>
      <p class="h">Vârfuri în martie, septembrie și octombrie</p>
      <svg width="430" height="176" viewBox="0 -44 430 176" style="margin-top:6px">
        <line x1="0" x2="${12 * (BW + BG) - BG}" y1="${BH}" y2="${BH}" stroke="#9cc7e4" stroke-width="1"/>${bare}
      </svg>
    </div>
    <div class="card c2">
      <div>
        <h3>Șosea sau trail?</h3>
        <div class="split"><div class="a" style="flex:${sosea}"></div><div class="b" style="flex:${trail}"></div></div>
        <div class="splitl"><div>${sosea} <span>șosea</span></div><div><span>trail</span> ${trail}</div></div>
      </div>
      <div class="stat"><b>10.000+</b><span>participanți din 60 de țări la Chișinău Marathon</span></div>
      <div class="stat"><b>4.000+</b><span>sportivi din 38 de țări la Semimaratonul Chișinău</span></div>
      <div class="stat"><b>${String(lunga.maxKm).replace('.', ',')} km</b><span>cea mai lungă probă: ${lunga.nume}</span></div>
    </div>
  </div>
  <p class="src">Surse: calendarul RunMap.ro (curse listate pentru Republica Moldova în 2026, consultat la 11.12.2026; lista poate fi incompletă) · Logos Press și Radio Moldova (participanți) · hartă: geoBoundaries (UNHCR, OCHA).</p>
</div>
</body>
</html>`;
fs.writeFileSync(path.join(dir, 'infografic.html'), html);

(async () => {
  const { chromium } = require('playwright');
  const browser = await chromium.launch();
  const page = await browser.newPage({ viewport: { width: 1200, height: 1500 } });
  await page.goto('file://' + path.join(dir, 'infografic.html'));
  await page.evaluate(() => document.fonts.ready);
  await page.locator('.slide').screenshot({ path: path.join(dir, 'infografic.png') });
  await browser.close();
  console.log(`infografic.png: ${curse.length} curse, ${cuCurse.length} unități, pe lună: ${peLuna.join(' ')}`);
})();
