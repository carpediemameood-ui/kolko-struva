// Проверка на промоциите: истинска, раздута или фалшива отстъпка.
// Употреба: node deals.mjs   (след build.mjs; ползва cache/pd/*.json.gz и cache/codes.json) -> ../web/deals.js
//
// Правило (като в директивата „Omnibus“ на ЕС): истинската отстъпка се мери спрямо НАЙ-НИСКАТА цена,
// която е била платима през 30-те дни преди началото на промоцията – не спрямо „старата цена“ на етикета.
//   истинска  – реалната отстъпка е поне 5% и не е с много по-малка от обявената
//   раздута   – обявената е с 10+ пункта по-голяма от реалната (често цената е вдигната малко преди промоцията)
//   фалшива   – реалната отстъпка е 2% или по-малко: същата или по-ниска цена е имало през последния месец
//   нова      – няма достатъчно история (по-малко от 10 дни данни преди промоцията)
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import { fileURLToPath } from 'node:url';
import { CHAINS, TYPES } from './catalog.mjs';
import { median, remapMerged } from './core.mjs';

const here = path.dirname(fileURLToPath(import.meta.url));
const pdDir = path.join(here, 'cache', 'pd');
const webDir = path.join(here, '..', 'web');
const files = fs.readdirSync(pdDir).filter(f => /^\d{4}-\d{2}-\d{2}\.json\.gz$/.test(f)).sort().slice(-91);
if (!files.length) { console.error('Няма дневни данни в cache/pd'); process.exit(1); }
const dates = files.map(f => f.slice(0, 10));
const days = files.map(f => remapMerged(JSON.parse(zlib.gunzipSync(fs.readFileSync(path.join(pdDir, f))).toString('utf8'))));   // слетите вериги – под общия номер
const T = days.length - 1, today = days[T];
const { codes } = JSON.parse(fs.readFileSync(path.join(here, 'cache', 'codes.json'), 'utf8'));
const typeIdx = Object.fromEntries(TYPES.map((t, i) => [t.id, i]));
// бързо развалящи се стоки: плодове и зеленчуци, хляб и тестени, прясно месо и риба, прясно и кисело мляко, извара
const PERISHABLE = new Set([...TYPES.filter(t => ['Плодове и зеленчуци', 'Хляб и тестени', 'Месо и риба'].includes(t.group)).map(t => t.id),
  'mlqko', 'mlqko-3', 'mlqko-15', 'kiselo', 'kiselo-2', 'kiselo-36', 'izvara']);

const items = []; const cnt = { real: 0, inflated: 0, fake: 0, new: 0 };
for (const [key, v] of Object.entries(today)) {
  const [reg, eff, share, stores] = v;
  if (share < 0.5 || !(eff < reg * 0.97)) continue;                 // промоцията е в поне половината магазини
  const claimed = 1 - eff / reg; if (claimed < 0.05) continue;
  // начало на текущата промоция
  // дни без данни от веригата (до 3 поред) не прекъсват промоцията
  let s = T;
  for (let i = T - 1, gap = 0; i >= 0; i--) { const d = days[i][key]; if (!d) { if (++gap > 3) break; continue; } if (d[2] >= 0.5) { s = i; gap = 0; } else break; }
  const startKnown = s > 0;
  const [chainIdx, code] = key.split('|');
  const ch = CHAINS[+chainIdx]; if (!ch) continue;
  const info = codes[ch.id + '|' + code]; if (!info) continue;
  // 30 дни преди началото; за бързо развалящите се стоки – 7 дни (чл. 15а от Закона за защита на потребителите)
  const W = info.t.some(t => PERISHABLE.has(t)) ? 7 : 30;
  const prior = []; for (let i = Math.max(0, s - W); i < s; i++) if (days[i][key]) prior.push(days[i][key]);
  const it = { c: +chainIdx, code, n: info.dn || info.n, t: typeIdx[info.t[0]], q: info.q, pk: info.pk, as: info.as, reg, eff, st: stores, since: startKnown ? dates[s] : null, cl: +(claimed * 100).toFixed(0), ...(W === 7 ? { w: 7 } : {}) };
  if (startKnown && (new Date(dates[T]) - new Date(dates[s])) / 864e5 > 30) it.long = 1;   // „промоция“ от над 30 дни = по-скоро новата редовна цена
  if (prior.length < (W === 7 ? 4 : 10)) { it.v = 'new'; cnt.new++; items.push(it); continue; }
  const ref = Math.min(...prior.map(p => p[1]));                     // най-ниската платима цена за 30 дни
  const regPrior = median(prior.map(p => p[0]));
  const real = 1 - eff / ref;
  it.ref = +ref.toFixed(2); it.re = +(real * 100).toFixed(0);
  // най-ниска цена за целия наличен период?
  let min90 = Infinity; for (let i = 0; i < T; i++) if (days[i][key]) min90 = Math.min(min90, days[i][key][1]);
  if (eff <= min90 + 1e-9) it.low = 1;
  // вдигната ли е „редовната“ цена преди промоцията?
  if (reg > regPrior * 1.08) {
    let up = null; for (let i = Math.max(0, s - 30); i <= T; i++) { const d = days[i][key]; if (d && d[0] > regPrior * 1.08) { up = dates[i]; break; } }
    it.up = up; it.upFrom = +regPrior.toFixed(2);
  }
  it.v = real <= 0.02 ? 'fake' : claimed - real >= 0.10 ? 'inflated' : real >= 0.05 ? 'real' : 'fake';
  cnt[it.v]++; items.push(it);
}
// подбор: истинските по реална отстъпка, подозрителните по разлика между обявена и реална
const pick = (v, n, key) => items.filter(i => i.v === v).sort(key).slice(0, n);
const out = [
  ...pick('real', 3000, (a, b) => b.re - a.re),
  ...pick('inflated', 3000, (a, b) => (b.cl - b.re) - (a.cl - a.re)),
  ...pick('fake', 3000, (a, b) => b.cl - a.cl),
  ...pick('new', 3000, (a, b) => b.cl - a.cl),
];
fs.writeFileSync(path.join(webDir, 'deals.js'), 'window.DEALS = ' + JSON.stringify({ date: dates[T], from: dates[0], days: dates.length, counts: cnt, items: out }) + ';\n');
console.log(`Промоции за ${dates[T]} (история ${dates.length} дни от ${dates[0]}): истински ${cnt.real}, раздути ${cnt.inflated}, фалшиви ${cnt.fake}, без история ${cnt.new} → web/deals.js (${Math.round(fs.statSync(path.join(webDir, 'deals.js')).size / 1024)} KB)`);
