// Обща логика за обработка на един ден данни от КЗП (използва се от build.mjs и history.mjs).
import fs from 'node:fs';
import path from 'node:path';
import readline from 'node:readline';
import { CITIES, CHAINS, TYPES } from './catalog.mjs';

export const cityCodes = new Set(CITIES.map(c => c.code));
export const TYPE = Object.fromEntries(TYPES.map(t => [t.id, t]));
const typesByCat = {};
for (const t of TYPES) for (const c of t.cats) (typesByCat[c] ??= []).push(t);

// ---- ръчни грамажи: верига;код;количество;мерна единица;източник;бележка
// мерна единица: kg | l | pc | roll | br | „на кг“ (цената е за кг) | „изключи“ (не е този вид продукт)
// източник, започващ с „предп“ = предположение (в калкулатора остава „≈“)
export function loadOverrides(file) {
  const map = new Map();
  if (!fs.existsSync(file)) return map;
  for (const line of fs.readFileSync(file, 'utf8').split(/\r?\n/).slice(1)) {
    const [chain, code, qty, unit, src] = line.split(';').map(s => s && s.trim());
    if (!chain || !code || chain.startsWith('#')) continue;
    const guess = /^предп/i.test(src || '');
    if (unit === 'изключи') map.set(chain + '|' + code, { skip: true });
    else if (unit === 'на кг') map.set(chain + '|' + code, { perKg: true, guess });
    else if (qty) map.set(chain + '|' + code, { qty: parseFloat(qty.replace(',', '.')), unit: unit || null, guess });
  }
  return map;
}

export function parseLine(line) {
  const out = []; let cur = ''; let q = false;
  for (let i = 0; i < line.length; i++) {
    const c = line[i];
    if (q) { if (c === '"') { if (line[i + 1] === '"') { cur += '"'; i++; } else q = false; } else cur += c; }
    else if (c === '"') q = true; else if (c === ',') { out.push(cur); cur = ''; } else cur += c;
  }
  out.push(cur);
  // код на населеното място (ЕКАТТЕ) винаги с 5 цифри: веригите подават „7079“, „07079“ и „068134“ за един и същ град
  if (out.length === 7 && /^\s*\d{1,6}\s*$/.test(out[0])) out[0] = String(parseInt(out[0], 10)).padStart(5, '0');
  return out;
}
// ---- смесени азбуки: „крaве“ (латинско a) -> „краве“, „Rosо“ (кирилско о) -> „Roso“, „NasheСирене“ -> „Nashe Сирене“
const L2C = { a: 'а', e: 'е', o: 'о', p: 'р', c: 'с', x: 'х', y: 'у', A: 'А', B: 'В', E: 'Е', K: 'К', M: 'М', H: 'Н', O: 'О', P: 'Р', C: 'С', T: 'Т', X: 'Х' };
const C2L = Object.fromEntries(Object.entries(L2C).map(([l, c]) => [c, l]));
export function fixScript(name) {
  return String(name).replace(/[A-Za-zА-Яа-яЁё]+/g, w => {
    if (!/[A-Za-z]/.test(w) || !/[А-Яа-яЁё]/.test(w)) return w;
    const lat = w.match(/[A-Za-z]/g), cyr = w.match(/[А-Яа-яЁё]/g);
    if (lat.every(ch => L2C[ch]) && cyr.some(ch => !C2L[ch])) return w.replace(/[A-Za-z]/g, ch => L2C[ch]);
    if (cyr.every(ch => C2L[ch]) && lat.some(ch => !L2C[ch])) return w.replace(/[А-Яа-я]/g, ch => C2L[ch]);
    // и двете части са само от еднакво изглеждащи букви („Mах“): по-вероятно е марка на латиница
    if (lat.every(ch => L2C[ch]) && cyr.every(ch => C2L[ch])) return w.replace(/[А-Яа-я]/g, ch => C2L[ch]);
    return w.replace(/(?<=[A-Za-z])(?=[А-Яа-яЁё])|(?<=[А-Яа-яЁё])(?=[A-Za-z])/g, ' ');
  });
}
export const num = s => { if (s == null || s === '') return null; const v = parseFloat(String(s).replace(',', '.')); return Number.isFinite(v) ? v : null; };
export const median = a => { const s = [...a].sort((x, y) => x - y); const n = s.length; return n ? (n % 2 ? s[(n - 1) / 2] : (s[n / 2 - 1] + s[n / 2]) / 2) : null; };

