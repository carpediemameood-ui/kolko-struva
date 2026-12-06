// Строи данните за калкулатора от отворените данни на КЗП (kolkostruva.bg/opendata).
// Употреба: node build.mjs <папка с разархивираните CSV> <дата YYYY-MM-DD>
// Резултат: ../web/data.js, ../web/prices-<град>.js, ../web/stores-<град>.js, ../web/history-<град>.js,
//           history/<дата>.json (запис за историята), cache/codes.json (за промоциите), cache/chains/*.json
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { CITIES, CHAINS, TYPES, UNIT_LABEL, SECTIONS } from './catalog.mjs';
import zlib from 'node:zlib';
import { loadOverrides, readDay, clean, aggregate, codeIndex, historyRecord, compileHistory, median, productDay } from './core.mjs';
import { buildProducts, chainItems } from './products.mjs';
import { buildProperDict, makeCleaner, cleanStore } from './names.mjs';

const here = path.dirname(fileURLToPath(import.meta.url));
const [csvDir, dateArg] = process.argv.slice(2);
if (!csvDir) { console.error('Употреба: node build.mjs <папка с CSV> <дата>'); process.exit(1); }
const webDir = path.join(here, '..', 'web');
const histDir = path.join(here, 'history');
const cacheDir = path.join(here, 'cache');
const chainDir = path.join(cacheDir, 'chains');
fs.mkdirSync(chainDir, { recursive: true });

const overrides = loadOverrides(path.join(here, 'overrides.csv'));
const { rows, stats } = await readDay(csvDir, overrides, dateArg);
clean(rows, stats);

// професионално изписване: речник на марките и местата от имената на деня, после почистване на всяко име (веднъж)
const uniqNames = [...new Set(rows.map(r => r.name))];
const properDict = buildProperDict(uniqNames);
fs.writeFileSync(path.join(cacheDir, 'proper.json'), JSON.stringify(properDict));
const cleanName = makeCleaner(properDict);
const shown = new Map();
for (const n of uniqNames) { let c = n; try { c = cleanName(n) || n; } catch { /* при грешка остава името от КЗП */ } shown.set(n, c); }
for (const r of rows) r.dn = shown.get(r.name);

