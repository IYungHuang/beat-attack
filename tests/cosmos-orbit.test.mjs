// 開場的真實軌道：克卜勒六要素（JPL 近似值）與月球平均軌道。純計算。
import test from 'node:test';
import assert from 'node:assert/strict';

await import('../src/cosmos.js');
const { PLANETS, helio, moonEcliptic, scaleAU, relLon, daysSinceJ2000 } = globalThis.BA.cosmos;
const near = (a, b, tol, msg) => assert.ok(Math.abs(a - b) <= tol, `${msg || ''} ${a} vs ${b}`);
const dist = (p) => Math.hypot(p.x, p.y, p.z);
const lon = (p) => Math.atan2(p.y, p.x);
const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));

test('公轉週期符合真實值', () => {
  const real = { mercury: 87.97, venus: 224.7, earth: 365.25, mars: 687, jupiter: 4332.6, saturn: 10759, uranus: 30687, neptune: 60190 };
  for (const [id, period] of Object.entries(real)) {
    const a = helio(id, 0), b = helio(id, period);
    assert.ok(Math.abs(wrap(lon(a) - lon(b))) < 0.03, `${id} returns after ${period} days`);
  }
});

test('距離落在近日點與遠日點之間（橢圓軌道）', () => {
  for (const p of PLANETS) {
    let min = Infinity, max = 0;
    const period = 360 / p.rate[3] * 36525;
    for (let k = 0; k < 400; k++) { const r = dist(helio(p.id, (k / 400) * period)); min = Math.min(min, r); max = Math.max(max, r); }
    near(min, p.el[0] * (1 - p.el[1]), p.el[0] * 0.01, `${p.id} perihelion`);
    near(max, p.el[0] * (1 + p.el[1]), p.el[0] * 0.01, `${p.id} aphelion`);
  }
});

test('克卜勒第二定律：水星在近日點比遠日點跑得快', () => {
  const p = PLANETS.find((x) => x.id === 'mercury'), period = 360 / p.rate[3] * 36525;
  let peri = 0, apo = 0, pr = Infinity, ar = 0;
  for (let k = 0; k < 400; k++) { const d = (k / 400) * period, r = dist(helio('mercury', d)); if (r < pr) { pr = r; peri = d; } if (r > ar) { ar = r; apo = d; } }
  const speed = (d) => Math.abs(wrap(lon(helio('mercury', d + 0.5)) - lon(helio('mercury', d - 0.5))));
  assert.ok(speed(peri) > speed(apo) * 1.8);
});

test('已知日期：地球在 2000-01-03 近日點附近、黃經約 100°', () => {
  const e = helio('earth', 2);
  near(dist(e), 0.983, 0.002, 'earth perihelion distance');
  near((lon(e) * 180) / Math.PI, 102.5, 2, 'earth longitude');
});

test('月相：2000-01-06 新月，月球在地球朝太陽那一側；約 14.8 天後滿月', () => {
  const newMoon = 2451550.26 - 2451545;
  // relLon：月球相對「太陽→地球」方向的角度。180° = 朝向太陽 = 新月
  const el = (d) => wrap(relLon(moonEcliptic(d).lon, lon(helio('earth', d))));
  near(Math.abs(el(newMoon)), Math.PI, 0.15, 'new moon');
  near(Math.abs(el(newMoon + 14.77)), 0, 0.2, 'full moon');
});

test('月球：恆星週期 27.32 天，傾角約 5°', () => {
  near(wrap(moonEcliptic(0).lon - moonEcliptic(27.32166).lon), 0, 0.02, 'sidereal');
  let m = 0;
  for (let d = 0; d < 28; d += 0.25) m = Math.max(m, Math.abs(moonEcliptic(d).lat));
  near((m * 180) / Math.PI, 5.145, 0.1, 'inclination');
});

test('壓縮距離：順序不變，地球固定為基準，遠處壓得更多', () => {
  const r = ['mercury', 'venus', 'earth', 'mars', 'jupiter', 'saturn', 'uranus', 'neptune'].map((id) => scaleAU(PLANETS.find((p) => p.id === id).el[0]));
  for (let i = 1; i < r.length; i++) assert.ok(r[i] > r[i - 1]);
  assert.ok(Math.abs(scaleAU(1) - 1) < 1e-9);
  assert.ok(scaleAU(30) < 12, 'neptune compressed');
});

test('日期換算：J2000 是 0', () => {
  assert.equal(daysSinceJ2000(Date.UTC(2000, 0, 1, 12)), 0);
  near(daysSinceJ2000(Date.UTC(2000, 0, 2, 12)), 1, 1e-9);
});
