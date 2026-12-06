// Координати на магазините за „Най-близо до мен“ (след build.mjs).
// 1) адресът на магазина -> OpenStreetMap Nominatim (структурирано търсене: улица + номер, град), най-много 1 заявка в секунда;
// 2) уточняване: ако наблизо в OpenStreetMap има магазин на същата верига, се взима неговата точка;
// 3) web/geo.js: { cities: {код: [шир, дълж]}, s: {код: {номер на магазина: [шир, дълж, точност]}} }.
// Точност: 's' – точката на магазина в OSM; 'b' – сградата по адреса; 'r' – улицата (без номер или далечен номер).
// Резултатите се пазят (cache/geo.json, а начален запас – geo.json), затова всяка нощ се търсят само новите магазини (GEO_MAX).
// Употреба: node geocode.mjs   ·   GEO_MAX=2000 node geocode.mjs (първоначално попълване)
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const web = path.join(here, '..', 'web');
const SEED = path.join(here, 'geo.json'), CACHE = path.join(here, 'cache', 'geo.json'), OSM = path.join(here, 'cache', 'osm-shops.json');
const UA = 'kolko-struva/1.0 (+https://github.com/carpediemameood-ui/kolko-struva)';
const MAX = +(process.env.GEO_MAX || 150);
const sleep = ms => new Promise(r => setTimeout(r, ms));
const readJson = f => { try { return JSON.parse(fs.readFileSync(f, 'utf8')); } catch { return null; } };

// ---------- данните на сайта: населени места и магазини (почистените имена/адреси)
const W = {}; const run = f => new Function('window', fs.readFileSync(path.join(web, f), 'utf8'))(W);
run('data.js'); const D = W.DATA;
const stores = [];   // { city, cityName, idx, chain, name }
for (const c of D.cities) {
  const f = `stores-${c.code}.js`; if (!fs.existsSync(path.join(web, f))) continue; run(f);
  W.STORES[c.code].list.forEach((e, idx) => { if (e) stores.push({ city: c.code, cityName: c.name, mun: c.mun, idx, chain: e[0], name: e[1] }); });
}

// ---------- кеш с намерените адреси: ключ „верига|град|адрес“
const geo = { ...(readJson(SEED) || {}), ...(readJson(CACHE) || {}) };
const key = s => `${s.chain}|${s.city}|${s.name}`;