// ---- количество от името: {qty, unit, perKg?, approx?} или null
export function parseQty(name, unitType) {
  const n = name.toLowerCase().replace(/(\d)\.\s+(\d{1,3})(?=\s*(?:л|l|кг|kg|г|гр|g|мл|ml)(?![a-zа-я]))/g, '$1.$2')   // „1. 5 л“ = 1,5 л, не 5 л
    .replace(/[хx×]/g, 'x').replace(/,(\d)/g, '.$1');
  if (unitType === 'pc') {
    const m = n.match(/(?:^|[^a-zа-я])[mlмл]\s?(\d{1,2})(?:\s|бр|$)/) || n.match(/(\d{1,2})\s*бр/);
    return m ? { qty: +m[1], unit: 'pc' } : null;
  }
  if (unitType === 'roll') {
    const m = n.match(/(\d{1,2})\s*(?:бр|ролки|rolls)/) || n.match(/(?:^|\s)(\d{1,2})\s*x/);
    return m ? { qty: +m[1], unit: 'roll' } : null;
  }
  if (unitType === 'br') {
    let m = n.match(/(\d+)\s*x\s*(\d+)\s*(?:бр|кърп|pcs|шт)/); if (m) return { qty: +m[1] * +m[2], unit: 'br' };
    m = n.match(/(\d+)\s*\+\s*(\d+)\s*(?:бр|кърп|pcs)/); if (m) return { qty: +m[1] + +m[2], unit: 'br' };
    m = n.match(/(\d+)\s*(?:бр|кърп|pcs|шт|листа)/); if (m) return { qty: +m[1], unit: 'br' };
    return null;
  }
  const U = '(кг|kg|гр|gr|г|g|мл|ml|л|l)(?![a-zа-я])';
  const conv = (v, u) => {
    if (/^(кг|kg)$/.test(u)) return { qty: v, unit: 'kg' };
    if (/^(гр|г|g|gr)$/.test(u)) return { qty: v / 1000, unit: 'kg' };
    if (/^(мл|ml)$/.test(u)) return { qty: v / 1000, unit: 'l' };
    return { qty: v, unit: 'l' };
  };
  const s = n.replace(/\d+\s*-\s*\d+\s*\/\s*100\s*(г|гр)/g, ' ');
  const approx = /(~|\bок\.|около|\bca\.?\s)\s*\d/.test(s);
  const plus = s.match(new RegExp('(\\d+(?:\\.\\d+)?)\\s*\\+\\s*(\\d+(?:\\.\\d+)?)\\s*' + U));
  const m1x = s.match(new RegExp('(\\d+)\\s*(?:бр\\.?)?\\s*x\\s*(\\d+(?:\\.\\d+)?)\\s*' + U));
  // „90 г x 4“ и „90 г пак 4 бр.“ (стек от 4 сапуна)
  const m2x = s.match(new RegExp('(\\d+(?:\\.\\d+)?)\\s*' + U + '\\s*x\\s*(\\d+)(?:\\s*бр)?')) || s.match(new RegExp('(\\d+(?:\\.\\d+)?)\\s*' + U + '\\.?\\s*,?\\s*(?:пак(?:ет)?|опак(?:овка)?|стек)\\.?\\s*([2-9]|1\\d|2[0-4])\\s*бр'));
  // „900грЗНП“, „250гпромо“: единицата е залепена за числото и за следваща дума
  const m1 = s.match(new RegExp('(\\d+(?:\\.\\d+)?)\\s*' + U)) || s.match(/(\d+(?:\.\d+)?)(кг|kg|гр|г|g|мл|ml|л|l)(?=[a-zа-я]{2,})/);
  let r = null;
  // „400+100 г“ = 500 г (подарък в опаковката); „6+190 г“, „6+50 мл“ при детските стоки = възраст (6 месеца/години) и 190 г / 50 мл
  const kgPlusG = s.match(/(\d+(?:\.\d+)?)\s*(?:кг|kg)\s*\+\s*(\d+)\s*(?:гр|gr|г|g)(?![a-zа-я])/);
  if (kgPlusG) r = { qty: +kgPlusG[1] + +kgPlusG[2] / 1000, unit: 'kg' };
  else if (plus) r = (+plus[1] < +plus[2] && +plus[1] <= 36) ? conv(+plus[2], plus[3]) : conv(+plus[1] + +plus[2], plus[3]);
  else if (m1x) { const c = conv(+m1x[2], m1x[3]); r = { qty: c.qty * +m1x[1], unit: c.unit }; }
  else if (m2x) { const c = conv(+m2x[1], m2x[2]); r = { qty: c.qty * +m2x[3], unit: c.unit }; }
  else if (m1) r = conv(+m1[1], m1[2]);
  if (r && approx && r.unit === 'kg') return { qty: 1, unit: 'kg', perKg: true, approx: true };
  if (r && r.qty > 0) return r;
  // число без единица: „ВИНО ВЕРАНО 0.375“, „ШАМПОАН ELSEVE 0.250“ – в мярката на вида (кг или л)
  // (числа над 1 само за течности без млечни думи – иначе „мляко 3.6“ е масленост, не литри)
  const dairy = /мляк|сирен|кашкав|масл|йогурт|сметан|извар|айрян|кефир/.test(s);
  const bareRe = unitType === 'l' && !dairy ? /(?<![\d.])(0\.\d{1,3}|[1-3]\.\d{1,3})(?![\d.]|\s*(?:%|кг|kg|гр|gr|г|g|мл|ml|л|l|бр|x)(?![a-zа-я]))/ : /(?<![\d.])(0\.\d{1,3})(?![\d.]|\s*(?:%|кг|kg|гр|gr|г|g|мл|ml|л|l|бр|x)(?![a-zа-я]))/;
  const bare = s.match(bareRe);
  if (bare && (unitType === 'kg' || unitType === 'l')) { const v = +bare[1]; if (v >= 0.03 && v <= 3) return { qty: v, unit: unitType }; }
  // „Свинска шунка 300 Бони“: цяло число 80–1000, кратно на 10, без мярка – грамове (при видовете в кг)
  // (не: „тип 500“ при брашното, код в началото „120 ПРЯСНО ПИЛЕ“, „2x80“, размер „100-125, кг“)
  if (unitType === 'kg' && !/(^|[\s,.\/])(кг|kg)(?![a-zа-я])|на кг|за кг/.test(n)) {
    // (и не размер на рибата/маслините „400/600“, „260/290“, „600+“, нито „80%“)
    for (const g of s.matchAll(/(?<![\d.,\/x=-])(?<!тип\s?)(\d{2,4})(?![\d.,\/+-]|\s*[%\/+]|\s*(?:бр|x|мл|ml|л|l|см|cm|мм|mm|г\.|год)(?![a-zа-я]))/g))
      if (g.index > 0 && +g[1] % 10 === 0 && +g[1] >= 80 && +g[1] <= 1000) return { qty: +g[1] / 1000, unit: 'kg' };   // „031 СВИНСКА ШУНКА 300“: кодът отпред се пропуска
  }
  if (/(^|[\s,.\/])(кг|kg)\b|нас\.?\s*кг|на кг|за кг|\bкг\b/.test(n)) return { qty: 1, unit: 'kg', perKg: true };
  return null;
}

