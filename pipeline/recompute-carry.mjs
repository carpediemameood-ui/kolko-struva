// Пресмята наново пренесените данни на верига (cache/chains/<верига>.json и .items.json.gz) с текущия код.
// Нужно след промяна в правилата (parseQty, видове, имена), когато веригата е пропуснала деня:
// иначе до следващия ѝ файл сайтът показва цените ѝ, пресметнати по старите правила.
// Употреба: node recompute-carry.mjs <папка с CSV за деня на пренесените данни> <дата> <верига> [--write]
// Без --write само показва какво се променя. Записва в cache/chains/; в облака – в клона „data“.
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import { fileURLToPath } from 'node:url';
import { CITIES, TYPES } from './catalog.mjs';
import { loadOverrides, readDay, clean, aggregate } from './core.mjs';
import { chainItems } from './products.mjs';
import { buildProperDict, makeCleaner } from './names.mjs';

const here = path.dirname(fileURLToPath(import.meta.url));
const [csvDir, date, chainId] = process.argv.slice(2);
if (!chainId) { console.error('Употреба: node recompute-carry.mjs <папка с CSV> <дата> <верига> [--write]'); process.exit(1); }
const dir = path.join(here, 'cache', 'chains');
const f = path.join(dir, chainId + '.json');
const old = JSON.parse(fs.readFileSync(f, 'utf8'));
if (old.date !== date) throw new Error(`пренесените данни на ${chainId} са от ${old.date}, не от ${date}`);

// същите стъпки като в build.mjs
const { rows, stats } = await readDay(csvDir, loadOverrides(path.join(here, 'overrides.csv')), date);
clean(rows, stats);
if ((stats.missingChains || []).includes(chainId)) throw new Error(`${chainId} няма файл за ${date}`);
const uniq = [...new Set(rows.map(r => r.name))];
const cleanName = makeCleaner(buildProperDict(uniq));
const shown = new Map(); for (const n of uniq) { let c = n; try { c = cleanName(n) || n; } catch { /* остава името от КЗП */ } shown.set(n, c); }
for (const r of rows) r.dn = shown.get(r.name);
const { prices } = aggregate(rows);

const part = {};
for (const c of CITIES) for (const t of TYPES) { const e = prices[c.code][t.id][chainId]; if (e) (part[c.code] ??= {})[t.id] = e; }
const items = chainItems(rows, chainId);
console.log(`${chainId} ${date}: ${Object.keys(part).length} места (преди ${Object.keys(old.prices).length})`);
// видовете, при които типичната цена за единица се мени с над 5%
const ch = {};
for (const [city, byT] of Object.entries(part)) for (const [t, e] of Object.entries(byT)) {
  const o = old.prices[city]?.[t]; if (o && Math.abs(e.typ / o.typ - 1) > 0.05) (ch[t] ??= []).push(`${o.typ}→${e.typ}`);
}
for (const [t, l] of Object.entries(ch)) console.log(`  ${t}: ${l.length} места, напр. ${l[0]}`);

if (process.argv.includes('--write')) {
  fs.writeFileSync(f, JSON.stringify({ date, prices: part }));
  fs.writeFileSync(path.join(dir, chainId + '.items.json.gz'), zlib.gzipSync(JSON.stringify({ date, items })));
  console.log('Записано в cache/chains/');
}