// адресът за търсене: „ул. Козлодуй № 46, вх. Б“ -> улица „Козлодуй 46“
const streetOf = n => {
  let s = String(n).replace(/["„“”]/g, '').replace(/№\s*/g, '').replace(/\bNo\.?\s*/g, '').replace(/\s*\(.*?\)\s*/g, ' ');
  s = s.split(/\s+-\s+/).find(p => /\d/.test(p) && /[А-Яа-я]{3}/.test(p)) || s;              // „City Center - бул. Велики Преслав 28“
  s = s.replace(/,\s*(вход|вх\.|етаж|ет\.|ап\.|бл\.|блок|партер|магазин|търговски|тц|мол).*$/i, '');
  s = s.replace(/^.*?(?=(ул\.|улица|бул\.|булевард|пл\.|площад)\s)/i, '');                  // каквото е преди „ул.“
  s = s.replace(/^(ул\.|улица|бул\.|булевард|пл\.|площад)\s*/i, '').replace(/\s+/g, ' ').trim();
  return /[А-Яа-я]{3}/.test(s) ? s : null;
};

async function nominatim(params, all) {
  const u = 'https://nominatim.openstreetmap.org/search?' + new URLSearchParams({ limit: '1', ...params, format: 'jsonv2', countrycodes: 'bg', 'accept-language': 'bg' });
  for (let i = 0; i < 3; i++) {
    try {
      const r = await fetch(u, { headers: { 'User-Agent': UA }, signal: AbortSignal.timeout(30000) });
      await sleep(1150);                                                                      // правилото на Nominatim: най-много 1 заявка в секунда
      if (r.status === 429 || r.status >= 500) { await sleep(5000); continue; }
      if (!r.ok) return null;
      const j = await r.json(); return all ? j : j[0] || null;
    } catch { await sleep(3000); }
  }
  return null;
}

const dist = (a, b, c, d) => { const R = 6371e3, r = x => x * Math.PI / 180; const x = r(d - b) * Math.cos(r((a + c) / 2)), y = r(c - a); return Math.sqrt(x * x + y * y) * R; };
// магазин по-далеч от центъра = намерена е улица със същото име другаде; границата е според големината на мястото
const storesIn = {}; for (const s of stores) storesIn[s.city] = (storesIn[s.city] || 0) + 1;
const maxd = code => (code === '68134' ? 15000 : (storesIn[code] || 0) >= 30 ? 10000 : 5000);
const saveCache = () => { fs.mkdirSync(path.dirname(CACHE), { recursive: true }); fs.writeFileSync(CACHE, JSON.stringify(geo)); };

// центърът на всяко населено място (веднъж): за проверка на намерените адреси и за търсене само в неговите граници
let asked = 0, found = 0;
const cityOf = {}; for (const c of D.cities) cityOf[c.code] = c;
// търсене само сред населените места и проверка на областта („Самоков“ не е ул. „Самоков“ в София;
// в OSM областите са „Софийска“ и „София-град“, а в КЗП – „София“ и „София (столица)“)
const OSM_STATE = { 'София': 'Софийска', 'София (столица)': 'София-град' };
async function center(code) {
  const ck = '@city|' + code; if (geo[ck] !== undefined) return geo[ck] || null;
  const c = cityOf[code]; const want = OSM_STATE[c.obl] || c.obl;
  const list = await nominatim({ q: c.name, featureType: 'settlement', addressdetails: '1', limit: '6' }, true); asked++;
  const hit = (list || []).find(j => !want || j.address?.state === want) || null;
  geo[ck] = hit ? [+(+hit.lat).toFixed(5), +(+hit.lon).toFixed(5)] : 0; return geo[ck] || null;
}
const near = (hit, cen, code) => !cen || dist(+hit.lat, +hit.lon, cen[0], cen[1]) <= maxd(code);
const bounded = (q, cen) => nominatim({ q, viewbox: `${cen[1] - 0.2},${cen[0] + 0.15},${cen[1] + 0.2},${cen[0] - 0.15}`, bounded: '1' });

async function locate(s) {
  const cen = await center(s.city);
  const st = streetOf(s.name);
  const free = String(s.name).replace(/["„“”]/g, '').replace(/№\s*/g, '').replace(/\bNo\.?\s*/g, '').replace(/,\s*(вход|вх\.|етаж|ет\.|ап\.).*$/i, '');
  const ok = (hit, q) => (hit && near(hit, cen, s.city) ? [hit, q] : null);
  const rank = hit => (+hit.place_rank >= 28 ? 'b' : 'r');
  let r = null;
  if (st) {
    let h = await nominatim({ street: st, city: s.cityName, country: 'България' }); r = h && ok(h, rank(h));
    if (!r && /\d/.test(st)) { h = await nominatim({ street: st.replace(/\s+\d+\s*[А-Яа-яA-Za-z]?\s*$/, ''), city: s.cityName, country: 'България' }); r = h && ok(h, 'r'); }
  }
  // свободно търсене само в границите на града (булевардите в OSM са с „бул.“ в името)
  if (!r && cen && /[А-Яа-я]{3}/.test(free)) { const h = await bounded(free, cen); r = h && ok(h, rank(h)); }
  if (!r && cen && st) { const h = await bounded(st.replace(/\s+\d+\s*[А-Яа-яA-Za-z]?\s*$/, ''), cen); r = h && ok(h, 'r'); }
  return r;
}

// нови магазини, неоткрити досега (0) и такива, намерени далеч от града си – с GEO_RETRY=1
for (const s of stores) {
  if (asked >= MAX) break;
  const k = key(s); const g = geo[k];
  let redo = g === undefined;
  // GEO_RETRY=1: неоткритите и далечните; GEO_RETRY=far: само далечните от центъра
  if (!redo && process.env.GEO_RETRY) { const cen = await center(s.city); redo = (process.env.GEO_RETRY === '1' && !g) || (g && cen && dist(g[0], g[1], cen[0], cen[1]) > maxd(s.city)); }
  if (!redo) continue;
  asked++;
  const r = await locate(s);
  geo[k] = r ? [+(+r[0].lat).toFixed(5), +(+r[0].lon).toFixed(5), r[1]] : 0;                // 0 = търсено, не е намерено (не се търси всяка нощ)
  if (r) found++;
  if (asked % 25 === 0) saveCache();
}
saveCache();

// ---------- магазините на веригите в OpenStreetMap (веднъж седмично)
const BRAND = {
  lidl: /lidl|лидл/i, kaufland: /kaufland|кауфланд/i, billa: /billa|била/i, tmarket: /t[\s-]?market|т[\s-]?маркет/i, fantastico: /fantastico|фантастико/i,
  minimart: /minimart|минимарт/i, cba: /(^|\s)cba(\s|$)|бурлекс|burleks|цба/i, kome: /коме|kome/i, metro: /^metro|^метро/i, 'dm-balgariya': /^dm(\s|$)|dm-drogerie|^дм(\s|$)/i,
  'lilly-drogerie': /lilly|лили/i, avanti: /аванти|avanti/i, patsoni: /пацони|pazzoni|patsoni/i, kam: /^(kam|кам)(\s|$)/i, bulmag: /bulmag|булмаг/i,
  'magazini-dar': /(^|\s)дар(\s|$)|dar market/i, 'sibies-market': /сибиес/i, hitmax: /hit[\s-]?max|хит[\s-]?макс/i, ebag: /ebag/i,
};
// публичният Overpass не е за автоматични нощни заявки: точките се теглят само при изрично обновяване (OSM_REFRESH=1)
// и се пазят в osm-shops.json в проекта
const OSM_SEED = path.join(here, 'osm-shops.json');
let osm = readJson(OSM) || readJson(OSM_SEED);
if (process.env.OSM_REFRESH === '1') {
  const ql = '[out:json][timeout:180];area["ISO3166-1"="BG"][admin_level=2]->.a;nwr(area.a)["shop"~"^(supermarket|convenience|chemist|wholesale|department_store|variety_store|cosmetics|general|food)$"];out center tags;';
  for (let i = 0, wait = 30000; i < 5; i++, wait *= 2) try {   // сървърът често е зает: нов опит след 30 с, 60 с, 120 с…
    const r = await fetch('https://overpass-api.de/api/interpreter', { method: 'POST', headers: { 'User-Agent': UA, 'Content-Type': 'application/x-www-form-urlencoded' }, body: 'data=' + encodeURIComponent(ql), signal: AbortSignal.timeout(240000) });
    if (!r.ok) { console.log('Overpass', r.status, '– нов опит след', wait / 1000, 'с'); await sleep(wait); continue; }
    {
      const j = await r.json(); const pts = [];
      for (const e of j.elements || []) {
        const lat = e.lat ?? e.center?.lat, lon = e.lon ?? e.center?.lon; if (lat == null) continue;
        const nm = [e.tags?.brand, e.tags?.name, e.tags?.['name:bg'], e.tags?.operator].filter(Boolean).join(' | ');
        const ch = Object.keys(BRAND).find(id => BRAND[id].test(nm)); if (ch) pts.push([ch, +lat.toFixed(5), +lon.toFixed(5)]);
      }
      osm = { fetched: new Date().toISOString(), pts }; fs.writeFileSync(OSM, JSON.stringify(osm)); fs.writeFileSync(OSM_SEED, JSON.stringify(osm));
      break;
    }
  } catch { await sleep(wait); }
}

// ---------- уточняване и файлът за сайта
const byChain = {}; for (const [ch, lat, lon] of osm?.pts || []) (byChain[ch] ??= []).push([lat, lon]);
const out = { s: {}, cities: {}, src: '© OpenStreetMap contributors (ODbL)' };
const used = new Set(); let snapped = 0, placed = 0;
// първо сградите (по-точни), после улиците – една точка от OSM за един магазин
// без точки далеч от града си (за всеки случай – и при стари записи в кеша)
const cenOf = code => geo['@city|' + code] || null;
const order = stores.map(s => ({ s, g: geo[key(s)] })).filter(x => x.g && (!cenOf(x.s.city) || dist(x.g[0], x.g[1], cenOf(x.s.city)[0], cenOf(x.s.city)[1]) <= maxd(x.s.city))).sort((a, b) => (a.g[2] === 'b' ? 0 : 1) - (b.g[2] === 'b' ? 0 : 1));
for (const { s, g } of order) {
  let [lat, lon, q] = g;
  const lim = q === 'b' ? 250 : 900; let best = null, bd = lim;
  for (const p of byChain[s.chain] || []) { const k = p.join(','); if (used.has(k)) continue; const d0 = dist(lat, lon, p[0], p[1]); if (d0 < bd) { bd = d0; best = p; } }
  if (best) { used.add(best.join(',')); [lat, lon] = best; q = 's'; snapped++; }
  (out.s[s.city] ??= {})[s.idx] = [lat, lon, q]; placed++;
}
// магазини, чийто адрес не се намира: ако в мястото е останала точно една свободна точка на веригата в OSM
// и точно един такъв магазин на веригата – това е той
const grp = {}; for (const s of stores) if (!out.s[s.city]?.[s.idx]) (grp[s.city + '|' + s.chain] ??= []).push(s);
for (const list of Object.values(grp)) {
  if (list.length !== 1) continue; const s = list[0]; const cen = cenOf(s.city); if (!cen) continue;
  const free = (byChain[s.chain] || []).filter(p => !used.has(p.join(',')) && dist(p[0], p[1], cen[0], cen[1]) <= maxd(s.city));
  if (free.length === 1) { used.add(free[0].join(',')); (out.s[s.city] ??= {})[s.idx] = [free[0][0], free[0][1], 's']; placed++; snapped++; }
}
// център на населеното място: от OpenStreetMap, иначе медиана на магазините му
for (const [c, m] of Object.entries(out.s)) { const v = Object.values(m); const med = a => a.sort((x, y) => x - y)[a.length >> 1]; out.cities[c] = cenOf(c) || [med(v.map(x => x[0])), med(v.map(x => x[1]))]; }
fs.writeFileSync(path.join(web, 'geo.js'), 'window.GEO = ' + JSON.stringify(out) + ';\n');
const q = { s: 0, b: 0, r: 0 }; for (const m of Object.values(out.s)) for (const v of Object.values(m)) q[v[2]]++;
console.log(`Координати: ${placed} от ${stores.length} магазина (точка на магазина ${q.s}, сграда ${q.b}, улица ${q.r}); търсени сега ${asked}, намерени ${found}; OSM точки ${osm?.pts?.length || 0} → web/geo.js`);
