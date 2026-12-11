// Generează varianta interactivă (pentru telefon): node build-interactiv.js
// Citește date/*.json + interactiv/sablon.html și scrie interactiv/index.html (un singur fișier, cu datele incluse).
const fs = require('fs'), path = require('path');
const dir = __dirname;
const geo = JSON.parse(fs.readFileSync(path.join(dir, 'date/raioane.geojson')));
const curse = JSON.parse(fs.readFileSync(path.join(dir, 'date/curse-2026.json'))).curse;

const NUME = { Gagauzia: 'Găgăuzia', Cimislia: 'Cimișlia', 'Stefan Voda': 'Ștefan Vodă', Causeni: 'Căușeni', Hincesti: 'Hîncești',
  Chisinau: 'Chișinău', Straseni: 'Strășeni', Dubasari: 'Dubăsari', Calarasi: 'Călărași', Falesti: 'Fălești', Balti: 'Bălți',
  Telenesti: 'Telenești', SIngerei: 'Sîngerei', RIscani: 'Rîșcani', Soldanesti: 'Șoldănești', Floresti: 'Florești',
  Edinet: 'Edineț', Donduseni: 'Dondușeni', Ocnita: 'Ocnița' };
const keys = new Set(geo.features.map(f => f.properties.shapeName));
curse.forEach(c => { if (!keys.has(c.unitate)) throw new Error('Unitate necunoscută: ' + c.unitate); });

// aceeași proiecție ca în infograficul static: plan înclinat (rotire + turtire pe verticală)
const ROT = 12 * Math.PI / 180, SQUASH = 0.68, K = Math.cos(47 * Math.PI / 180);
const proj = ([lon, lat]) => {
  const x = (lon - 28.5) * K, y = -(lat - 47.2);
  return [x * Math.cos(ROT) - y * Math.sin(ROT), (x * Math.sin(ROT) + y * Math.cos(ROT)) * SQUASH];
};
const raw = f => (f.geometry.type === 'Polygon' ? [f.geometry.coordinates] : f.geometry.coordinates).map(p => p[0]);
const all = geo.features.flatMap(f => raw(f).flat().map(proj));
const minX = Math.min(...all.map(p => p[0])), maxX = Math.max(...all.map(p => p[0]));
const minY = Math.min(...all.map(p => p[1])), maxY = Math.max(...all.map(p => p[1]));
const W = 560, S = W / (maxX - minX), H = Math.round((maxY - minY) * S);
const scr = p => [(p[0] - minX) * S, (p[1] - minY) * S];

const units = geo.features.map(f => {
  const key = f.properties.shapeName;
  const rs = raw(f).map(r => {
    const out = [];
    r.map(proj).map(scr).forEach(p => { const l = out[out.length - 1]; if (!l || Math.hypot(p[0] - l[0], p[1] - l[1]) > 1.1) out.push(p); });
    return out;
  }).filter(r => r.length > 3);
  const iBig = raw(f).reduce((bi, r, i, a) => (r.length > a[bi].length ? i : bi), 0);
  const ll = raw(f)[iBig], big = ll.map(proj).map(scr);
  const avg = (a, i) => a.reduce((s, p) => s + p[i], 0) / a.length;
  const name = NUME[key] || key;
  return { k: key, n: name, s: name.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-'),
    cx: +avg(big, 0).toFixed(1), cy: +avg(big, 1).toFixed(1), b: +Math.max(...rs.flat().map(p => p[1])).toFixed(1), t: +Math.min(...rs.flat().map(p => p[1])).toFixed(1),
    lon: +avg(ll, 0).toFixed(3), lat: +avg(ll, 1).toFixed(3),
    d: rs.map(r => 'M' + r.map(p => p[0].toFixed(1) + ' ' + p[1].toFixed(1)).join('L') + 'Z').join('') };
}).sort((a, b) => a.b - b.b);

const data = { w: W, h: H, units, races: curse.map(c => ({ n: c.nume, d: c.data, l: c.loc, u: c.unitate, t: c.tip === 'trail' ? 't' : 's', p: c.probe, x: c.nota || '' })) };
const tpl = fs.readFileSync(path.join(dir, 'interactiv/sablon.html'), 'utf8');
if (!tpl.includes('/*DATE*/null')) throw new Error('Lipsește marcajul /*DATE*/null din șablon');
fs.writeFileSync(path.join(dir, 'interactiv/index.html'), tpl.replace('/*DATE*/null', JSON.stringify(data)));
console.log(`interactiv/index.html: ${units.length} unități, ${curse.length} curse, hartă ${W}x${H}`);