export function newStats(date) {
  return { date: date || null, rowsRead: 0, malformed: 0, duplicates: 0, matched: 0, zeroPrice: 0, badPromo: 0, assumedQty: 0, ambiguousBasis: 0, outliersType: 0, outliersStore: 0, bulkSkipped: 0, overrideUsed: 0, overrideGuess: 0, overrideSkip: 0 };
}

function makeRow(t, ch, city, store, name, code, catN, price, promo, eff, ov, stats) {
  const lname = name.toLowerCase();
  let q = null; let assumed = false;
  if (ov) {
    q = ov.perKg ? { qty: 1, unit: 'kg', perKg: true } : { qty: ov.qty, unit: ov.unit || t.unit };
    if (ov.guess) { assumed = true; stats.overrideGuess++; } else stats.overrideUsed++;
  } else q = parseQty(name, t.unit);
  // пакетирана стока; или верига без грамажи в имената (Лидл) при деликатеси: липсващ грамаж ≠ цена за кг
  const packaged = (t.packCats && t.packCats.includes(catN)) || (ch.gramsMissing && t.deli && !/(^|[\s,.\/])(кг|kg)(?![a-zа-я])|на кг|за кг/.test(lname));
  let ambiguousPack = null;
  if (t.perKg && !ov && !packaged) {
    if (/\d+\s*бр(?![а-я])/.test(lname) && (!q || q.unit !== 'kg')) { q = { qty: 1, unit: 'kg', perKg: true }; assumed = true; stats.assumedQty++; }
    else if (!q || q.unit !== 'kg') q = { qty: 1, unit: 'kg', perKg: true };
    else if (!q.perKg && q.qty >= 1) { ambiguousPack = q.qty; q = { qty: 1, unit: 'kg', perKg: true }; stats.ambiguousBasis++; }
  }
  if (q && ((t.unit === 'kg' && q.unit === 'l') || (t.unit === 'l' && q.unit === 'kg'))) q = { qty: q.qty, unit: t.unit };
  if (!q || q.unit !== t.unit) { q = { qty: t.defQty, unit: t.unit }; if (!assumed) stats.assumedQty++; assumed = true; }
  if (q.approx) stats.ambiguousBasis++;
  if (t.maxQty && !q.perKg && q.qty > t.maxQty) { stats.bulkSkipped++; return null; }
  return { chain: ch.id, city, store, name: name.replace(/\s+/g, ' ').trim(), code, type: t.id, price, promo, eff, qty: q.qty, perKg: !!q.perKg, assumed, guess: !!(ov && ov.guess), ambiguousPack, unitPrice: eff / q.qty };
}

