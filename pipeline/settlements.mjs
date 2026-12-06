// Имената на населените места по код ЕКАТТЕ (име, община, област) – от портала на КЗП kolkostruva.bg,
// същият списък, от който хората избират там. Пази се в settlements.json; обновява се при всяко пускане на discover.mjs.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
export const SETTLEMENTS_FILE = path.join(here, 'settlements.json');
export const code5 = c => String(parseInt(c, 10)).padStart(5, '0');

export function loadSettlements() {
  return fs.existsSync(SETTLEMENTS_FILE) ? JSON.parse(fs.readFileSync(SETTLEMENTS_FILE, 'utf8')) : {};
}

// чете списъка от страницата за сравнение на портала; при неуспех връща null (остава последният запазен)
export async function fetchSettlements() {
  try {
    const res = await fetch('https://kolkostruva.bg/compare', { headers: { 'user-agent': 'kalkulator-koshnica/1.0 (nightly price calculator)' }, signal: AbortSignal.timeout(60000) });
    if (!res.ok) return null;
    const html = await res.text();
    const out = {};
    const re = /<input[^>]*name="city"[^>]*value="(\d+)"[^>]*>\s*<label[^>]*>\s*<span>([^<]+)<\/span>\s*<span>\s*Община\s+([^<]+?)\s*<\/span>\s*<span>\s*Област\s+([^<]+?)\s*<\/span>/g;
    let m; while ((m = re.exec(html))) out[code5(m[1])] = [m[2].trim(), m[3].trim(), m[4].trim()];
    return Object.keys(out).length >= 50 ? out : null;
  } catch { return null; }
}

// обединява новия списък със запазения (населено място, което е изчезнало от портала, остава с името си)
export async function updateSettlements() {
  const old = loadSettlements();
  const fresh = await fetchSettlements();
  if (!fresh) return old;
  const all = { ...old, ...fresh };
  fs.writeFileSync(SETTLEMENTS_FILE, JSON.stringify(Object.fromEntries(Object.entries(all).sort()), null, 0).replace(/\],"/g, '],\n"'));
  return all;
}
