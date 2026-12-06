// История на цената на всеки артикул за последните 90 дни (за графиката в картата на продукта).
// Употреба: node product-history.mjs   (след build.mjs; чете cache/pd/*.json.gz) -> ../web/ph/<0..127>.js
//
// Цената е платимата цена (с промоцията, без карта) – медиана по магазините на веригата в страната.
// Запис по артикул „верига|код“: поредици [цена в центове, брой дни, цена, брой дни, …]; 0 = няма данни за деня.
// Артикулите са разделени в 128 файла по хеш на ключа, за да се сваля само нужното (по ~15 KB компресирано).
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import { fileURLToPath } from 'node:url';
import { remapMerged } from './core.mjs';

const here = path.dirname(fileURLToPath(import.meta.url));
const pdDir = path.join(here, 'cache', 'pd');
const outDir = path.join(here, '..', 'web', 'ph');
export const SHARDS = 128;
// същият хеш е и в страницата (phShard)
export const shardOf = key => { let h = 5381; for (let i = 0; i < key.length; i++) h = ((h * 33) ^ key.charCodeAt(i)) >>> 0; return h % SHARDS; };

const files = fs.readdirSync(pdDir).filter(f => /^\d{4}-\d{2}-\d{2}\.json\.gz$/.test(f)).sort().slice(-90);
if (!files.length) { console.error('Няма дневни данни в cache/pd'); process.exit(1); }
const dates = files.map(f => f.slice(0, 10));
const days = files.map(f => remapMerged(JSON.parse(zlib.gunzipSync(fs.readFileSync(path.join(pdDir, f))).toString('utf8'))));   // слетите вериги – под общия номер
const today = days[days.length - 1];

const shards = Array.from({ length: SHARDS }, () => ({}));
let n = 0;
for (const key of Object.keys(today)) {
  const rle = []; let prev = null, run = 0;
  for (const d of days) {
    const v = d[key] ? Math.round(d[key][1] * 100) : 0;
    if (v === prev) run++; else { if (prev !== null) rle.push(prev, run); prev = v; run = 1; }
  }
  rle.push(prev, run);
  if (rle.filter((v, i) => i % 2 === 0 && v > 0).length === 0) continue;
  shards[shardOf(key)][key] = rle; n++;
}
fs.rmSync(outDir, { recursive: true, force: true });
fs.mkdirSync(outDir, { recursive: true });
let bytes = 0;
shards.forEach((k, i) => {
  const s = `window.PH=window.PH||{};window.PH[${i}]=` + JSON.stringify({ d: dates, k }) + ';\n';
  fs.writeFileSync(path.join(outDir, i + '.js'), s); bytes += s.length;
});
console.log(`История на артикулите: ${n} артикула, ${dates.length} дни (${dates[0]} – ${dates[dates.length - 1]}), ${SHARDS} файла, общо ${Math.round(bytes / 1024)} KB`);