export const NOT_A_STORE = /^\s*(?:централен\s+)?склад(?:\s|$|[-,])/i;
// старите дневни записи (cache/pd) на слята верига: ключът „номер|код“ минава към веригата, с която е слята
export function remapMerged(day) {
  const to = CHAINS.map(c => (c.merge ? CHAINS.findIndex(x => x.id === c.merge) : -1));
  for (const k of Object.keys(day)) {
    const i = k.indexOf('|'); const t = to[+k.slice(0, i)];
    if (t >= 0) { const nk = t + k.slice(i); if (!(nk in day)) day[nk] = day[k]; delete day[k]; }
  }
  return day;
}
// ---- чете един ден (папка с CSV файловете на КЗП)
export async function readDay(csvDir, overrides, date) {
  const stats = newStats(date);
  const rows = [];
  const files = fs.readdirSync(csvDir);
  for (const ch of CHAINS) {
    const f = files.find(x => x.replace(/_\d+\.csv$/i, '').trim() === ch.prefix);
    if (!f) { stats.missingChains = (stats.missingChains || []).concat(ch.id); continue; }
    // една табела, две фирми („Фантастико“ и „Фантастико (ДАР)“): редовете влизат във веригата, с която се сливат
    const into = ch.merge ? CHAINS.find(x => x.id === ch.merge) || ch : ch;
    const seen = new Set();
    const rl = readline.createInterface({ input: fs.createReadStream(path.join(csvDir, f), 'utf8') });
    let first = true;
    for await (const line of rl) {
      if (first) { first = false; continue; }
      if (!line.trim()) continue;
      stats.rowsRead++;
      const r = parseLine(line);
      if (r.length !== 7) { stats.malformed++; continue; }
      const [city, store, rawName, code, catS, priceS, promoS] = r;
      const name = fixScript(rawName);
      if (!cityCodes.has(city)) continue;
      if (NOT_A_STORE.test(store)) continue;                    // складове („Централен склад“ на Браво в Самоков) не са магазини
      const catN = +catS;
      const cand = typesByCat[catN];
      if (!cand) continue;
      const key = store + '|' + code;
      if (seen.has(key)) { stats.duplicates++; continue; }
      seen.add(key);
      const lname = name.toLowerCase();
      const ts = cand.filter(tt => tt.inc.test(lname) && (!tt.req || tt.req.test(lname)) && !(tt.exc && tt.exc.test(lname)));
      if (!ts.length) continue;
      const price = num(priceS); let promo = num(promoS);
      if (!(price > 0)) { stats.zeroPrice++; continue; }
      if (promo != null && promo > 0 && promo >= price) { stats.badPromo++; promo = null; }
      const isPromo = promo != null && promo > 0 && promo < price;
      const eff = isPromo ? promo : price;
      const ov = overrides.get(ch.id + '|' + code);
      if (ov && ov.skip) { stats.overrideSkip++; continue; }
      for (const t of ts) {
        const row = makeRow(t, into, city, store, name, code, catN, price, isPromo ? promo : null, eff, ov, stats);
        if (row) { rows.push(row); stats.matched++; }
      }
    }
  }
  return { rows, stats };
}

