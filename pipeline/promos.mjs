// Слой с промоции, които ги няма в данните на КЗП: цени с клиентска карта и „вземи 2, плати 1“.
// Употреба: node promos.mjs
//   - Кауфланд: сваля офертите от kaufland.bg (цени с Kaufland Card XTRA, „1+1“, отстъпки за групи продукти)
//   - Лидл: чете cache/lidl-offers.json (снимка на офертите с Lidl Plus от lidl.bg, ако има такава)
// Свързва офертите с артикулите от КЗП (по код за Кауфланд, по име и редовна цена за Лидл) -> ../web/promos.js
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { TYPE, parseQty } from './core.mjs';

const here = path.dirname(fileURLToPath(import.meta.url));
const cacheDir = path.join(here, 'cache');
const webDir = path.join(here, '..', 'web');
const UA = 'kalkulator-koshnica/0.1 (personal price calculator)';
const codesFile = path.join(cacheDir, 'codes.json');
if (!fs.existsSync(codesFile)) { console.error('Липсва cache/codes.json – първо пуснете build.mjs'); process.exit(1); }
const { codes } = JSON.parse(fs.readFileSync(codesFile, 'utf8'));

const price = s => { if (s == null) return null; const m = String(s).replace(/\s/g, '').match(/(\d+)[.,](\d{2})/); return m ? +(m[1] + '.' + m[2]) : null; };
const items = []; const sources = [];

function extractJson(h, key) {
  let i = h.indexOf(key); if (i < 0) return null; i += key.length;
  let depth = 0, j = i;
  for (; j < h.length; j++) {
    const c = h[j];
    if (c === '"') { j++; while (h[j] !== '"') { if (h[j] === '\\') j++; j++; } continue; }
    if (c === '{') depth++; else if (c === '}') { depth--; if (depth === 0) { j++; break; } }
  }
  return JSON.parse(h.slice(i, j));
}

// грамаж за артикула: от КЗП, а ако там е предположен – от текста на офертата
function qtyFor(k, text) {
  const t = TYPE[k.t[0]];
  if (!k.as || k.pk) return { q: k.q, pk: k.pk };
  const q = parseQty(text, t.unit);
  if (q && q.unit === t.unit && !q.perKg) return { q: q.qty, pk: 0 };
  if (q && q.perKg) return { q: 1, pk: 1 };
  return { q: k.q, pk: k.pk, as: 1 };
}

async function kaufland() {
  const r = await fetch('https://www.kaufland.bg/aktualni-predlozheniya/oferti.html', { headers: { 'user-agent': UA, accept: 'text/html' }, signal: AbortSignal.timeout(90000) });
  if (!r.ok) throw new Error('kaufland.bg HTTP ' + r.status);
  const od = extractJson(await r.text(), '"offerData":');
  if (!od) throw new Error('kaufland.bg: не са намерени оферти');
  let n = 0, matched = 0;
  for (const cy of od.cycles || []) for (const ca of cy.categories || []) for (const o of ca.offers || []) {
    n++;
    const k = codes['kaufland|' + o.klNr]; if (!k) continue;
    const text = [o.title, o.subtitle, o.detailDescription, o.unit].filter(Boolean).join(' ').replace(/\n/g, ' ');
    const card = /kaufland card/i.test((o.detailTitle || '') + ' ' + (o.detailDescription || ''));
    const multi = /1\s*\+\s*1|вземи 2,?\s*плати 1/i.test((o.detailTitle || '') + ' ' + (o.detailDescription || '') + ' ' + ca.displayName) ? '1+1' : null;
    const regular = price(o.formattedOldPrice) || price(o.loyaltyFormattedOldPrice) || k.p;
    const offer = o.price ?? null;
    let cardPrice = price(o.loyaltyFormattedPrice);
    if (cardPrice == null && card && o.loyaltyDiscount > 0 && !multi) cardPrice = +(regular * (1 - o.loyaltyDiscount / 100)).toFixed(2);
    if (multi && cardPrice == null) cardPrice = regular;           // плащаш 1 бр. на редовна цена, взимаш 2
    if (offer == null && cardPrice == null) continue;
    const { q, pk, as } = qtyFor(k, text);
    const per = pk ? 1 : q;
    items.push({
      ch: 'kaufland', code: o.klNr, t: k.t, n: ((o.subtitle || '').trim() === (o.title || '').trim() ? o.title : o.title + ' ' + (o.subtitle || '')).replace(/\s+/g, ' ').trim(),
      q, pk, as: as || 0, p: offer, op: regular, cp: cardPrice, cn: card || multi ? 'Kaufland Card XTRA' : null, m: multi,
      from: o.dateFrom, to: o.dateTo,
      u: +((multi ? cardPrice / 2 : (cardPrice ?? offer)) / per).toFixed(3),
    });
    matched++;
  }
  sources.push({ ch: 'kaufland', src: 'kaufland.bg/aktualni-predlozheniya', fetched: new Date().toISOString(), offers: n, matched });
}

