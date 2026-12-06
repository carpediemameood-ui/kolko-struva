// Регистър на веригите и градовете: постоянен ред (индексите участват в линковете за споделяне).
// Нови вериги и градове от данните на КЗП се добавят в края; съществуващите не се пренареждат.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
export const CHAINS_FILE = path.join(here, 'chains.json');
export const CITIES_FILE = path.join(here, 'cities.json');

// първите 10 – с фиксирани идентификатори (използват се в overrides.csv, промоциите и линковете)
const SEED_CHAINS = [
  { id: 'lidl', name: 'Лидл', prefix: 'Лидл България', gramsMissing: true },
  { id: 'kaufland', name: 'Кауфланд', prefix: 'Кауфланд България' },
  { id: 'billa', name: 'Билла', prefix: 'Билла (Билла България ЕООД)' },
  { id: 'fantastico', name: 'Фантастико', prefix: 'ФАНТАСТИКО (ФАНТАСТИКО ГРУП ООД)' },
  { id: 'tmarket', name: 'T Market', prefix: 'T Market (Максима България ЕООД)' },
  { id: 'cba', name: 'CBA (Бурлекс)', prefix: 'Бурлекс (ЦБА ЕАД)' },
  { id: 'kome', name: 'Коме СВА', prefix: 'КОМЕ СВА (КОМЕ ООД)' },
  { id: 'hitmax', name: 'HIT Max', prefix: 'HIT-MAX (ХИТ ХИПЕРМАРКЕТ ЕООД)' },
  { id: 'ebag', name: 'eBag', prefix: 'eBag (Кънвиниънс АД)', online: true },
  { id: 'metro', name: 'Метро', prefix: 'Метро България', note: 'с клиентска карта' },
];
// по-четими имена
const NICE = {
  'Lilly Drogerie (Лили Дрогерие ЕООД)': 'Лили Дрогерие', 'ДМ България (ДМ България ЕООД)': 'dm', 'ФАНТАСТИКО (ДАР Г.Н.)': 'Фантастико (ДАР)',
  'ТЪРГОВСКА ВЕРИГА ЖАНЕТ (ЖАНЕТ ООД)': 'Жанет', 'Хипермаркет Жанет (Жанет Свиленград ООД)': 'Хипермаркет Жанет', 'АБСОЛЮТ + (ГЕОРГИ ВЕНЦИСЛАВОВ - 2005 ЕООД)': 'Абсолют+',
  'KAM (КAM 2014 ЕООД)': 'KAM', 'BulMag (ТРЪНЧЕВ ООД)': 'BulMag', 'РТ Маркет (Русе табак ООД)': 'РТ Маркет', 'Бойчо Огнянов 1 ЕООД': 'Бойчо Огнянов',
  'Б 2006 ЕООД': 'Б 2006', 'СУПЕРМАРКЕТ 24-7 (Супермаркет 24-7 ЕООД)': 'Супермаркет 24-7', 'ТРИСТА (Премиум 12 ЕООД и Крам Комерс БГ ЕООД)': 'Триста',
};
// не са хранителни магазини (аптеки, парфюмерии, строителни, бензиностанции, летищни)
const EXCLUDE = /аптек|фарм|DOUGLAS|Bricolage|DS HOME|GSTROY|ЕМАГ|Travel FREE|Лагардер|JUMBO|Виа Тракия|БИАНЧИ|ALEXFISH|ХЕЛИОС|Нове Фарм/i;
const DROGERIE = /Lilly|ДМ България/;

const slug = s => s.toLowerCase().replace(/\(.*?\)/g, '').trim()
  .replace(/[а-я]/g, c => ({ а: 'a', б: 'b', в: 'v', г: 'g', д: 'd', е: 'e', ж: 'zh', з: 'z', и: 'i', й: 'y', к: 'k', л: 'l', м: 'm', н: 'n', о: 'o', п: 'p', р: 'r', с: 's', т: 't', у: 'u', ф: 'f', х: 'h', ц: 'ts', ч: 'ch', ш: 'sh', щ: 'sht', ъ: 'a', ь: 'y', ю: 'yu', я: 'ya' }[c] || ''))
  .replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 24) || 'chain';
const pretty = s => {
  const base = s.replace(/\s*\(.*\)\s*$/, '').trim();
  return base.split(/\s+/).map(w => /^[А-ЯЁ0-9+-]{2,}$/.test(w) && !/^(ДАР|СВА|ЦБА|КАМ)$/.test(w) ? w[0] + w.slice(1).toLowerCase() : w).join(' ');
};
export const prefixOf = file => file.replace(/_\d+\.csv$/i, '').trim();

