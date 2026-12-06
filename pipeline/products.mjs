// Конкретни продукти: един и същ артикул (марка + грамаж + вариант) във всички вериги.
// Името се разбива на думи; общите думи (мляко, краве, вакуум, гр…) се махат, остават отличителните (марка, вариант).
// Латиница и кирилица се свеждат до един запис („COLGATE“ = „Колгейт“), а думите се сравняват по първите 4 букви.
import { TYPES, CHAINS } from './catalog.mjs';
import { median } from './core.mjs';

const TR = [['dzh', 'дж'], ['zh', 'ж'], ['sh', 'ш'], ['ch', 'ч'], ['ts', 'ц'], ['ya', 'я'], ['yu', 'ю'], ['a', 'а'], ['b', 'б'], ['c', 'к'], ['d', 'д'], ['e', 'е'], ['f', 'ф'], ['g', 'г'], ['h', 'х'], ['i', 'и'], ['j', 'дж'], ['k', 'к'], ['l', 'л'], ['m', 'м'], ['n', 'н'], ['o', 'о'], ['p', 'п'], ['q', 'к'], ['r', 'р'], ['s', 'с'], ['t', 'т'], ['u', 'у'], ['v', 'в'], ['w', 'у'], ['x', 'кс'], ['y', 'и'], ['z', 'з']];
export const translit = w => { let s = w; for (const [a, b] of TR) s = s.split(a).join(b); return s; };
// различни изписвания на една марка
const ALIAS = [[/^тчибо|^чибо/, 'чибо'], [/^джакоб|^якоб/, 'якоб'], [/^акуафр|^аквафр/, 'аквафр'], [/^пресид|^презид/, 'презид'], [/^булгари|^българи/, 'българик'], [/^булгарч|^българч/, 'българч'], [/^хипп?$/, 'хип'], [/^дове$|^дав$/, 'дав'], [/^ухитен|^уайтен/, 'уайт'], [/^лаваз|^лавац/, 'лава'], [/^нескаф/, 'неск'], [/^мерон/, 'мерон'], [/^сенсод/, 'сенс'], [/^елмекс/, 'елме'], [/^палмол/, 'палм'], [/^фаири|^феъри/, 'феър'], [/^олимпус|^олимп/, 'олимп'], [/^пилос/, 'пилос'], [/^милбона/, 'милб'], [/^клевър|^клевер/, 'клев'], [/^кукл/, 'кукл'], [/^милки|^милкид/, 'милки'], [/^счаум|^шаум/, 'шаум'], [/^гарни/, 'гарн'], [/^брас|^браз/, 'браз'], [/^едусч|^едуш/, 'едуш'], [/^джимок|^гимок/, 'гимок'], [/^давидоф/, 'дави'], [/^далмаи|^далмай/, 'далм'], [/^бялет|^биалет/, 'биал']];
export const canon = w => { let t = translit(w); for (const [re, v] of ALIAS) if (re.test(t)) return v; return t.length >= 4 ? t.slice(0, 4) : t; };

// общи думи: видове продукти, описания, опаковки, мерни единици
const GENERIC_WORDS = `мляко млечен млечна млечни краве кисело прясно сирене саламурено бяло бял бели бяла кашкавал масло маргарин извара кварк
шампоан балсам сапун течен паста зъби четка четки вино вина ракия бира кафе мляно мляна зърна зърно чай пюре каша бебешка бебешко
хляб хлебче питка франзела шоколад кроасан кроасани баница баничка точени кори лютеница домати доматено доматена доматен пасирани белени кубчета
боб фасул леща грах маслини спагети макарони пене фусили ориз захар сол брашно олио слънчогледово маслиново зехтин оцет винен ябълков
ябълки банани портокали лимони картофи морков моркови зеле краставици чесън гъби печурки лук пиле пилешко пилешки пилешка пуешко пуешки
свинско свински свинска телешко телешки телешка месо кайма кренвирши кренвирш шунка салам шпек луканка филе бут бутче плешка врат шол
скумрия пъстърва сьомга риба яйца яйце вода минерална изворна трапезна тоалетна хартия кърпи кърпички мокри влажни препарат съдове бисквити
без със за от на по до над под при нов нова ново нови
вакуум вак кутия кутийка буркан бутилка бут консерва пакет пакетче плик тарелка тарел опаковка опак кофичка чаша гастро pvc пвц пвк
насипно насипна насипен кг гр мл литър литра бр броя брой пак xxl ксксл sk1 ск1 знп бдс бдc
нарязан нарязана нарязано нарязани слайс цял цяло цели охладено охладен охладена замразено замразена замр
масленост мазнини размер клас клас1 произход пр-д прод българия български българско българска гърция испания италия германия гръцко гръцки
полусухо сухо червено бяло розе обикновени обикновен
`;
const GENERIC = new Set(GENERIC_WORDS.split(/\s+/).filter(Boolean).map(w => canon(w)));
for (const t of TYPES) for (const w of t.name.toLowerCase().split(/[^a-zа-я]+/)) if (w.length >= 3) GENERIC.add(canon(w));

