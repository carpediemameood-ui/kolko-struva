// Статични страници за търсачките, генерирани всяка нощ от готовите данни в web/:
//   ceni/<вид>.html      – цена на вид продукт по вериги и градове (89)
//   gradove/<град>.html  – най-евтиният магазин за основната кошница в града (32)
//   verigi/<верига>.html – как се сравнява веригата с другите и проверката на промоциите ѝ
//   produkti/<продукт>.html – конкретен продукт в 2+ вериги в София, с история на цената
//   indeks/index.html    – индекс на кошницата: промяна за седмица, месец и 90 дни
//   + обзорни страници (ceni/, gradove/, verigi/) и sitemap.xml с всички адреси
// Употреба: node seo.mjs   (след build.mjs, deals.mjs и product-history.mjs)
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const web = path.join(here, '..', 'web');
const SITE = (process.env.SITE_URL || 'https://carpediemameood-ui.github.io/kolko-struva/').replace(/\/?$/, '/');
const SITE_NAME = 'Колко струва кошницата';

// ---------- данните на страницата (същите файлове, които ползва калкулаторът)
const ctx = { window: {} }; vm.createContext(ctx);
const run = f => vm.runInContext(fs.readFileSync(path.join(web, f), 'utf8'), ctx);
run('data.js'); run('deals.js');
const W = ctx.window; const D = W.DATA; const DL = W.DEALS;
for (const c of D.cities) { run(`prices-${c.code}.js`); run(`history-${c.code}.js`); }
const SOF = '68134'; run(`products-${SOF}.js`);
for (let i = 0; i < 128; i++) if (fs.existsSync(path.join(web, 'ph', i + '.js'))) run(`ph/${i}.js`);
const page = fs.readFileSync(path.join(web, 'index.html'), 'utf8');
const PRESET = Function('return ' + page.match(/const PRESET = (\{[^}]*\})/)[1])();
const UMAMI_ID = (page.match(/const UMAMI = \{ id: '([0-9a-f-]*)'/) || [])[1] || '';
const DATE = D.date; const dmy = s => s.slice(8, 10) + '.' + s.slice(5, 7) + '.' + s.slice(0, 4);

// ---------- помощни
const fmt2 = new Intl.NumberFormat('bg-BG', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const eur = v => fmt2.format(v) + ' €';
const pct = v => (v > 0 ? '+' : v < 0 ? '−' : '') + new Intl.NumberFormat('bg-BG', { maximumFractionDigits: 1 }).format(Math.abs(v)) + '%';
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const median = a => { const s = a.filter(x => x != null).sort((x, y) => x - y); const n = s.length; return n ? (n % 2 ? s[(n - 1) / 2] : (s[n / 2 - 1] + s[n / 2]) / 2) : null; };
const BG = { а: 'a', б: 'b', в: 'v', г: 'g', д: 'd', е: 'e', ж: 'zh', з: 'z', и: 'i', й: 'y', к: 'k', л: 'l', м: 'm', н: 'n', о: 'o', п: 'p', р: 'r', с: 's', т: 't', у: 'u', ф: 'f', х: 'h', ц: 'ts', ч: 'ch', ш: 'sh', щ: 'sht', ъ: 'a', ь: 'y', ю: 'yu', я: 'ya' };
const slugify = s => String(s).toLowerCase().replace(/[а-я]/g, c => BG[c] ?? c).replace(/%/g, '-pr').replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 80).replace(/-+$/, '');
const uniq = new Map(); const slugOnce = (ns, s) => { let b = slugify(s) || 'x', k = b, i = 2; while (uniq.has(ns + k)) k = b + '-' + i++; uniq.set(ns + k, 1); return k; };
const chainName = id => D.chains.find(c => c.id === id)?.name || id;
const isShop = c => !c.online && !c.note && !c.merge;   // слятите вериги („Фантастико (ДАР)“) са част от основната   // Метро (само с клиентска карта) и онлайн магазините не влизат в „най-евтино“
const shopM = mem => { const s = mem.filter(m => isShop(D.chains[m[0]])); return s.length ? s : mem; };
const offLabel = c => isShop(c) ? '' : `<span class="u">${c.note ? esc(c.note) : 'онлайн, без доставката'}</span>`;
const OFF_NAMES = D.chains.filter(c => c.note).map(c => c.name).join(', ');
const typeIdx = Object.fromEntries(D.types.map((t, i) => [t.id, i]));
const calcLink = (root, segs) => root + '#' + ['c' + segs.city, ...(segs.t || []).map(([id, q]) => 't' + typeIdx[id].toString(36).padStart(2, '0') + Math.round(q * 1000).toString(36)), ...(segs.q || []).map(([ci, code, q]) => 'q' + ci.toString(36).padStart(2, '0') + code.length.toString(36) + code + Math.round(q * 1000).toString(36))].join('-');

// ---------- шаблон
const CSS_VER = 2;
function render({ file, title, desc, h1, lead, crumbs = [], body, jsonld = [] }) {
  const depth = file.split('/').length - 1; const root = '../'.repeat(depth);
  const url = SITE + file.replace(/index\.html$/, '');
  const bc = { '@context': 'https://schema.org', '@type': 'BreadcrumbList', itemListElement: [{ name: 'Начало', path: '' }, ...crumbs].map((c, i) => ({ '@type': 'ListItem', position: i + 1, name: c.name, item: SITE + c.path })) };
  const html = `<!doctype html>
<html lang="bg">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${esc(title)}</title>
<meta name="description" content="${esc(desc)}">
<link rel="canonical" href="${url}">
<meta property="og:type" content="website"><meta property="og:locale" content="bg_BG"><meta property="og:site_name" content="${SITE_NAME}">
<meta property="og:title" content="${esc(title)}"><meta property="og:description" content="${esc(desc)}"><meta property="og:url" content="${url}">
<meta property="og:image" content="${SITE}og.png"><meta name="twitter:card" content="summary_large_image">
<meta name="theme-color" content="#13694a">
<link rel="icon" href="${root}icon.svg" type="image/svg+xml">
<link rel="stylesheet" href="${root}fonts/fonts.css">
<link rel="stylesheet" href="${root}s.css?v=${CSS_VER}">
${[bc, ...jsonld].map(j => `<script type="application/ld+json">${JSON.stringify(j)}</script>`).join('\n')}
${UMAMI_ID ? `<script defer src="https://cloud.umami.is/script.js" data-website-id="${UMAMI_ID}" data-do-not-track="true" data-exclude-search="true" data-domains="${new URL(SITE).hostname}"></script>` : ''}
</head>
<body>
<header class="top"><div class="wrap bar">
  <a class="brand" href="${root}"><span class="logo" aria-hidden="true"><svg viewBox="0 0 32 32" width="20" height="20"><path d="M10 13l5-7M22 13l-5-7" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" fill="none"/><path d="M4 13h24l-2.7 12.1A2.6 2.6 0 0 1 22.8 27H9.2a2.6 2.6 0 0 1-2.5-1.9L4 13z" fill="currentColor"/><path d="M12 17.5v5M16 17.5v5M20 17.5v5" stroke="var(--accent)" stroke-width="2" stroke-linecap="round"/></svg></span>${SITE_NAME}</a>
  <nav aria-label="Раздели"><a href="${root}ceni/">Цени по продукти</a><a href="${root}gradove/">Градове</a><a href="${root}verigi/">Вериги</a><a href="${root}indeks/">Индекс</a><a class="cta" href="${root}">Калкулатор</a></nav>
</div></header>
<main class="wrap">
  <nav class="crumbs" aria-label="Път"><a href="${root}">Начало</a>${crumbs.map((c, i) => i < crumbs.length - 1 ? ` › <a href="${root}${c.path}">${esc(c.name)}</a>` : ` › <span>${esc(c.name)}</span>`).join('')}</nav>
  <h1>${esc(h1)}</h1>
  ${lead ? `<p class="lead">${lead}</p>` : ''}
  <p class="meta">Данни към ${dmy(DATE)} · обновява се всяка нощ</p>
${body}
</main>
<footer class="foot"><div class="wrap">
  <p><b>Източник:</b> цените, които търговските вериги подават всеки ден към Комисията за защита на потребителите (чл. 55б от Закона за въвеждане на еврото), публикувани като отворени данни на <a href="https://kolkostruva.bg/opendata" rel="noopener" target="_blank">kolkostruva.bg</a>. Информацията е за ориентация – валидна е цената в магазина.</p>
  <p><a href="${root}pravna-informatsiya.html#metodologiya">Методика</a> · <a href="${root}pravna-informatsiya.html#otgovornost">Отказ от отговорност</a> · <a href="${root}pravna-informatsiya.html#poveritelnost">Поверителност</a> · <a href="${root}pravna-informatsiya.html#korektsii">Сигнал за грешка</a></p>
</div></footer>
</body>
</html>
`;
  const out = path.join(web, file); fs.mkdirSync(path.dirname(out), { recursive: true }); fs.writeFileSync(out, html);
  pages.push(file);
}
const pages = [];
const table = (head, rows, cls = '') => `<div class="scroll"><table class="${cls}"><thead><tr>${head.map(h => `<th>${h}</th>`).join('')}</tr></thead><tbody>${rows.join('')}</tbody></table></div>`;

// ---------- стари страници навън (за да не остават изтрити продукти)
for (const d of ['ceni', 'gradove', 'verigi', 'produkti', 'indeks']) fs.rmSync(path.join(web, d), { recursive: true, force: true });

// ---------- кошница по град (днес) – като в калкулатора, режим „типична цена“
const BASKET = Object.entries(PRESET).filter(([id]) => typeIdx[id] != null);
function basketRows(code) {
  const P = W.PRICES[code]; const med = {};
  for (const [id] of BASKET) med[id] = median(D.chains.filter(c => !c.note).map(c => P[id]?.[c.id]?.typ));
  return D.chains.map(c => {
    let total = 0, est = 0, stores = 0; const missing = [];
    for (const [id, q] of BASKET) { const e = P[id]?.[c.id]; if (!e) { missing.push(id); if (med[id] != null) est += med[id] * q; continue; } total += e.typ * q; stores = Math.max(stores, e.st); }
    return { c, total: total + est, est, missing, stores };
  }).filter(r => r.stores > 0 && r.missing.length <= Math.max(2, BASKET.length / 3)).sort((a, b) => a.total - b.total);
}
// дневен индекс на кошницата в града от историята (90 дни).
// Постоянен набор от вериги (с данни поне в 80% от дните); пропуснат ден на верига = последната ѝ стойност,
// за да не „скача“ индексът само защото някоя верига не е подала данни.
function cityIndexSeries(code) {
  const H = W.HIST[code]; const n = H.dates.length;
  const med = Array.from({ length: n }, (_, i) => Object.fromEntries(BASKET.map(([id]) => [id, median(Object.values(H.s[id] || {}).map(a => a[i]))])));
  const per = {};
  for (const c of D.chains.filter(isShop)) {
    per[c.id] = Array.from({ length: n }, (_, i) => {
      let t = 0, miss = 0;
      for (const [id, q] of BASKET) { const v = H.s[id]?.[c.id]?.[i]; if (v == null) { miss++; if (med[i][id] != null) t += med[i][id] * q; } else t += v * q; }
      return miss <= 2 ? t : null;
    });
  }
  const panel = Object.keys(per).filter(id => per[id].filter(v => v != null).length >= n * 0.8);
  for (const id of panel) { const a = per[id]; const first = a.find(v => v != null); let last = first; for (let i = 0; i < n; i++) { if (a[i] == null) a[i] = last; else last = a[i]; } }
  const out = Array.from({ length: n }, (_, i) => panel.length >= 2 ? median(panel.map(id => per[id][i])) : null);
  return { dates: H.dates, v: out, panel: panel.length };
}
const avg = (a, from, to) => { const s = a.slice(Math.max(0, from), to).filter(v => v != null); return s.length ? s.reduce((x, y) => x + y, 0) / s.length : null; };

// ---------- 1) страници по вид продукт
const BIG = ['68134', '56784', '10135', '07079', '63427', '68850'].filter(c => W.PRICES[c]);
const typeSlug = {}; for (const t of D.types) typeSlug[t.id] = slugOnce('t', t.name);
const prodPages = new Map();   // ключ продукт -> slug (страници за продукти в 2+ вериги в София)
const PS = W.PRODUCTS[SOF];
PS.p.forEach((p, i) => { if (p[5].length >= 2) prodPages.set(i, slugOnce('p', p[1])); });
const sizeTxt = (q, pk, t) => pk ? 'за кг' : (t.unit === 'kg' ? (q < 1 ? Math.round(q * 1000) + ' г' : fmt2.format(q).replace(/,00$/, '') + ' кг') : t.unit === 'l' ? (q < 1 ? Math.round(q * 1000) + ' мл' : fmt2.format(q).replace(/,00$/, '') + ' л') : q + ' ' + t.unitLabel);
// градове с история поне в 80% от дните (новите населени места трупат история и не бива да изкривяват средното за страната)
const histCover = code => { const H = W.HIST[code]; let k = 0; for (let i = 0; i < H.dates.length; i++) if (Object.values(H.s).some(byC => Object.values(byC).some(a => a[i] != null))) k++; return k / H.dates.length; };
const STABLE = D.cities.filter(c => histCover(c.code) >= 0.8);
const natTypeMedian = (id, i) => median(STABLE.flatMap(c => Object.values(W.HIST[c.code].s[id] || {}).map(a => a[i])));
const NDAYS = W.HIST[SOF].dates.length;
for (const t of D.types) {
  const chains = D.chains.filter(c => BIG.some(code => W.PRICES[code][t.id]?.[c.id])).sort((a, b) => isShop(b) - isShop(a));
  if (!chains.length) continue;
  const mins = Object.fromEntries(BIG.map(code => [code, Math.min(...chains.filter(isShop).map(c => W.PRICES[code][t.id]?.[c.id]?.typ ?? Infinity))]));
  const rows = chains.map(c => `<tr><th scope="row">${esc(c.name)}${offLabel(c)}</th>${BIG.map(code => { const e = W.PRICES[code][t.id]?.[c.id]; return e ? `<td class="${e.typ === mins[code] ? 'min' : ''}">${eur(e.typ)}${e.as ? ' ≈' : ''}</td>` : '<td class="na">–</td>'; }).join('')}</tr>`);
  const summary = BIG.map(code => { const P = W.PRICES[code][t.id] || {}; const best = Object.entries(P).filter(([cid]) => isShop(D.chains.find(c => c.id === cid) || {})).sort((a, b) => a[1].typ - b[1].typ)[0]; if (!best) return ''; const m = median(Object.values(P).map(e => e.typ)); return `<li>В <b>${esc(D.cities.find(c => c.code === code).name)}</b> най-евтино е в <b>${esc(chainName(best[0]))}</b> – ${eur(best[1].typ)} за ${t.unitLabel}${m ? `, с ${Math.round((1 - best[1].typ / m) * 100)}% под средната цена във веригите` : ''}.</li>`; }).join('');
  const now = natTypeMedian(t.id, NDAYS - 1), m30 = natTypeMedian(t.id, Math.max(0, NDAYS - 31));
  const trend = now && m30 ? `<p>Средната цена в страната за 30 дни: <b>${pct((now / m30 - 1) * 100)}</b> (от ${eur(m30)} на ${eur(now)} за ${t.unitLabel}).</p>` : '';
  const items = PS.p.map((p, i) => ({ p, i })).filter(({ p }) => p[0].includes(typeIdx[t.id])).map(({ p, i }) => ({ p, i, best: Math.min(...shopM(p[5]).map(m => m[2])) })).map(x => ({ ...x, unit: x.p[3] ? x.best : x.best / x.p[2] })).sort((a, b) => a.unit - b.unit).slice(0, 20);
  const prodRows = items.map(({ p, i, best, unit }) => `<tr><th scope="row">${prodPages.has(i) ? `<a href="../produkti/${prodPages.get(i)}.html">${esc(p[1])}</a>` : esc(p[1])}</th><td>${eur(best)}</td><td>${eur(unit)}/${t.unitLabel}</td><td>${p[5].length}</td></tr>`);
  render({
    file: `ceni/${typeSlug[t.id]}.html`,
    title: `Цена на ${t.name.toLowerCase()} днес по вериги | ${SITE_NAME}`,
    desc: `Колко струва ${t.name.toLowerCase()} в Лидл, Кауфланд, Билла и още ${Math.max(0, chains.length - 3)} вериги в София, Пловдив, Варна и Бургас – цена за ${t.unitLabel}, по данни на КЗП към ${dmy(DATE)}.`,
    h1: `Цена на ${t.name.toLowerCase()} днес`, lead: `Типична цена за ${t.unitLabel} по вериги в най-големите градове. Цената е медианата по магазините на веригата за най-евтиния подходящ артикул.`,
    crumbs: [{ name: 'Цени по продукти', path: 'ceni/' }, { name: t.name, path: `ceni/${typeSlug[t.id]}.html` }],
    body: `<ul class="facts">${summary}</ul>${trend}
  <h2>Цена за ${t.unitLabel} по вериги и градове</h2>${table(['Верига', ...BIG.map(code => esc(D.cities.find(c => c.code === code).name))], rows, 'grid')}
  <p class="note">„≈“ – грамажът не е посочен в данните и е предположен. Зелено – най-ниската цена в града${OFF_NAMES ? ` (без ${esc(OFF_NAMES)}, където се пазарува с клиентска карта, и без онлайн магазините)` : ''}.</p>
  ${prodRows.length ? `<h2>Най-евтините конкретни продукти в София</h2>${table(['Продукт', 'Най-ниска цена', `За ${t.unitLabel}`, 'Вериги'], prodRows)}` : ''}
  <p><a class="btn" href="${calcLink('../', { city: SOF, t: [[t.id, t.basket || 1]] })}">Сравни в калкулатора за твоя град</a></p>`,
  });
}
// обзор на видовете
{
  const groups = [...new Set(D.types.map(t => t.group))];
  render({
    file: 'ceni/index.html', title: `Цени на храни и стоки по вериги днес | ${SITE_NAME}`,
    desc: `Цените на ${D.types.length} вида храни и стоки от първа необходимост в ${D.chains.filter(c => !c.merge).length} вериги – по официалните данни на КЗП, всеки ден.`,
    h1: 'Цени по продукти', lead: `${D.types.length} вида храни и стоки, сравнени по вериги и градове. Изберете продукт.`, crumbs: [{ name: 'Цени по продукти', path: 'ceni/' }],
    body: groups.map(g => `<h2>${esc(g)}</h2><ul class="cols">${D.types.filter(t => t.group === g && fs.existsSync(path.join(web, 'ceni', typeSlug[t.id] + '.html'))).map(t => { const m = natTypeMedian(t.id, NDAYS - 1); return `<li><a href="${typeSlug[t.id]}.html">${esc(t.name)}</a>${m ? ` <span class="u">около ${eur(m)}/${t.unitLabel}</span>` : ''}</li>`; }).join('')}</ul>`).join(''),
  });
}

// ---------- 2) страници по град
const citySlug = Object.fromEntries(D.cities.map(c => [c.code, slugOnce('c', c.name)]));
const cityRank = {};
for (const city of D.cities) {
  const rows = basketRows(city.code).filter(r => isShop(r.c));
  if (rows.length < 2) continue;   // страница само където има какво да се сравнява
  cityRank[city.code] = rows;
  const best = rows[0], worst = rows[rows.length - 1];
  const P = W.PRICES[city.code];
  const items = BASKET.map(([id, q]) => { const t = D.types[typeIdx[id]]; const cands = Object.entries(P[id] || {}).filter(([cid]) => isShop(D.chains.find(c => c.id === cid) || {})).sort((a, b) => a[1].typ - b[1].typ); const b = cands[0]; return `<tr><th scope="row"><a href="../ceni/${typeSlug[id]}.html">${esc(t.name)}</a></th><td>${q} ${t.unitLabel}</td><td>${b ? esc(chainName(b[0])) : '–'}</td><td>${b ? eur(b[1].typ) + '/' + t.unitLabel : '–'}</td></tr>`; });
  render({
    file: `gradove/${citySlug[city.code]}.html`,
    title: `Най-евтиният супермаркет в ${city.name} днес | ${SITE_NAME}`,
    desc: `Една и съща кошница от ${BASKET.length} основни продукта в ${city.name}: най-евтино е в ${best.c.name} (${eur(best.total)}), най-скъпо – ${eur(worst.total)}. Сравнение на ${rows.length} вериги по данни на КЗП.`,
    h1: `Най-евтиният супермаркет в ${city.name}`, lead: `Една и съща кошница от ${BASKET.length} основни продукта (хляб, мляко, сирене, яйца, олио, захар и др.) в ${rows.length} вериги в ${city.name}, по типичната цена във всяка верига.`,
    crumbs: [{ name: 'Градове', path: 'gradove/' }, { name: city.name, path: `gradove/${citySlug[city.code]}.html` }],
    body: `<div class="hero-num"><span class="tag">${eur(best.total)}</span> <b>${esc(best.c.name)}</b> е най-евтината верига за основната кошница в ${esc(city.name)}${rows.length > 1 ? `, с ${eur(worst.total - best.total)} (${Math.round((worst.total / best.total - 1) * 100)}%) по-евтино от най-скъпата` : ''}.</div>
  <h2>Класиране на веригите</h2>${table(['#', 'Верига', 'Кошница', 'Разлика', 'Магазини в града'], rows.map((r, i) => `<tr${i === 0 ? ' class="best"' : ''}><td>${i + 1}</td><th scope="row"><a href="../verigi/${r.c.id}.html">${esc(r.c.name)}</a></th><td>${r.missing.length ? '≈ ' : ''}${eur(r.total)}</td><td>${i ? pct((r.total / best.total - 1) * 100) : '—'}</td><td>${r.stores}</td></tr>`))}
  <p class="note">„≈“ – веригата няма данни за някой от продуктите и той е сметнат по средната цена на останалите.</p>
  <h2>Къде е най-евтин всеки продукт</h2>${table(['Продукт', 'Количество', 'Най-евтино в', 'Цена'], items)}
  <p><a class="btn" href="${calcLink('../', { city: city.code })}">Направи своя кошница за ${esc(city.name)}</a></p>`,
  });
}
render({
  file: 'gradove/index.html', title: `Най-евтиният супермаркет по градове | ${SITE_NAME}`,
  desc: `Коя верига е най-евтина за основната кошница в ${Object.keys(cityRank).length} населени места в България – по данни на КЗП, всеки ден.`,
  h1: 'Най-евтиният супермаркет по градове', lead: `Основна кошница от ${BASKET.length} продукта, сравнена във всички вериги в града.`, crumbs: [{ name: 'Градове', path: 'gradove/' }],
  body: table(['Град', 'Най-евтино', 'Кошница', 'Вериги'], D.cities.filter(c => cityRank[c.code]?.length).map(c => { const r = cityRank[c.code]; return `<tr><th scope="row"><a href="${citySlug[c.code]}.html">${esc(c.name)}</a></th><td>${esc(r[0].c.name)}</td><td>${eur(r[0].total)}</td><td>${r.length}</td></tr>`; })),
});

// ---------- 3) страници по верига
const chainIdx = Object.fromEntries(D.chains.map((c, i) => [c.id, i]));
const VERD = { real: 'Реално намаление', inflated: 'По-малко от обявеното', fake: 'Без реално намаление', new: 'Без достатъчно история' };
const chainPages = [];
for (const ch of D.chains) {
  const present = D.cities.filter(c => cityRank[c.code]?.some(r => r.c.id === ch.id));
  if (!present.length) continue; chainPages.push(ch);
  const rows = present.map(c => { const r = cityRank[c.code]; const k = r.findIndex(x => x.c.id === ch.id); const me = r[k]; return `<tr><th scope="row"><a href="../gradove/${citySlug[c.code]}.html">${esc(c.name)}</a></th><td>${k + 1} от ${r.length}</td><td>${me.missing.length ? '≈ ' : ''}${eur(me.total)}</td><td>${k ? pct((me.total / r[0].total - 1) * 100) : 'най-евтина'}</td><td>${me.stores}</td></tr>`; });
  const ci = chainIdx[ch.id]; const ds = DL.items.filter(i => i.c === ci); const cnt = DL.counts ? Object.fromEntries(Object.keys(VERD).map(v => [v, ds.filter(i => i.v === v).length])) : {};
  const top = ds.filter(i => i.v === 'real').sort((a, b) => b.re - a.re).slice(0, 10);
  const firsts = present.filter(c => cityRank[c.code][0].c.id === ch.id).length;
  render({
    file: `verigi/${ch.id}.html`,
    title: `Цени в ${ch.name}: сравнение с другите вериги | ${SITE_NAME}`,
    desc: `Колко струва основната кошница в ${ch.name} в ${present.length} града и как се нарежда спрямо другите вериги; проверка на промоциите на ${ch.name} спрямо цените през предходните 30 дни.`,
    h1: `Цени в ${ch.name}`, lead: `${esc(ch.name)} е в данните за ${present.length} ${present.length === 1 ? 'град' : 'града'}${firsts ? ` и е най-евтината верига за основната кошница в ${firsts} от тях` : ''}.${ch.company ? ` Търговец по данните на КЗП: ${esc(ch.company)}.` : ''}`,
    crumbs: [{ name: 'Вериги', path: 'verigi/' }, { name: ch.name, path: `verigi/${ch.id}.html` }],
    body: `<h2>Основната кошница в ${esc(ch.name)} по градове</h2>${table(['Град', 'Място', 'Кошница', 'Спрямо най-евтината', 'Магазини'], rows)}
  ${ds.length ? `<h2>Проверка на промоциите</h2><p>Промоциите на ${esc(ch.name)} към ${dmy(DL.date)}, сравнени с най-ниската цена през 30-те дни преди тях: ${Object.entries(VERD).map(([v, n]) => `${n.toLowerCase()} – <b>${cnt[v] || 0}</b>`).join(', ')}. Това е автоматично изчисление по данните, подадени от веригата към КЗП, а не установено нарушение.</p>
  ${top.length ? table(['Продукт', 'Цена', 'Преди', 'Намаление спрямо 30-те дни преди това'], top.map(i => `<tr><th scope="row">${esc(i.n)}</th><td>${eur(i.eff)}</td><td>${eur(i.reg)}</td><td>−${i.re}%</td></tr>`)) : ''}` : ''}
  <p><a class="btn" href="../#vp">Всички проверени промоции</a></p>`,
  });
}
render({
  file: 'verigi/index.html', title: `Търговски вериги: сравнение на цените | ${SITE_NAME}`,
  desc: `${chainPages.length} търговски вериги в България, сравнени по цената на основната кошница и по честността на промоциите им.`,
  h1: 'Вериги', lead: 'Изберете верига, за да видите как се нарежда по цена във всеки град и как стоят промоциите ѝ.', crumbs: [{ name: 'Вериги', path: 'verigi/' }],
  body: `<ul class="cols">${chainPages.map(c => `<li><a href="${c.id}.html">${esc(c.name)}</a></li>`).join('')}</ul>`,
});

// ---------- 4) страници за конкретни продукти (София, 2+ вериги)
const phShard = key => { let h = 5381; for (let i = 0; i < key.length; i++) h = ((h * 33) ^ key.charCodeAt(i)) >>> 0; return h % 128; };
const hist = key => { const sh = W.PH?.[phShard(key)]; const rle = sh?.k[key]; if (!rle) return null; const a = []; for (let j = 0; j < rle.length; j += 2) for (let r = 0; r < rle[j + 1]; r++) a.push(rle[j] > 0 ? rle[j] / 100 : null); return { d: sh.d, a }; };
for (const [i, slug] of prodPages) {
  const p = PS.p[i]; const t = D.types[p[0][0]]; const brand = p[4] >= 0 ? PS.b[p[4]] : null;
  const mem = [...p[5]].sort((a, b) => isShop(D.chains[b[0]]) - isShop(D.chains[a[0]]) || a[2] - b[2]); const sm = shopM(mem); const lo = sm[0][2], hi = sm[sm.length - 1][2];   // Метро и онлайн – най-отдолу
  let best = null;
  const rows = mem.map(m => { const c = D.chains[m[0]]; const h = hist(m[0] + '|' + m[1]); let mn = null; if (h) h.a.forEach((v, d) => { if (v != null && (!mn || v < mn.v)) mn = { v, d: h.d[d] }; if (v != null && sm.includes(m) && (!best || v < best.v)) best = { v, d: h.d[d], c: c.name }; });
    const unit = p[3] ? m[2] : m[2] / p[2];
    return `<tr${m === sm[0] ? ' class="best"' : ''}><th scope="row">${esc(c.name)}${isShop(c) ? '' : ` <span class="tag-s">${c.note ? 'с карта' : 'онлайн'}</span>`}${m[7] ? `<span class="u">${esc(m[7])}</span>` : ''}</th><td>${eur(m[2])}${m[5] ? ' <span class="tag-s">промо</span>' : ''}${m[6] ? ' ≈' : ''}${m[3] > m[2] + 0.004 ? `<span class="u">редовна ${eur(m[3])}</span>` : ''}</td><td>${eur(unit)}/${t.unitLabel}</td><td>${mn ? eur(mn.v) + `<span class="u">на ${dmy(mn.d)}</span>` : '–'}</td><td>${m[4]}</td></tr>`; });
  const add = mem.filter(m => /^[A-Za-z0-9]{1,35}$/.test(m[1]))[0];
  const offers = { '@type': 'AggregateOffer', priceCurrency: 'EUR', lowPrice: Math.min(...mem.map(m => m[2])).toFixed(2), highPrice: Math.max(...mem.map(m => m[2])).toFixed(2), offerCount: mem.length };
  render({
    file: `produkti/${slug}.html`,
    title: `${p[1]} – цена в ${mem.length} вериги | ${SITE_NAME}`,
    desc: `${p[1]}: от ${eur(lo)} в ${chainName(D.chains[sm[0][0]].id)} до ${eur(hi)} – цени в ${mem.length} вериги в София и най-ниската цена за последните 90 дни, по данни на КЗП.`,
    h1: p[1], lead: `${brand ? `Марка: <b>${esc(brand)}</b> · ` : ''}${esc(t.name)} · ${sizeTxt(p[2], p[3], t)} · в ${mem.length} вериги в София.`,
    crumbs: [{ name: 'Цени по продукти', path: 'ceni/' }, { name: t.name, path: `ceni/${typeSlug[t.id]}.html` }, { name: p[1], path: `produkti/${slug}.html` }],
    jsonld: [{ '@context': 'https://schema.org', '@type': 'Product', name: p[1], ...(brand ? { brand: { '@type': 'Brand', name: brand } } : {}), category: t.name, offers }],
    body: `<div class="hero-num"><span class="tag">${eur(lo)}</span> най-ниска цена днес – <b>${esc(D.chains[sm[0][0]].name)}</b>${sm.length > 1 ? `, с ${eur(hi - lo)} (${Math.round((hi / lo - 1) * 100)}%) по-евтино от най-скъпата верига` : ''}.</div>
  ${table(['Верига', 'Цена', `За ${t.unitLabel}`, 'Най-ниска за 90 дни', 'Магазини'], rows)}
  ${best ? `<p>Най-ниската цена за последните 90 дни: <b>${eur(best.v)}</b> в ${esc(best.c)} на ${dmy(best.d)}.</p>` : ''}
  <p class="note">Цените са медиана по магазините на веригата в София. „Най-ниска за 90 дни“ е платимата цена като медиана по магазините на веригата в страната.${sm.length < mem.length ? ` Не се сравняват за най-ниска цена: ${mem.filter(m => !sm.includes(m)).map(m => D.chains[m[0]]).map(c => `${esc(c.name)} (${c.note ? 'само с клиентска карта' : 'онлайн, без доставката'})`).join(', ')}.` : ''} Името на продукта е изписано без съкращения; оригиналите от КЗП са в калкулатора.</p>
  <p><a class="btn" href="${calcLink('../', { city: SOF, q: add ? [[add[0], add[1], 1]] : [] })}">Сравни в калкулатора (и в твоя град)</a> <a href="../ceni/${typeSlug[t.id]}.html">Всички цени: ${esc(t.name.toLowerCase())}</a></p>`,
  });
}

// ---------- 5) индекс на кошницата
{
  const series = Object.fromEntries(D.cities.map(c => [c.code, cityIndexSeries(c.code)]));
  const dates = series[SOF].dates; const n = dates.length;
  const nat = dates.map((_, i) => median(D.cities.map(c => series[c.code].v[i])));
  // промени: средното за последните 7 дни спрямо средното за 7 дни преди k дни (по-стабилно от сравнение на два отделни дни)
  const now7 = avg(nat, n - 7, n);
  const ch = k => { const b = avg(nat, n - 7 - k, n - k); return now7 && b ? (now7 / b - 1) * 100 : null; };
  const ma = nat.map((_, i) => avg(nat, i - 6, i + 1));
  // по вид: само клетки (град × верига) с данни поне в 80% от дните, пропуските с последната стойност – както при кошницата
  const stableTypeSeries = id => {
    const cells = [];
    for (const c of D.cities) for (const arr of Object.values(W.HIST[c.code].s[id] || {})) {
      if (arr.filter(v => v != null).length < n * 0.8) continue;
      const a = [...arr]; let last = a.find(v => v != null); for (let i = 0; i < n; i++) { if (a[i] == null) a[i] = last; else last = a[i]; } cells.push(a);
    }
    return cells.length >= 5 ? dates.map((_, i) => median(cells.map(a => a[i]))) : dates.map(() => null);
  };
  const typeSeries = Object.fromEntries(D.types.map(t => [t.id, stableTypeSeries(t.id)]));
  const movers = D.types.map(t => { const s = typeSeries[t.id]; const a = avg(s, n - 7, n), b = avg(s, n - 14, n - 7); return a && b ? { t, c: (a / b - 1) * 100, a, b } : null; }).filter(Boolean).sort((x, y) => y.c - x.c);
  const up = movers.filter(m => m.c > 0.5).slice(0, 6), down = movers.filter(m => m.c < -0.5).slice(-6).reverse();
  // графика (SVG)
  const vals = nat.filter(v => v != null); const lo = Math.floor(Math.min(...vals) * 0.98), hi = Math.ceil(Math.max(...vals) * 1.02);
  const X = i => 48 + i * (692 / (n - 1)), Y = v => 16 + (1 - (v - lo) / (hi - lo)) * 190;
  const line = arr => arr.map((v, i) => v == null ? null : `${X(i).toFixed(1)},${Y(v).toFixed(1)}`).filter(Boolean).join(' ');
  const pts = line(ma), daily = line(nat);
  const ticks = [lo, (lo + hi) / 2, hi].map(v => `<line x1="48" x2="740" y1="${Y(v)}" y2="${Y(v)}" class="g"/><text x="42" y="${Y(v) + 4}" text-anchor="end">${eur(v)}</text>`).join('');
  const xt = [0, Math.floor(n / 2), n - 1].map(i => `<text x="${X(i)}" y="226" text-anchor="${i === 0 ? 'start' : i === n - 1 ? 'end' : 'middle'}">${dmy(dates[i]).slice(0, 5)}</text>`).join('');
  const svg = `<svg class="chart" viewBox="0 0 760 232" role="img" aria-label="Индекс на кошницата за 90 дни">${ticks}${xt}<polyline points="${daily}" class="ln2"/><polyline points="${pts}" class="ln"/><circle cx="${X(n - 1)}" cy="${Y(ma[n - 1])}" r="4.5" class="pt"/></svg>`;
  const cityRows = D.cities.filter(c => series[c.code].v[n - 1] != null).map(c => { const v = series[c.code].v; const a = avg(v, n - 7, n), b = avg(v, n - 14, n - 7); return { c, a, w: a && b ? (a / b - 1) * 100 : null }; }).sort((x, y) => x.a - y.a);
  render({
    file: 'indeks/index.html', title: `Индекс на кошницата: как се менят цените в България | ${SITE_NAME}`,
    desc: `Колко струва основната кошница от ${BASKET.length} продукта в България и как се промени за седмица (${ch(7) != null ? pct(ch(7)) : '–'}), месец и 90 дни – по официалните данни на КЗП.`,
    h1: 'Индекс на кошницата', lead: `Цената на една и съща кошница от ${BASKET.length} основни продукта: медиана по веригите в града, после медиана по ${D.cities.length} града. Обновява се всяка нощ.`,
    crumbs: [{ name: 'Индекс на кошницата', path: 'indeks/' }],
    body: `<div class="kpis"><div><small>Кошницата, средно за последните 7 дни</small><b>${eur(now7)}</b></div><div><small>Спрямо предходната седмица</small><b class="${ch(7) > 0 ? 'up' : 'down'}">${ch(7) != null ? pct(ch(7)) : '–'}</b></div><div><small>Спрямо преди месец</small><b class="${ch(30) > 0 ? 'up' : 'down'}">${ch(30) != null ? pct(ch(30)) : '–'}</b></div><div><small>Спрямо преди ${n - 7} дни</small><b class="${ch(n - 7) > 0 ? 'up' : 'down'}">${ch(n - 7) != null ? pct(ch(n - 7)) : '–'}</b></div></div>
  ${svg}
  <p class="note">Тънката линия е дневната стойност, плътната – средното за 7 дни. Промените са между средните за 7 дни, за да не се влияят от дни, в които някоя верига не е подала данни.</p>
  <h2>Най-голяма промяна за седмицата</h2>
  <div class="two"><div><h3>Поскъпване</h3>${up.length ? `<ul>${up.map(m => `<li><a href="../ceni/${typeSlug[m.t.id]}.html">${esc(m.t.name)}</a> <b class="up">${pct(m.c)}</b> <span class="u">${eur(m.b)} → ${eur(m.a)}/${m.t.unitLabel}</span></li>`).join('')}</ul>` : '<p class="note">Няма поскъпване над 0,5%.</p>'}</div>
  <div><h3>Поевтиняване</h3>${down.length ? `<ul>${down.map(m => `<li><a href="../ceni/${typeSlug[m.t.id]}.html">${esc(m.t.name)}</a> <b class="down">${pct(m.c)}</b> <span class="u">${eur(m.b)} → ${eur(m.a)}/${m.t.unitLabel}</span></li>`).join('')}</ul>` : '<p class="note">Няма поевтиняване над 0,5%.</p>'}</div></div>
  <h2>По градове</h2>${table(['Град', 'Кошницата (средно за 7 дни)', 'Спрямо предходната седмица'], cityRows.map(r => `<tr><th scope="row"><a href="../gradove/${citySlug[r.c.code]}.html">${esc(r.c.name)}</a></th><td>${eur(r.a)}</td><td class="${r.w > 0 ? 'up' : r.w < 0 ? 'down' : ''}">${r.w != null ? pct(r.w) : '–'}</td></tr>`))}
  <p class="note">Кошницата: ${BASKET.map(([id, q]) => `${esc(D.types[typeIdx[id]].name.toLowerCase())} (${q} ${D.types[typeIdx[id]].unitLabel})`).join(', ')}. Еднодневни скокове от непълни данни се изглаждат.</p>`,
  });
}

// ---------- карта на сайта
const all = ['', 'pravna-informatsiya.html', ...pages.map(f => f.replace(/index\.html$/, ''))];
fs.writeFileSync(path.join(web, 'sitemap.xml'), `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${all.map(u => `  <url><loc>${SITE}${u}</loc><lastmod>${DATE}</lastmod></url>`).join('\n')}\n</urlset>\n`);
console.log(`Страници за търсачките: ${pages.length} (видове ${D.types.length}, градове ${Object.keys(cityRank).length}, вериги ${chainPages.length}, продукти ${prodPages.size}, индекс) → sitemap.xml с ${all.length} адреса`);