export function loadChains() {
  if (fs.existsSync(CHAINS_FILE)) return JSON.parse(fs.readFileSync(CHAINS_FILE, 'utf8'));
  return SEED_CHAINS.map(c => ({ ...c }));
}
// добавя новите вериги от папката с CSV (по брой редове, най-големите първи); връща списъка
export function updateChains(files, rowCounts, minCats = 20, catCounts = {}) {
  const chains = loadChains();
  const known = new Set(chains.map(c => c.prefix));
  const ids = new Set(chains.map(c => c.id));
  const fresh = files.map(prefixOf).filter(p => !known.has(p) && !EXCLUDE.test(p) && ((catCounts[p] || 0) >= minCats || DROGERIE.test(p)))
    .sort((a, b) => (rowCounts[b] || 0) - (rowCounts[a] || 0));
  for (const p of fresh) {
    let id = slug(p); while (ids.has(id)) id += '2'; ids.add(id);
    chains.push({ id, name: NICE[p] || pretty(p), prefix: p, ...(DROGERIE.test(p) ? { drogerie: true } : {}) });
  }
  if (fresh.length) fs.writeFileSync(CHAINS_FILE, JSON.stringify(chains, null, 1));
  return chains;
}

// ---- градове: име по адресите на магазините (T Market „гр. X“, Кауфланд „rp.X“, Лидл „NNN - X/“, Минимарт „гр. X“, Била „Билла NNN X …“)
const titleCase = s => s.toLowerCase().replace(/(^|[\s-])([а-я])/g, (m, a, b) => a + b.toUpperCase());
export function cityNameCandidates(store) {
  const out = [];
  let m = store.match(/гр\.\s*([А-Я][а-я]+(?:[\s-][А-Я][а-я]+)?)/); if (m) out.push(m[1]);
  m = store.match(/rp\.\s*([А-Я][а-я]+(?:[\s-][А-Я][а-я]+)?)\s*,/); if (m) out.push(m[1]);
  m = store.match(/^\d+\s*-\s*([А-Я][а-я]+(?:[\s-][А-Я][а-я]+)?)\//); if (m) out.push(m[1]);
  m = store.match(/^Билла\s+\d+\s+([А-Я]+(?:\s[А-Я]+)?)\s+(?:УЛ|БУЛ|ПЛ|Ж\.?К|КВ|МЕСТ|ПЛОЩАД|ЛЮБЕН|ШОСЕ|ПЪТ)/); if (m) out.push(titleCase(m[1]));
  return out;
}
export function loadCities() { return fs.existsSync(CITIES_FILE) ? JSON.parse(fs.readFileSync(CITIES_FILE, 'utf8')) : []; }
// storesByCity: { код: Set(имена на магазини) } – добавя нови градове с поне minStores магазина
// settlements: { код: [име, община, област] } от портала на КЗП – официалното име има предимство пред разпознатото от адресите
export function updateCities(storesByCity, minStores = 1, settlements = {}) {
  const cities = loadCities().map(c => ({ ...c, code: String(parseInt(c.code, 10)).padStart(5, '0') }));
  const known = new Set(cities.map(c => c.code));
  const fresh = Object.entries(storesByCity).filter(([code, set]) => !known.has(code) && set.size >= minStores).sort((a, b) => b[1].size - a[1].size);
  for (const [code, set] of fresh) {
    const votes = {};
    for (const s of set) for (const n of cityNameCandidates(s)) votes[n] = (votes[n] || 0) + 1;
    const name = Object.entries(votes).sort((a, b) => b[1] - a[1])[0]?.[0];
    cities.push({ code, name: name || ('ЕКАТТЕ ' + code), stores: set.size });
  }
  for (const c of cities) {
    c.stores = storesByCity[c.code] ? storesByCity[c.code].size : 0;
    const s = settlements[c.code]; if (s) { c.name = s[0]; c.mun = s[1]; c.obl = s[2]; }
  }
  // еднакви имена („Бяла“ – Варна и Русе, „Попово“): към името се добавя областта
  const cnt = {}; for (const c of cities) cnt[c.name] = (cnt[c.name] || 0) + 1;
  for (const c of cities) c.label = cnt[c.name] > 1 && c.obl ? `${c.name} (обл. ${c.obl})` : c.name;
  if (fresh.length || cities.length) fs.writeFileSync(CITIES_FILE, JSON.stringify(cities, null, 1));
  return cities;
}