// ---- двусмислени опаковки и грешки
export function clean(rows, stats) {
  const byType = {};
  for (const r of rows) (byType[r.type] ??= []).push(r);
  const typeMed = {};
  for (const [t, rs] of Object.entries(byType)) typeMed[t] = median(rs.filter(r => !r.assumed && !r.ambiguousPack).map(r => r.unitPrice));
  // „5 кг картофи“, „сирене 8 кг“: за опаковката или за кг? Избира се по-близкото до нормалната цена за кг
  for (const r of rows) {
    if (!r.ambiguousPack) continue;
    const m = typeMed[r.type]; if (!m) continue;
    const perKgPrice = r.eff, perPackPrice = r.eff / r.ambiguousPack;
    if (Math.abs(Math.log(perPackPrice / m)) < Math.abs(Math.log(perKgPrice / m))) { r.qty = r.ambiguousPack; r.perKg = false; r.unitPrice = perPackPrice; }
  }
  for (const r of rows) {
    const t = TYPE[r.type]; const m = typeMed[r.type];
    if (m && t.unit === 'kg' && !r.perKg && r.qty >= 2 && r.unitPrice < m / 3 && r.eff / m > 0.4) { r.qty = 1; r.perKg = true; r.unitPrice = r.eff; stats.ambiguousBasis++; }
  }
  for (const [t, rs] of Object.entries(byType)) typeMed[t] = median(rs.filter(r => !r.assumed).map(r => r.unitPrice));
  for (const r of rows) {
    const m = typeMed[r.type];
    if (m && (r.unitPrice < m / 3 || r.unitPrice > m * 4)) { r.bad = 'type'; stats.outliersType++; }
  }
  const byCode = new Map();
  for (const r of rows) { const k = r.chain + '|' + r.city + '|' + r.type + '|' + r.code; if (!byCode.has(k)) byCode.set(k, []); byCode.get(k).push(r); }
  for (const list of byCode.values()) {
    if (list.length < 3) continue;
    const m = median(list.map(x => x.eff));
    for (const r of list) if (!r.bad && (r.eff < m * 0.5 || r.eff > m * 2)) { r.bad = 'store'; stats.outliersStore++; }
  }
  return typeMed;
}

// ---- обобщение: град × вид × верига, плюс цени по отделни магазини
export function aggregate(rows) {
  const groups = new Map();
  for (const r of rows) {
    if (r.bad) continue;
    const k = r.city + '|' + r.type + '|' + r.chain;
    if (!groups.has(k)) groups.set(k, []);
    groups.get(k).push(r);
  }
  const out = {}; const stores = {};
  for (const c of CITIES) { out[c.code] = {}; for (const t of TYPES) out[c.code][t.id] = {}; stores[c.code] = { list: [], index: new Map(), p: {} }; }
  for (const [k, rs] of groups) {
    const [city, type, chain] = k.split('|');
    const storeSet = new Set(rs.map(r => r.store));
    // за всеки магазин: най-евтиният продукт за единица (реален или обосновано предположен грамаж, ако има достатъчно такива)
    const real = rs.filter(r => !r.assumed || r.guess);
    const pool = real.length >= rs.length * 0.3 ? real : rs;
    const bestByStore = {};
    for (const r of pool) if (!bestByStore[r.store] || r.unitPrice < bestByStore[r.store].unitPrice) bestByStore[r.store] = r;
    const bests = Object.values(bestByStore);
    if (!bests.length) continue;
    const typical = median(bests.map(b => b.unitPrice));
    const minR = bests.reduce((a, b) => (b.unitPrice < a.unitPrice ? b : a));
    const prods = {};
    for (const r of rs) {
      const p = prods[r.code] ??= { name: r.dn || r.name, qty: r.qty, perKg: r.perKg, assumed: r.assumed, effs: [], prices: [], promos: 0, stores: new Set() };
      p.effs.push(r.eff); p.prices.push(r.price); if (r.promo) p.promos++; p.stores.add(r.store);
    }
    const plist = Object.entries(prods).map(([code, p]) => {
      const eff = median(p.effs);
      return { code, n: p.name, q: +p.qty.toFixed(3), pk: p.perKg ? 1 : 0, as: p.assumed ? 1 : 0, p: +eff.toFixed(2), rp: +median(p.prices).toFixed(2), pr: p.promos > p.effs.length / 2 ? 1 : 0, u: +(eff / p.qty).toFixed(3), s: p.stores.size };
    }).sort((a, b) => a.u - b.u);
    out[city][type][chain] = {
      st: storeSet.size, typ: +typical.toFixed(3), min: +minR.unitPrice.toFixed(3),
      as: bests.some(b => b.assumed) ? 1 : 0,
      items: plist.slice(0, 8), more: Math.max(0, plist.length - 8),
    };
    // по магазини: положително число = цена за единица; отрицателно = с предположен грамаж
    const S = stores[city];
    for (const b of bests) {
      const sk = chain + '|' + b.store;
      let idx = S.index.get(sk);
      if (idx == null) { idx = S.list.length; S.list.push([chain, b.store.replace(/\s+/g, ' ').trim()]); S.index.set(sk, idx); }
      (S.p[type] ??= {})[idx] = +(b.assumed ? -b.unitPrice : b.unitPrice).toFixed(3);
    }
  }
  for (const c of Object.keys(stores)) delete stores[c].index;
  return { prices: out, stores };
}