const { prices, stores } = aggregate(rows);
// адресите на магазините: „Билла 101 СОФИЯ БУЛ.БЪЛГАРИЯ 55“ -> „бул. България 55“
// постоянен номер на всеки магазин (избраните „Моите магазини“ и линковете не бива да се разместват,
// когато магазин отвори или затвори): номерата се пазят в cache/store-ids.json и само се добавят
const idsFile = path.join(cacheDir, 'store-ids.json');
const storeIds = fs.existsSync(idsFile) ? JSON.parse(fs.readFileSync(idsFile, 'utf8')) : {};
const shops = {};
const shortShop = s => { const n = String(s).split(/\s+-\s*|,/)[0].trim().replace(/^(?:смесен |хранителен )?(?:магазин|супермаркет)\s+/i, '').replace(/["„“]/g, '').trim(); return n.length >= 2 && n.length <= 28 && !/^(?:смесен |хранителен )?(?:магазин|супермаркет)$/i.test(n) ? n : null; };   // „Смесен магазин“ не казва нищо
for (const c of CITIES) {
  const S = stores[c.code]; const ids = storeIds[c.code] ??= {};
  let next = Object.values(ids).reduce((m, v) => Math.max(m, v + 1), 0);
  const map = S.list.map(([ch, s]) => { const k = ch + '|' + s; if (ids[k] == null) ids[k] = next++; return ids[k]; });
  const list = new Array(S.list.length ? Math.max(...map) + 1 : 0).fill(null);
  S.list.forEach(([ch, s], i) => { const co = CHAINS.find(x => x.id === ch); list[map[i]] = [ch, cleanStore(s, co?.name, c.name, co?.prefix)]; });
  const p = {};
  for (const [t, byIdx] of Object.entries(S.p)) { p[t] = {}; for (const [i, v] of Object.entries(byIdx)) p[t][map[+i]] = v; }
  S.list = list; S.p = p;
  // фирми без обща табела (5 магазина с различни имена в Радомир): имената на магазините им в града
  for (const [ch, s] of list.filter(Boolean)) if (CHAINS.find(x => x.id === ch)?.shopNames) { const n = shortShop(s); if (n) ((shops[ch] ??= {})[c.code] ??= new Set()).add(n); }
}
if (dateArg) fs.writeFileSync(idsFile, JSON.stringify(storeIds));

// история: само реално подадените за деня данни + сглобяване на последните 90 дни
let histDays = 0;
if (dateArg) {
  fs.mkdirSync(histDir, { recursive: true });
  fs.writeFileSync(path.join(histDir, dateArg + '.json'), JSON.stringify(historyRecord(prices)));
  const pdDir = path.join(cacheDir, 'pd'); fs.mkdirSync(pdDir, { recursive: true });
  fs.writeFileSync(path.join(pdDir, dateArg + '.json.gz'), zlib.gzipSync(JSON.stringify(productDay(rows, CHAINS))));
  histDays = compileHistory(histDir, webDir, 90);
}

// верига без файл за деня: ползват се последните ѝ данни до 7 дни назад (с отбелязана дата)
const missing = new Set(stats.missingChains || []);
for (const ch of CHAINS) {
  if (ch.merge) continue;   // слятата верига няма свои данни
  const f = path.join(chainDir, ch.id + '.json');
  if (!missing.has(ch.id)) {
    const part = {};
    for (const c of CITIES) for (const t of TYPES) { const e = prices[c.code][t.id][ch.id]; if (e) (part[c.code] ??= {})[t.id] = e; }
    if (Object.keys(part).length && dateArg) fs.writeFileSync(f, JSON.stringify({ date: dateArg, prices: part }));
  } else if (fs.existsSync(f) && dateArg) {
    const old = JSON.parse(fs.readFileSync(f, 'utf8'));
    const age = (new Date(dateArg) - new Date(old.date)) / 864e5;
    if (age > 0 && age <= 7) {
      for (const [city, byT] of Object.entries(old.prices)) for (const [t, e] of Object.entries(byT)) if (prices[city]?.[t]) prices[city][t][ch.id] = { ...e, old: old.date };
      (stats.carried ??= []).push(ch.id + ':' + old.date);
    }
  }
}

const data = {
  generated: new Date().toISOString(), date: dateArg || null, source: 'КЗП – kolkostruva.bg/opendata',
  cities: CITIES, chains: CHAINS.map(({ id, name, online, note, merge, prefix }) => ({ id, name, online: !!online, note: note || null,
    // търговецът по данните на КЗП (фирмата зад табелата); при слети вериги – всички фирми
    company: [prefix, ...CHAINS.filter(x => x.merge === id).map(x => x.prefix)].map(p => (p.match(/\(([^)]+)\)\s*$/) || [, p])[1].trim()).join(', '),
    ...(merge ? { merge } : {}), ...(shops[id] ? { shops: Object.fromEntries(Object.entries(shops[id]).map(([k, v]) => [k, [...v].slice(0, 6)])) } : {}) })),
  types: TYPES.map(t => ({ id: t.id, name: t.name, group: t.group, sec: t.sec, unit: t.unit, unitLabel: UNIT_LABEL[t.unit], basket: t.basket })),
  sections: SECTIONS,
  stats,
};
fs.writeFileSync(path.join(webDir, 'data.js'), 'window.DATA = ' + JSON.stringify(data) + ';\n');
// цените по град: отделен файл за всеки град (страницата зарежда само избрания)
for (const c of CITIES) {
  fs.writeFileSync(path.join(webDir, `prices-${c.code}.js`), `window.PRICES=window.PRICES||{};window.PRICES['${c.code}']=` + JSON.stringify(prices[c.code]) + ';\n');
}
// цени по отделни магазини
for (const c of CITIES) {
  const s = stores[c.code];
  fs.writeFileSync(path.join(webDir, `stores-${c.code}.js`), `window.STORES=window.STORES||{};window.STORES['${c.code}']=` + JSON.stringify({ date: dateArg || null, list: s.list, p: s.p }) + ';\n');
}
// конкретни продукти (марка + грамаж) с цените им във всяка верига – отделен файл за всеки град
// артикулите на всяка верига се пазят; верига без файл за деня (Билла и Кауфланд пропускат около всеки 4-ти ден)
// влиза с последните си артикули до 7 дни назад, иначе продуктите ѝ изчезват от каталога за деня
const carry = {};
for (const ch of CHAINS) {
  if (ch.merge) continue;
  const f = path.join(chainDir, ch.id + '.items.json.gz');
  if (!missing.has(ch.id)) {
    const items = chainItems(rows, ch.id);
    if (Object.keys(items).length && dateArg) fs.writeFileSync(f, zlib.gzipSync(JSON.stringify({ date: dateArg, items })));
  } else if (fs.existsSync(f) && dateArg) {
    const old = JSON.parse(zlib.gunzipSync(fs.readFileSync(f)).toString('utf8'));
    const age = (new Date(dateArg) - new Date(old.date)) / 864e5;
    if (age > 0 && age <= 7) carry[ch.id] = old;
  }
}
const products = buildProducts(rows, CITIES.map(c => c.code), properDict, carry);
for (const c of CITIES) {
  fs.writeFileSync(path.join(webDir, `products-${c.code}.js`), `window.PRODUCTS=window.PRODUCTS||{};window.PRODUCTS['${c.code}']=` + JSON.stringify(products[c.code]) + ';\n');
}
stats.products = Object.fromEntries(CITIES.map(c => [c.code, products[c.code].p.length]));
// индекс по код на артикула (за промоциите)
const codes = codeIndex(rows);
fs.writeFileSync(path.join(cacheDir, 'codes.json'), JSON.stringify({ date: dateArg || null, codes }));
// оригиналните имена от КЗП (показват се в картата на продукта за прозрачност) – само където се различават от изписаното
const chainNo = Object.fromEntries(CHAINS.map((c, i) => [c.id, i]));
const simple = s => s.toLowerCase().replace(/[^a-zа-я0-9]+/g, '');
// по един файл на верига (web/kzp/<номер>.js), за да се сваля само нужното за отворения продукт
const raw = {};
for (const [k, e] of Object.entries(codes)) if (e.dn && simple(e.dn) !== simple(e.n)) { const [ch, code] = k.split('|'); (raw[chainNo[ch]] ??= {})[chainNo[ch] + '|' + code] = e.n; }
// веригите без файл за деня: имената от последните им артикули (иначе картата на продукта търси липсващ файл)
for (const [ch, c] of Object.entries(carry)) for (const list of Object.values(c.items)) for (const [code, name, dn] of list) if (dn && simple(dn) !== simple(name)) (raw[chainNo[ch]] ??= {})[chainNo[ch] + '|' + code] = name;
const kzpDir = path.join(webDir, 'kzp');
fs.rmSync(kzpDir, { recursive: true, force: true }); fs.mkdirSync(kzpDir, { recursive: true });
for (const [ci, m] of Object.entries(raw)) fs.writeFileSync(path.join(kzpDir, ci + '.js'), 'window.RAWN=window.RAWN||{};Object.assign(window.RAWN,' + JSON.stringify(m) + ');\n');
fs.rmSync(path.join(webDir, 'names-kzp.js'), { force: true });
stats.cleanedNames = Object.values(raw).reduce((a, m) => a + Object.keys(m).length, 0);

// за търсачките: robots.txt и карта на сайта (адресът се сменя чрез SITE_URL при собствен домейн)
const SITE = (process.env.SITE_URL || 'https://carpediemameood-ui.github.io/kolko-struva/').replace(/\/?$/, '/');
const lastmod = dateArg || new Date().toISOString().slice(0, 10);
fs.writeFileSync(path.join(webDir, 'robots.txt'), `User-agent: *\nAllow: /\n\nSitemap: ${SITE}sitemap.xml\n`);
fs.writeFileSync(path.join(webDir, 'sitemap.xml'), `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
  <url><loc>${SITE}</loc><lastmod>${lastmod}</lastmod><changefreq>daily</changefreq><priority>1.0</priority></url>
  <url><loc>${SITE}pravna-informatsiya.html</loc><lastmod>${lastmod}</lastmod><changefreq>monthly</changefreq><priority>0.3</priority></url>
</urlset>
`);

console.log(JSON.stringify(stats, null, 1));
const kb = f => Math.round(fs.statSync(path.join(webDir, f)).size / 1024);
console.log(`Записан web/data.js ${kb('data.js')} KB; цени: ${CITIES.map(c => kb(`prices-${c.code}.js`) + ' KB').join(', ')}; магазини: ${CITIES.map(c => kb(`stores-${c.code}.js`) + ' KB').join(', ')}; продукти: ${CITIES.map(c => kb(`products-${c.code}.js`) + ' KB').join(', ')}; история: ${histDays} дни`);

// ---- по избор: списък на артикулите на една верига (за попълване на overrides.csv)
// DUMP_CHAIN=lidl DUMP_OUT=файл.csv node build.mjs ...
if (process.env.DUMP_CHAIN) {
  const g = {};
  for (const r of rows.filter(x => x.chain === process.env.DUMP_CHAIN)) {
    const p = g[r.code] ??= { type: r.type, name: r.name, qty: r.qty, perKg: r.perKg, assumed: r.assumed, effs: [], stores: new Set() };
    p.effs.push(r.price); p.stores.add(r.store);
  }
  const lines = ['код;вид;име;цена (медиана);магазини;количество;за кг;предположено'];
  for (const [code, p] of Object.entries(g).sort((a, b) => a[1].type.localeCompare(b[1].type) || a[1].name.localeCompare(b[1].name)))
    lines.push([code, p.type, p.name.replace(/;/g, ','), median(p.effs).toFixed(2), p.stores.size, p.qty, p.perKg ? 1 : 0, p.assumed ? 1 : 0].join(';'));
  fs.writeFileSync(process.env.DUMP_OUT, '﻿' + lines.join('\n'));
  console.log('Списък:', process.env.DUMP_OUT, lines.length - 1, 'артикула');
}
