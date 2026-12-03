// Предлага грамажи за артикули без грамаж (напр. Лидл) по същата марка в другите вериги.
// Употреба: node match-grams.mjs <папка с CSV> [верига=lidl] [--write]
//   Без --write: показва предложенията. С --write: добавя ги в overrides.csv – като потвърдени („КЗП друга верига (авт.)“),
//   ако цената е в ±15% от поне 2 вериги, иначе като предположение („предп. (авт., …)“ – остава „≈“).
// Правило: марката (латиница или кирилица) и поне една дума от името съвпадат; приема се само ако цената
// на артикула отговаря (0,6–1,3 пъти) на точно една опаковка от другите вериги.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { loadOverrides, readDay, median } from './core.mjs';

const here = path.dirname(fileURLToPath(import.meta.url));
const args = process.argv.slice(2);
const csvDir = args[0]; const chain = args[1] && !args[1].startsWith('--') ? args[1] : 'lidl'; const write = args.includes('--write');
if (!csvDir) { console.error('Употреба: node match-grams.mjs <папка с CSV> [верига] [--write]'); process.exit(1); }
const ovFile = path.join(here, 'overrides.csv');
const overrides = loadOverrides(ovFile);
const { rows } = await readDay(csvDir, overrides, null);

const TR = [['dzh', 'дж'], ['zh', 'ж'], ['sh', 'ш'], ['ch', 'ч'], ['ts', 'ц'], ['ya', 'я'], ['yu', 'ю'], ['a', 'а'], ['b', 'б'], ['c', 'к'], ['d', 'д'], ['e', 'е'], ['f', 'ф'], ['g', 'г'], ['h', 'х'], ['i', 'и'], ['j', 'дж'], ['k', 'к'], ['l', 'л'], ['m', 'м'], ['n', 'н'], ['o', 'о'], ['p', 'п'], ['r', 'р'], ['s', 'с'], ['t', 'т'], ['u', 'у'], ['v', 'в'], ['w', 'у'], ['y', 'и'], ['z', 'з']];
const translit = w => { let s = w; for (const [a, b] of TR) s = s.split(a).join(b); return s; };
const GENERIC = new Set(['xxl', 'sk1', 'sk3', 'bds', 'bdc', 'znp', 'rfa', 'bio', 'premium', 'classic', 'gold', 'extra']);
const brandOf = name => {
  const w = (name.match(/[A-Za-z][A-Za-z'’.-]{2,}/g) || []).map(x => x.toLowerCase().replace(/[^a-z]/g, '')).filter(x => x.length >= 3 && !GENERIC.has(x));
  return w.length ? w[0] : null;
};
const words = n => new Set(n.toLowerCase().replace(/[^а-яa-z0-9 ]/g, ' ').split(/\s+/).filter(x => x.length >= 4 && /[а-я]/.test(x)).map(x => x.slice(0, 5)));

// артикулите на веригата без грамаж (по код)
const target = new Map();
for (const r of rows) if (r.chain === chain && r.assumed && !r.guess && !overrides.has(chain + '|' + r.code)) {
  const e = target.get(r.code) ?? { code: r.code, name: r.name, type: r.type, prices: [] };
  if (e.prices.length < 30) e.prices.push(r.price);
  target.set(r.code, e);
}
const others = rows.filter(r => r.chain !== chain && !r.assumed && !r.perKg);
const byType = {};
for (const r of others) (byType[r.type] ??= []).push(r);

const out = []; let sure = 0;
for (const e of target.values()) {
  const b = brandOf(e.name); if (!b) continue;
  const bRe = new RegExp(b + '|' + translit(b), 'i');
  const kw = words(e.name);
  const price = median(e.prices);
  const cand = (byType[e.type] || []).filter(r => bRe.test(r.name) && (!kw.size || [...words(r.name)].some(w => kw.has(w))));
  const g = {};
  for (const r of cand) { const k = +r.qty.toFixed(3); (g[k] ??= { chains: new Set(), prices: [], ex: r.name }).chains.add(r.chain); g[k].prices.push(r.price); }
  const opts = Object.entries(g).map(([q, v]) => ({ q: +q, n: v.chains.size, p: median(v.prices), ex: v.ex, ratio: price / median(v.prices) }));
  const fit = opts.filter(o => o.ratio >= 0.6 && o.ratio <= 1.3);
  const ok = fit.length === 1 && fit[0].n >= 1;
  if (ok) sure++;
  out.push({ ...e, price, brand: b, opts, pick: ok ? fit[0] : null });
}

for (const o of out) console.log(`${o.pick ? 'ДА ' : '   '}${o.code} | ${o.type} | ${o.name} | ${o.price} → ${o.opts.sort((a, b) => b.n - a.n).slice(0, 3).map(x => `${x.q} (${x.n} вер., ${x.p} €, ×${x.ratio.toFixed(2)})`).join('  ') || '—'}`);
console.log(`\nАртикули без грамаж: ${target.size}; с марка: ${out.length}; сигурни: ${sure}`);

if (write && sure) {
  const unitOf = t => ({ mlqko: 'l', 'mlqko-3': 'l', 'mlqko-15': 'l', olio: 'l', zehtin: 'l', 'ocet-vinen': 'l', 'ocet-qbalkov': 'l', voda: 'l', bira: 'l', 'vino-byalo': 'l', 'vino-cherveno': 'l', rakiya: 'l', preparat: 'l', 'pasta-zabi': 'l', shampoan: 'l', 'sapun-techen': 'l', toaletna: 'roll', chetka: 'br', 'mokri-karpi': 'br', 'qica-m': 'pc', 'qica-l': 'pc' }[t] || 'kg');
  const lines = ['# --- Автоматично по същата марка в другите вериги (match-grams.mjs, ' + new Date().toISOString().slice(0, 10) + ')'];
  for (const o of out) if (o.pick) lines.push([chain, o.code, o.pick.q, unitOf(o.type), o.pick.n >= 2 && o.pick.ratio >= 0.85 && o.pick.ratio <= 1.15 ? 'КЗП друга верига (авт.)' : 'предп. (авт., друга верига)', `${o.name.replace(/;/g, ',')} = ${o.pick.ex.replace(/;/g, ',')}`].join(';'));
  fs.appendFileSync(ovFile, '\n' + lines.join('\n') + '\n');
  console.log('Добавени в overrides.csv:', lines.length - 1);
}
