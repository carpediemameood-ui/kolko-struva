// История на цените.
//   node history-day.mjs <папка с CSV> <дата>   – обработва един минал ден и пише history/<дата>.json
//   node history-day.mjs --compile               – сглобява web/history-<град>.js от последните 90 дни
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import zlib from 'node:zlib';
import { CHAINS } from './catalog.mjs';
import { loadOverrides, readDay, clean, aggregate, historyRecord, compileHistory, productDay } from './core.mjs';

const here = path.dirname(fileURLToPath(import.meta.url));
const histDir = path.join(here, 'history');
const webDir = path.join(here, '..', 'web');
const [a, date] = process.argv.slice(2);

if (a === '--compile') {
  console.log('Дни в историята:', compileHistory(histDir, webDir, 90));
} else {
  if (!a || !date) { console.error('Употреба: node history-day.mjs <папка с CSV> <дата>'); process.exit(1); }
  const overrides = loadOverrides(path.join(here, 'overrides.csv'));
  const { rows, stats } = await readDay(a, overrides, date);
  clean(rows, stats);
  const { prices } = aggregate(rows);
  fs.mkdirSync(histDir, { recursive: true });
  fs.writeFileSync(path.join(histDir, date + '.json'), JSON.stringify(historyRecord(prices)));
  const pdDir = path.join(here, 'cache', 'pd'); fs.mkdirSync(pdDir, { recursive: true });
  fs.writeFileSync(path.join(pdDir, date + '.json.gz'), zlib.gzipSync(JSON.stringify(productDay(rows, CHAINS))));
  console.log(date, 'редове', stats.rowsRead, 'разпознати', stats.matched, stats.missingChains ? 'липсват: ' + stats.missingChains.join(',') : '');
}