// думи, които правят продукта различен, ако са само в едното име
const VARIANT = new Set(`лактоза безлактозно био пушен пушено пушена настърган настъргано нарязан слайс лайт light протеин протеинов безкофеинов декофеинизирано
без глутен пълнозърнест пълнозърнести интенз интензо intense мини макси детски кидс kids
свински свинско свинска пилешки пилешко пилешка пуешки пуешко пуешка телешки телешко телешка говежди говеждо говежда агнешки агнешко агнешка
`.split(/\s+/).filter(Boolean).map(w => canon(w)));
// отличителни, но не са марки (описания, линии, вкусове)
const NOT_BRAND = new Set(`био билков билкова класик классик classic голд gold премиум premium екстра extra крема crema арома aroma интенз интензо intense
еспресо еспрессо espresso селекшън selection натурал natural фреш fresh супер super ултра ultra актив active тотал total сенситиве sensitive
ягоди сок кето козе козе шам ванилия ягода какао лешник лешници мента лайка шипка горски малина праскова кайсия череша манго ябълка круша лимон портокал мед
мерло каберне совиньон шардоне мавруд мискет траминер пино ноар сира рубин мелник блан фран мускат розе
домашно домашна селско селски фермерско фермерски традиционно традиционен оригинал original
безлактозно лактоза вкус вкусно деца детско грил кофа метална метал котидж сал знп бдс пр-д прясна прясно краве кравето салата хапки
нашето нашата наш наша кубчета филийки филийка резен резени парче парчета пита питка кръгъл кръгла блок
dental дентал сва съд wash уош пил черни върджин virgin шато chateau екстра
турция гърция испания италия македония египет мароко холандия нидерландия полша германия франция сърбия румъния унгария чили перу аржентина юар еквадор
колумбия бразилия китай израел австрия белгия дания португалия словения хърватия албания кипър тунис кения индия виетнам тайланд коста рика нова зеландия
хот дог clean pure nourish комфорт comfort интенсо intenso еспр espr
настърган двойно двойна добавена алпийско коледен коледна бланширан едрозърнест дългозърнест пресен пресни прясна златен златни златна черен черна шарени шарен
розови розова розов плодово плодови плодова безмлечна безмлечно глутен безглутенова безглутенов безкофеиново безкофеинов алкална дребни дребна цветни сортиран пикантен пикантна
сметанено сметаново пластмасова начупен квасен многозърнест многозърнеста немско немски ирландско ирландски ръчно къпани водна семена ленено занаятчийски овесени вечерна сини
рафинирана рафинирано спиртна лозова крушова кайсиева годишна интимни козметични нежни градински нормална нормален чаено чаени мицеларен хранено мариновано окрехкотено липов
имуно планински корен стройна туристически вълшебно утринен успокоителен рустикален майсторски английска английски месни вътрешности пърлено кълцани чувствителни чувствителен
намалено триъгълен триъгълна трицветни мини индустриален северно нечистена късоплодни нефолирани мароканска десертен десертно рециклирана сварен сварени фермерска фина фино
изпарена ситна ситно традиционен средна среден сушени сушен турски увредена пушени пушен вегетарианска траен нискомаслено нискомаслена пречистено датско датски селска селски
постни жарена жарен виенска виенски медена меден естествен естествена мътен карамелени млени култивирани кралски кралска веган кофеинов люти печена печен небелени приготвени
топено топен сурово сурова стерилизиран стерилизирано семейна семеен ментов пазарен медицински френски френско дамски провансалски асорти лингуини ригатони букатини кончилиети
борлоти канелини бишкоти закуска дни свети краковски краковска московски ловджийска ловджийски смядовска панагюрска одрински одринско македонска шопска шопско тракийски тракийска
троянска троянско славянски сръбски сръбска болярски болярска народен народна домашен селско дядова бабина бабаитско вълшебен старинен старинна родопско родопски родопска балкански балканско балканска medium baby бейби
`.split(/\s+/).filter(Boolean).map(w => translit(w)));
// по цялата дума (или начало от 5+ букви: „интенз“ -> „интензивен“), за да не се блокират марки като „Freshona“ заради „фреш“
const NB_PREFIX = [...NOT_BRAND].filter(x => x.length >= 5);
const notBrand = w => { const t = translit((w || '').toLowerCase()); return NOT_BRAND.has(t) || NB_PREFIX.some(p => t.startsWith(p)); };
// марки от няколко думи (разпознават се преди отделните думи)
const BRAND_PHRASES = [
  [/наше\s*село|nashe\s*selo/i, 'Наше село'], [/бор\s*-?\s*чвор|bor\s*chvor/i, 'Бор Чвор'], [/мое\s*твое\s*наше|moe\s*tvoe/i, 'Мое твое наше'],
  [/milk[iy]\s*dream|милки\s*дрийм/i, 'Milki Dream'], [/lb\s*bulgaricum|lb\s*булгарикум|лб\s*българикум/i, 'LB Bulgaricum'], [/nova\s*brasilia|нова\s*бразилия/i, 'Nova Brasilia'],
  [/my\s*day|май\s*дей/i, 'My Day'], [/златна\s*жетва|zlatna\s*zhetva/i, 'Златна жетва'], [/родна\s*стряха/i, 'Родна стряха'],
  [/дядо\s*иван/i, 'Дядо Иван'], [/k-?classic|к-класик/i, 'K-Classic'], [/deutsche\s*markenbutter/i, 'Deutsche Markenbutter'],
  [/ferrero\s*rocher|фереро\s*роше/i, 'Ferrero Rocher'], [/ritter\s*sport|ритер\s*спорт/i, 'Ritter Sport'], [/head\s*(&|and)?\s*shoulders|хед\s*енд\s*шолдърс/i, 'Head & Shoulders'],
  [/oral\s*-?\s*b|орал\s*-?\s*би/i, 'Oral-B'], [/four\s*friends/i, 'Four Friends'], [/gorna\s*bania|горна\s*баня/i, 'Горна баня'],
  [/zlatno\s*dobrudzhansko|златно\s*добруджанско/i, 'Златно добруджанско'], [/7\s*days|7\s*дейс/i, '7 Days'], [/schauma|шаума/i, 'Schauma'], [/димитър\s*маджаров/i, 'Маджаров'],
];
const rawWords = name => name.replace(/([a-zа-я])([A-ZА-Я])/g, '$1 $2').split(/[^A-Za-zА-Яа-яЁё]+/).filter(w => w.length >= 3 && !/^(гр|кг|мл|бр|ml|kg|gr)$/i.test(w));
// отличителни думи на името: канонична форма -> оригинал (за показване)
export function distinct(name) {
  const m = new Map();
  for (const w of rawWords(name)) { const c = canon(w.toLowerCase()); if (!GENERIC.has(c) && !m.has(c)) m.set(c, w); }
  return m;
}
const fatOf = n => { const m = n.match(/(\d+(?:[.,]\d+)?)\s*%/); return m ? m[1].replace(',', '.') : null; };
const upperRatio = s => { const l = s.replace(/[^A-Za-zА-Яа-я]/g, ''); return l ? l.replace(/[^A-ZА-Я]/g, '').length / l.length : 1; };