// ---- индекс по код на артикула (за свързване с промоциите от сайтовете на веригите)
export function codeIndex(rows) {
  const idx = {};
  for (const r of rows) {
    if (r.bad) continue;
    const k = r.chain + '|' + r.code;
    const e = idx[k] ??= { n: r.name, dn: r.dn || r.name, t: [], q: r.qty, pk: r.perKg ? 1 : 0, as: r.assumed ? 1 : 0, prices: [] };
    if (!e.t.includes(r.type)) e.t.push(r.type);
    if (e.prices.length < 50) e.prices.push(r.price);
  }
  for (const e of Object.values(idx)) { e.p = +median(e.prices).toFixed(2); delete e.prices; }
  return idx;
}

// ---- компактен запис за историята: град → вид → верига → типична цена
export function historyRecord(prices) {
  const h = {};
  for (const [city, byType] of Object.entries(prices)) for (const [type, byChain] of Object.entries(byType)) for (const [chain, e] of Object.entries(byChain)) {
    ((h[city] ??= {})[type] ??= {})[chain] = e.typ;
  }
  return h;
}

// ---- сглобява историята за страницата: web/history-<град>.js (последните N дни)
export function compileHistory(histDir, webDir, days = 90) {
  if (!fs.existsSync(histDir)) return 0;
  const files = fs.readdirSync(histDir).filter(f => /^\d{4}-\d{2}-\d{2}\.json$/.test(f)).sort().slice(-days);
  const dates = files.map(f => f.slice(0, 10));
  const recs = files.map(f => JSON.parse(fs.readFileSync(path.join(histDir, f), 'utf8')));
  for (const c of CITIES) {
    const s = {};
    recs.forEach((rec, i) => {
      const byType = rec[c.code] || {};
      for (const [type, byChain] of Object.entries(byType)) for (const [chain, v] of Object.entries(byChain)) {
        const arr = ((s[type] ??= {})[chain] ??= new Array(dates.length).fill(null));
        arr[i] = v;
      }
    });
    // еднодневен скок (>35%, а на следващия ден цената е пак старата ±10%) = непълни данни за деня, не промяна в цената
    for (const byChain of Object.values(s)) for (const a of Object.values(byChain)) for (let i = 1; i < a.length - 1; i++) {
      const p = a[i - 1], v = a[i], n = a[i + 1];
      if (p && v && n && Math.abs(v / p - 1) > 0.35 && Math.abs(n / p - 1) < 0.1) a[i] = +((p + n) / 2).toFixed(3);
    }
    fs.writeFileSync(path.join(webDir, `history-${c.code}.js`), `window.HIST=window.HIST||{};window.HIST['${c.code}']=` + JSON.stringify({ dates, s }) + ';\n');
  }
  return dates.length;
}

// ---- дневни цени по артикул (за проследяване на промоциите): верига|код -> [редовна, платена, дял магазини в промоция, магазини]
// национална медиана по магазините на веригата (промоциите на големите вериги са национални)
export function productDay(rows, chains) {
  const idx = Object.fromEntries(chains.map((c, i) => [c.id, i]));
  const g = new Map(); const seen = new Set();
  for (const r of rows) {
    if (r.bad) continue;
    const sk = r.chain + '|' + r.code + '|' + r.city + '|' + r.store; if (seen.has(sk)) continue; seen.add(sk);
    const k = idx[r.chain] + '|' + r.code;
    let e = g.get(k); if (!e) { e = { reg: [], eff: [], promo: 0 }; g.set(k, e); }
    e.reg.push(r.price); e.eff.push(r.eff); if (r.promo) e.promo++;
  }
  const out = {};
  for (const [k, e] of g) out[k] = [+median(e.reg).toFixed(2), +median(e.eff).toFixed(2), +(e.promo / e.eff.length).toFixed(2), e.eff.length];
  return out;
}
