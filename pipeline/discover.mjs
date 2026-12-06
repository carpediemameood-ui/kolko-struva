// Открива нови вериги и градове в данните на КЗП и ги добавя в chains.json и cities.json.
// Употреба: node discover.mjs <папка с CSV>   (пуска се преди build.mjs; update.ps1 го прави автоматично)
import fs from 'node:fs';
import path from 'node:path';
import readline from 'node:readline';
import { updateChains, updateCities, prefixOf } from './registry.mjs';
import { parseLine, NOT_A_STORE } from './core.mjs';
import { updateSettlements } from './settlements.mjs';

const dir = process.argv[2];
if (!dir) { console.error('Употреба: node discover.mjs <папка с CSV>'); process.exit(1); }
const files = fs.readdirSync(dir).filter(f => /\.csv$/i.test(f));
const rowCounts = {}, catCounts = {}, perFileStores = {};
for (const f of files) {
  const p = prefixOf(f); const cats = new Set(); const stores = {}; let n = 0, first = true;
  const rl = readline.createInterface({ input: fs.createReadStream(path.join(dir, f), 'utf8') });
  for await (const line of rl) {
    if (first) { first = false; continue; }
    const r = parseLine(line); if (r.length !== 7) continue;
    n++; cats.add(r[4]); if (!NOT_A_STORE.test(r[1])) (stores[r[0]] ??= new Set()).add(r[1]);   // складовете не са магазини
  }
  rowCounts[p] = n; catCounts[p] = cats.size; perFileStores[p] = stores;
}
const chains = updateChains(files, rowCounts, 20, catCounts);
// градове: магазини само на включените вериги без дрогериите
const included = new Set(chains.filter(c => !c.drogerie && !c.online).map(c => c.prefix));
const storesByCity = {};
for (const [p, byCity] of Object.entries(perFileStores)) if (included.has(p)) for (const [city, set] of Object.entries(byCity)) for (const s of set) (storesByCity[city] ??= new Set()).add(p + '|' + s);
// имената на магазините без префикса на веригата (за разпознаване на града)
const named = Object.fromEntries(Object.entries(storesByCity).map(([c, set]) => [c, new Set([...set].map(x => x.split('|').slice(1).join('|')))]));
const settlements = await updateSettlements();
const cities = updateCities(named, 1, settlements);   // всички населени места с поне един магазин за храни
console.log(`Вериги: ${chains.length}; градове: ${cities.length}`);
for (const c of cities) if (/^ЕКАТТЕ/.test(c.name)) console.log('  без име:', c.code, c.stores, 'магазина');