// ---- групиране по град
// rows: чистите редове на деня (с полето bad); връща { [град]: { b: [марки], p: [продукти] } }
// артикулите на една верига по градове (медиана по магазините) – пазят се в кеша, за да не изчезват
// продуктите на веригата в дните, в които тя не е подала файл към КЗП
export function chainItems(rows, chainId) {
  const by = {}; const seen = new Set();
  for (const r of rows) {
    if (r.bad || r.chain !== chainId) continue;
    const m = (by[r.city] ??= new Map()); const k = r.code;
    let it = m.get(k);
    if (!it) { it = { name: r.name, dn: r.dn || r.name, types: new Set(), qty: r.qty, perKg: r.perKg, assumed: r.assumed, effs: [], prices: [], promos: 0, stores: new Set() }; m.set(k, it); }
    it.types.add(r.type);
    const sk = r.city + '|' + k + '|' + r.store; if (seen.has(sk)) continue; seen.add(sk);
    it.effs.push(r.eff); it.prices.push(r.price); if (r.promo) it.promos++; it.stores.add(r.store);
  }
  const out = {};
  for (const [city, m] of Object.entries(by)) out[city] = [...m].map(([code, it]) => [code, it.name, it.dn, [...it.types], it.qty, it.perKg ? 1 : 0, it.assumed ? 1 : 0,
    +median(it.effs).toFixed(3), +median(it.prices).toFixed(3), it.promos > it.effs.length / 2 ? 1 : 0, it.stores.size]);
  return out;
}