// ---- Лидл: снимка на офертите от lidl.bg (cache/lidl-offers.json), свързана с кодовете в КЗП по редовна цена и име
const TR = { a: 'а', b: 'б', c: 'ц', d: 'д', e: 'е', f: 'ф', g: 'г', h: 'х', i: 'и', j: 'ж', k: 'к', l: 'л', m: 'м', n: 'н', o: 'о', p: 'п', r: 'р', s: 'с', t: 'т', u: 'у', v: 'в', w: 'в', y: 'я', z: 'з', x: 'кс', q: 'к' };
const norm = s => (s || '').toLowerCase().replace(/zh/g, 'ж').replace(/sh/g, 'ш').replace(/ch/g, 'ч').replace(/ts/g, 'ц').replace(/ya/g, 'я').replace(/[a-z]/g, c => TR[c] || c).replace(/[^а-я0-9 ]/g, ' ');
const toks = s => new Set(norm(s).split(/\s+/).filter(w => w.length >= 4).map(w => w.slice(0, 5)));
const jaccard = (a, b) => { let i = 0; for (const w of a) if (b.has(w)) i++; return i / (a.size + b.size - i || 1); };
// офертата трябва сама да отговаря на описанието на вида (напр. „нектар ябълка“ не е „ябълки“)
const OFFER_EXC = /нектар|сок|сос|бонбон|снакс|ястие|десерт|сладкиш|чипс|за кучета|за котки/;
const fitsType = (title, tid) => { const t = TYPE[tid]; const l = title.toLowerCase(); return t.inc.test(l) && (!t.req || t.req.test(l)) && !(t.exc && t.exc.test(l)) && !OFFER_EXC.test(l); };
function lidl() {
  const f = path.join(cacheDir, 'lidl-offers.json');
  if (!fs.existsSync(f)) return;
  const snap = JSON.parse(fs.readFileSync(f, 'utf8'));
  if (snap.rows && snap.columns) snap.items = snap.rows.map(r => Object.fromEntries(snap.columns.map((c, i) => [c, r[i]])));
  const lidlCodes = Object.entries(codes).filter(([k]) => k.startsWith('lidl|'));
  let matched = 0;
  for (const o of snap.items) {
    // редовната цена: от сайта, или изчислена от „X% по-евтино с Lidl Plus“
    let regular = o.op ?? (o.lp == null ? o.p : null), lo = regular - 0.006, hi = regular + 0.006;
    if (regular == null && o.lp != null && o.pct) {
      // процентът е закръглен: редовната цена е в интервала, който дава същия закръглен процент
      lo = o.lp / (1 - (o.pct - 0.5) / 100) - 0.005; hi = o.lp / (1 - (o.pct + 0.5) / 100) + 0.005; regular = o.lp / (1 - o.pct / 100);
    }
    if (regular == null) continue;
    const ot = toks(o.t);
    let best = null, bestScore = 0;
    for (const [k, e] of lidlCodes) {
      if (e.p < lo || e.p > hi) continue;
      const sc = jaccard(ot, toks(e.n));
      if (sc > bestScore) { best = [k, e]; bestScore = sc; }
    }
    if (!best || bestScore < 0.5) continue;
    const [k, e0] = best;
    const e = { ...e0, t: e0.t.filter(tid => fitsType(o.t, tid)) };
    if (!e.t.length) continue;
    const qp = o.pk ? (/за\s*kg|за кг/i.test(o.pk) ? { q: 1, pk: 1 } : (() => { const q = parseQty(o.pk.replace('/', ' '), TYPE[e.t[0]].unit); return q && q.unit === TYPE[e.t[0]].unit ? { q: q.qty, pk: q.perKg ? 1 : 0 } : { q: e.q, pk: e.pk, as: e.as }; })()) : { q: e.q, pk: e.pk, as: e.as };
    const per = qp.pk ? 1 : qp.q;
    const offer = o.op != null ? o.p : null;
    const cardPrice = o.lp ?? null;
    if (offer == null && cardPrice == null) continue;
    const day = v => v == null ? null : typeof v === 'number' ? new Date(v * 1000 + 3 * 3600e3).toISOString().slice(0, 10) : String(v).slice(0, 10);
    items.push({ ch: 'lidl', code: k.split('|')[1], t: e.t, n: o.t, q: qp.q, pk: qp.pk, as: qp.as || 0, p: offer, op: regular, cp: cardPrice, cn: cardPrice != null ? 'Lidl Plus' : null, m: null, from: day(o.from), to: day(o.to), u: +((cardPrice ?? offer) / per).toFixed(3) });
    matched++;
  }
  sources.push({ ch: 'lidl', src: 'lidl.bg (снимка)', fetched: snap.fetched, offers: snap.items.length, matched });
}

// при неуспех на източник остават предишните му оферти, които още са валидни (с датата на последното сваляне)
const promosFile = path.join(webDir, 'promos.js');
let prev = null;
try { prev = JSON.parse(fs.readFileSync(promosFile, 'utf8').replace(/^window\.PROMOS = /, '').replace(/;\s*$/, '')); } catch { /* няма предишни */ }
const today = new Date().toISOString().slice(0, 10);
function keepPrevious(ch, err) {
  console.error(`${ch}: ${err.message}`);
  if (!prev) return;
  const old = prev.items.filter(it => it.ch === ch && !(it.to && it.to < today));
  const src = prev.sources.find(s => s.ch === ch);
  if (old.length && src) { items.push(...old); sources.push({ ...src, stale: true }); console.error(`${ch}: остават ${old.length} оферти от ${src.fetched.slice(0, 10)}`); }
}
try { await kaufland(); } catch (e) { keepPrevious('kaufland', e); }
try { lidl(); } catch (e) { keepPrevious('lidl', e); }
fs.writeFileSync(path.join(webDir, 'promos.js'), 'window.PROMOS = ' + JSON.stringify({ generated: new Date().toISOString(), sources, items }) + ';\n');
console.log('Промоции:', sources.map(s => `${s.ch} ${s.matched}/${s.offers}`).join(', '), '→ web/promos.js');