// carry: { [верига]: { date, items: резултат от chainItems } } – за веригите без файл за деня
export function buildProducts(rows, cities, dict = { proper: {}, common: [] }, carry = {}) {
  const commonW = new Set(dict.common || []); const properW = dict.proper || {};
  const brandOk = w => { const k = (w || '').toLowerCase(); return !!properW[k] || /^[a-z]/i.test(w) || !commonW.has(k); };
  const typeIdx = Object.fromEntries(TYPES.map((t, i) => [t.id, i]));
  const chainIdx = Object.fromEntries(CHAINS.map((c, i) => [c.id, i]));
  const out = {};
  for (const city of cities) {
    // 1) артикул на веригата (код): цена = медиана по магазините
    const items = new Map(); const seen = new Set();
    for (const r of rows) {
      if (r.bad || r.city !== city) continue;
      const k = r.chain + '|' + r.code;
      let it = items.get(k);
      if (!it) { it = { chain: r.chain, code: r.code, name: r.name, dn: r.dn || r.name, types: new Set(), qty: r.qty, perKg: r.perKg, assumed: r.assumed, effs: [], prices: [], promos: 0, stores: new Set() }; items.set(k, it); }
      it.types.add(r.type);                                   // един артикул може да е в няколко вида
      const sk = k + '|' + r.store; if (seen.has(sk)) continue; seen.add(sk);
      it.effs.push(r.eff); it.prices.push(r.price); if (r.promo) it.promos++; it.stores.add(r.store);
    }
    // веригите без файл за деня: последните им артикули (с датата им)
    for (const [chain, c] of Object.entries(carry)) for (const [code, name, dn, types, qty, perKg, assumed, eff, price, promo, st] of c.items[city] || []) {
      items.set(chain + '|' + code, { chain, code, name, dn, types: new Set(types), qty, perKg: !!perKg, assumed: !!assumed, effs: [eff], prices: [price], promos: promo, stores: { size: st }, old: c.date });
    }
    // 2) кофи: основен вид + грамаж + масленост
    const buckets = new Map();
    for (const it of items.values()) {
      const tIdx = Math.min(...[...it.types].map(t => typeIdx[t]));
      it.tmain = tIdx; it.d = distinct(it.name); it.fat = fatOf(it.name);
      it.bb = new Set([...it.d].filter(([c, w]) => !notBrand(w) && brandOk(w)).map(([c]) => c));   // думи, които могат да са марка
      it.b1 = [...it.bb][0];
      const key = tIdx + '|' + (it.perKg ? 'kg' : it.qty.toFixed(3)) + '|' + (it.fat || '');
      if (!buckets.has(key)) buckets.set(key, []);
      buckets.get(key).push(it);
    }
    // 3) групи в кофата: общи отличителни думи (≥60% от по-краткото име), най-много един артикул от верига
    const groups = [];
    for (const list of buckets.values()) {
      for (const it of list) it.price = median(it.effs);
      // основател на групата: артикул с реален грамаж и най-подробно име
      list.sort((a, b) => a.assumed - b.assumed || b.d.size - a.d.size || b.stores.size - a.stores.size);
      const gs = [];
      for (const it of list) {
        let best = null, bestSc = 0;
        if (it.d.size) for (const g of gs) {
          if (g.chains.has(it.chain) || !g.d.size) continue;
          let inter = 0; for (const w of it.d.keys()) if (g.d.has(w)) inter++;
          if (inter / Math.min(it.d.size, g.d.size) < 0.75) continue;
          // марка: продукт без марка не се слепва с марков („Совиньон блан“ ≠ „Sophia Совиньон блан“), а марковите трябва да имат обща марка
          // (първата марка-дума на всяко име трябва да я има и в другото: „Intenso“ на Лидл ≠ „Eduscho Espresso Intenso“)
          if (it.bb.size || g.bb.size) { if (!it.bb.size || !g.bb.size || !g.bb.has(it.b1) || !it.bb.has(g.b1)) continue; }
          // различаващи думи (без лактоза, био, пушен, настърган…) само в едното име = друг продукт
          let variant = false;
          for (const w of it.d.keys()) if (!g.d.has(w) && VARIANT.has(w)) variant = true;
          for (const w of g.d.keys()) if (!it.d.has(w) && VARIANT.has(w)) variant = true;
          if (variant) continue;
          // цената трябва да е съпоставима (иначе е друга опаковка или грешка)
          const jac = inter / (it.d.size + g.d.size - inter);
          if (jac < 0.3) continue;
          // при силно съвпадение на името се допуска по-голяма разлика в цената (напр. Лидл е с 30% по-евтин)
          const ratio = it.price / median(g.members.map(m => m.price));
          const [lo, hi] = it.assumed ? (jac >= 0.6 ? [0.5, 1.5] : [0.7, 1.4]) : [0.5, 1.8];
          if (ratio < lo || ratio > hi) continue;
          if (jac > bestSc) { best = g; bestSc = jac; }
        }
        if (best) { best.members.push(it); best.chains.add(it.chain); }
        else gs.push({ members: [it], chains: new Set([it.chain]), d: new Map(it.d), bb: it.bb, b1: it.b1 });
      }
      groups.push(...gs);
    }
    // 4) марка = първата отличителна дума в имената (гласуване между веригите)
    const labelCnt = new Map();
    for (const g of groups) for (const it of g.members) for (const [c, w] of it.d) {
      if (notBrand(w) || !brandOk(w)) continue;                  // етикетът идва само от думи, които могат да са марка
      const k = it.tmain + '|' + c; const nice = properW[w.toLowerCase()] || (w[0].toUpperCase() + w.slice(1).toLowerCase());
      const m = labelCnt.get(k) ?? new Map(); m.set(nice, (m.get(nice) || 0) + 1); labelCnt.set(k, m);
    }
    // етикетът на марката: най-честото изписване в същия вид продукт („Lavazza“ = „Лаваца“ при кафето),
    // а не във всички видове („Melitta“ при кафето и „Мелиса“ при пастата имат еднакви първи 4 букви)
    const niceOf = w => properW[w.toLowerCase()] || (w[0].toUpperCase() + w.slice(1).toLowerCase());
    // една марка в различни видове = еднакви първи букви и поне едно общо изписване („Мелиса“ при пастата и при макароните)
    const unionLabel = new Map(); const byCanon = new Map();
    for (const k of labelCnt.keys()) { const c = k.slice(k.indexOf('|') + 1); if (!byCanon.has(c)) byCanon.set(c, []); byCanon.get(c).push(k); }
    for (const keys of byCanon.values()) {
      const clusters = [];
      for (const k of keys) {
        const m = labelCnt.get(k); const sp = [...m.keys()].map(x => x.toLowerCase());
        let cl = clusters.find(x => sp.some(s => x.sp.has(s)));
        if (!cl) clusters.push(cl = { sp: new Set(), keys: [], cnt: new Map() });
        sp.forEach(s => cl.sp.add(s)); cl.keys.push(k); for (const [n, v] of m) cl.cnt.set(n, (cl.cnt.get(n) || 0) + v);
      }
      for (const cl of clusters) { const best = [...cl.cnt.entries()].sort((a, b) => b[1] - a[1])[0][0]; for (const k of cl.keys) unionLabel.set(k, best); }
    }
    // една марка на латиница и на кирилица в различни видове („Nestle“ = „Нестле“, „Mutti“ = „Мути“):
    // общ етикет – по-честото изписване; само за имена от 4+ букви („Red“ и „Ред“ остават отделно)
    const fk = s => translit(s.toLowerCase()).replace(/ьо/g, 'о').replace(/[^а-я]/g, '').replace(/(.)\1+/g, '$1');
    const tot = new Map();
    for (const [k, lab] of unionLabel) { let n = 0; for (const v of labelCnt.get(k).values()) n += v; tot.set(lab, (tot.get(lab) || 0) + n); }
    const pick = new Map();
    for (const [lab, n] of tot) { const f = fk(lab); if (f.length < 4) continue; const cur = pick.get(f); if (!cur || n > tot.get(cur)) pick.set(f, lab); }
    for (const [k, lab] of unionLabel) { const f = fk(lab); if (f.length >= 4 && pick.get(f) !== lab) unionLabel.set(k, pick.get(f)); }
    const labelOf = (g, c) => {
      if (c.startsWith('фраза:')) return c.slice(6);
      const u = unionLabel.get(g.members[0].tmain + '|' + c); if (u) return u;
      const glob = new Map();
      const m = new Map();
      for (const it of g.members) { const w = it.d.get(c); if (w && !notBrand(w) && brandOk(w)) { const n = niceOf(w); m.set(n, (m.get(n) || 0) + 1); } }
      const best = [...m.entries()].sort((a, b) => b[1] - a[1] || (glob.get(b[0]) || 0) - (glob.get(a[0]) || 0))[0];
      return best ? best[0] : glob.size ? [...glob.entries()].sort((a, b) => b[1] - a[1])[0][0] : c;
    };
    const brands = []; const bIdx = new Map();
    const brandOf = g => {
      for (const it of g.members) for (const [re, lab] of BRAND_PHRASES) if (re.test(it.name)) return 'фраза:' + lab;
      const votes = new Map();
      for (const it of g.members) { const first = [...it.d.entries()].find(([c, w]) => !notBrand(w) && brandOk(w))?.[0]; if (first) votes.set(first, (votes.get(first) || 0) + (upperRatio(it.name) < 0.6 ? 2 : 1)); }
      const best = [...votes.entries()].sort((a, b) => b[1] - a[1])[0];
      return best ? best[0] : null;
    };
    const p = [];
    for (const g of groups) {
      const m = g.members.sort((a, b) => upperRatio(a.name) - upperRatio(b.name) || a.name.length - b.name.length);
      const rep = m[0];
      const b = brandOf(g);
      let bi = -1;
      if (b) { const lab = labelOf(g, b); if (!bIdx.has(lab)) { bIdx.set(lab, brands.length); brands.push(lab); } bi = bIdx.get(lab); }
      const types = [...new Set(g.members.flatMap(it => [...it.types]))].map(t => typeIdx[t]).sort((x, y) => x - y);
      const mem = g.members.map(it => [chainIdx[it.chain], it.code, +median(it.effs).toFixed(2), +median(it.prices).toFixed(2), it.stores.size, it.promos > it.effs.length / 2 ? 1 : 0, it.assumed ? 1 : 0, it.dn === rep.dn ? 0 : it.dn, ...(it.old ? [it.old] : [])]);   // [8] = дата на данните, ако веригата не е подала за деня
      mem.sort((x, y) => x[0] - y[0]);
      p.push([types, rep.dn.replace(/\s+/g, ' ').trim(), +rep.qty.toFixed(3), rep.perKg ? 1 : 0, bi, mem]);
    }
    out[city] = { b: brands, p };
  }
  return out;
}
