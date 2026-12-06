// Каталог на видовете продукти за калкулатора.
// cats      – категории на КЗП (1–85), в които се търси
// inc / exc – регулярни изрази върху името (малки букви); req – допълнително задължително условие (напр. масленост)
// unit      – kg | l | pc (брой яйца) | roll (ролка) | br (брой: четки, кърпи)
// perKg     – стоката се продава и на кг (насипна, месо, плодове, деликатеси); имена без грамаж = цена за кг
// packCats  – категории, в които същият вид е пакетиран (там не важи правилото „на кг“)
// defQty    – грамаж по подразбиране, ако името няма грамаж (маркира се като „предположение“)
// maxQty    – по-големи опаковки се смятат за едро/заведения и не се броят
// basket    – количество по подразбиране в кошницата (в мерната единица)
// Един артикул може да влезе в няколко вида (напр. „прясно мляко“ и „прясно мляко 3%“).

import { loadChains, loadCities } from './registry.mjs';
// веригите и градовете идват от chains.json и cities.json (поддържат се от discover.mjs)
export const CHAINS = loadChains();
export const CITIES = (() => { const l = loadCities(); return l.length ? l.filter(c => c.stores !== 0).map(({ code, name, label, mun, obl, stores }) => ({ code, name, label: label || name, ...(mun ? { mun, obl } : {}), stores })) : [
  { code: '68134', name: 'София' }, { code: '56784', name: 'Пловдив' }, { code: '10135', name: 'Варна' },
  { code: '07079', name: 'Бургас' }, { code: '68850', name: 'Стара Загора' }, { code: '63427', name: 'Русе' }]; })();

const MILK_EXC = /козе|овче|биволско|шоколад|какао|кафе|ориз|овес|соев|бадем|кокос|детско|адаптир|без лактоза|безлактозно/;
const KISELO_EXC = /козе|овче|биволско|плодов|гръцки|цедено|протеин|напитка|айрян|без лактоза/;
const SIRENE_EXC = /овче|козе|биволско|смес|прясно|меко|маринов|крема|извара|рикота|моцарела|топено|пушено|с билки|чедър|ементал|гауда|фета/;

// детски и бебешки стоки (името на артикула): отиват в „Бебе и деца“, а не при тези за възрастни
const KIDS = /детск|деца|бебе|бебешк|baby|kids|(?<![a-z])kid(?![a-z])|junior|джуниър|бочко|bochko|babylove|бейбилав|pampers|памперс|bebo(?![a-z])|бебо(?![а-я])|johnson'?s baby|chicco|чико|paw patrol|пес патрул|frozen|замръзнал|disney|дисни|spider|спайдър|minions|миньон|peppa|пепа|barbie|барби|mickey|мики маус|cars(?![a-z])/;
export const TYPES = [
  // ---------- Хляб и тестени
  { id: 'hlqb-bql', name: 'Бял хляб', group: 'Хляб и тестени', cats: [1, 2], inc: /хляб/, exc: /пълнозърн|ръжен|типов|франзел|питка|багет/, unit: 'kg', defQty: 0.5, maxQty: 1.5, basket: 0.65 },
  { id: 'hlqb-dobrudzha', name: 'Хляб „Добруджа“', group: 'Хляб и тестени', cats: [1, 2], inc: /добруджа/, exc: /пълнозърн|ръжен|типов/, unit: 'kg', defQty: 0.5, maxQty: 1.5, basket: 0.5 },
  { id: 'hlqb-tipov', name: 'Типов хляб', group: 'Хляб и тестени', cats: [4], inc: /хляб/, unit: 'kg', defQty: 0.5, maxQty: 1.5, basket: 0.5 },
  { id: 'hlqb-razhen', name: 'Ръжен / пълнозърнест хляб', group: 'Хляб и тестени', cats: [3], inc: /хляб|ръж|пълнозър|многозър/, exc: /тост|сухар|питк/, unit: 'kg', defQty: 0.5, maxQty: 1.2, basket: 0.5 },
  { id: 'kori', name: 'Точени кори за баница', group: 'Хляб и тестени', cats: [5], inc: /кори/, exc: /лазаня|пълнозър/, unit: 'kg', defQty: 0.4, maxQty: 1, basket: 0.4 },
  { id: 'kroasan', name: 'Кроасан', group: 'Хляб и тестени', cats: [67], inc: /кроасан|croissant/, exc: /замраз|мини/, unit: 'kg', defQty: 0.08, maxQty: 0.6, basket: 0.2 },
  { id: 'banichka', name: 'Баничка', group: 'Хляб и тестени', cats: [68], inc: /баничк|баница/, exc: /замраз/, unit: 'kg', defQty: 0.15, maxQty: 0.6, basket: 0.3 },
  // ---------- Млечни и яйца
  { id: 'mlqko', name: 'Прясно краве мляко (всяко)', group: 'Млечни и яйца', cats: [6], inc: /мляко|mlqko|milk/, exc: MILK_EXC, unit: 'l', defQty: 1, maxQty: 2, basket: 1 },
  { id: 'mlqko-3', name: 'Прясно мляко 3–3,7%', group: 'Млечни и яйца', cats: [6], inc: /мляко|milk/, req: /(^|[^\d.,])3([.,]\d{1,2})?\s*%/, exc: MILK_EXC, unit: 'l', defQty: 1, maxQty: 2, basket: 1 },
  { id: 'mlqko-15', name: 'Прясно мляко 1,5–2%', group: 'Млечни и яйца', cats: [6], inc: /мляко|milk/, req: /(^|[^\d.,])(1[.,][5-9]|2([.,]0)?)\s*%/, exc: MILK_EXC, unit: 'l', defQty: 1, maxQty: 2, basket: 1 },
  { id: 'kiselo', name: 'Кисело краве мляко (всяко)', group: 'Млечни и яйца', cats: [7], inc: /кисело|йогурт|ацидофилно/, exc: KISELO_EXC, unit: 'kg', defQty: 0.4, maxQty: 1, basket: 0.4 },
  { id: 'kiselo-2', name: 'Кисело мляко 2–2,5%', group: 'Млечни и яйца', cats: [7], inc: /кисело|йогурт/, req: /(^|[^\d.,])2([.,][0-5])?\s*%/, exc: KISELO_EXC, unit: 'kg', defQty: 0.4, maxQty: 1, basket: 0.4 },
  { id: 'kiselo-36', name: 'Кисело мляко 3,5–4,5%', group: 'Млечни и яйца', cats: [7], inc: /кисело|йогурт/, req: /(^|[^\d.,])(3[.,][5-9]|4([.,][0-5])?)\s*%/, exc: KISELO_EXC, unit: 'kg', defQty: 0.4, maxQty: 1, basket: 0.4 },
  { id: 'sirene', name: 'Бяло саламурено сирене (краве)', group: 'Млечни и яйца', cats: [8, 9], packCats: [9], inc: /сирене/, exc: SIRENE_EXC, unit: 'kg', perKg: true, defQty: 0.4, maxQty: 1.5, basket: 0.5 },
  { id: 'sirene-nasipno', name: 'Бяло сирене насипно (от витрина)', group: 'Млечни и яйца', cats: [8], inc: /сирене/, exc: SIRENE_EXC, unit: 'kg', perKg: true, defQty: 1, basket: 0.5 },
  { id: 'kashkaval', name: 'Кашкавал от краве мляко', group: 'Млечни и яйца', cats: [10, 11], inc: /кашкавал|к-л/, exc: /овче|козе|биволско|топен|пушен|протеин|масло|трюфел|чили|с билки|с подправки/, unit: 'kg', defQty: 0.4, maxQty: 1.2, basket: 0.4 },
  { id: 'maslo', name: 'Краве масло', group: 'Млечни и яйца', cats: [12], inc: /масло/, exc: /растително|маргарин|микс|за мазане|сол/, unit: 'kg', defQty: 0.25, maxQty: 1, basket: 0.25 },
  { id: 'izvara', name: 'Извара', group: 'Млечни и яйца', cats: [13, 14], packCats: [14], inc: /извара|кварк/, exc: /десерт|плод|с билки|крем|ванил/, unit: 'kg', perKg: true, defQty: 0.4, maxQty: 1, basket: 0.4 },
  { id: 'qica-m', name: 'Яйца размер M', group: 'Млечни и яйца', cats: [31], inc: /яйц|eggs?/, exc: /пъдпъдъч|био/, unit: 'pc', defQty: 10, maxQty: 30, basket: 10 },
  { id: 'qica-l', name: 'Яйца размер L', group: 'Млечни и яйца', cats: [32], inc: /яйц|eggs?/, exc: /пъдпъдъч|био/, unit: 'pc', defQty: 10, maxQty: 30, basket: 10 },
  // ---------- Месо и риба
  { id: 'pile', name: 'Пиле цяло (охладено)', group: 'Месо и риба', cats: [15], inc: /пиле/, exc: /грил|печено|замраз/, unit: 'kg', perKg: true, defQty: 1, basket: 1.5 },
  { id: 'file', name: 'Пилешко филе', group: 'Месо и риба', cats: [16], inc: /филе/, exc: /замраз|пушено|панирано/, unit: 'kg', perKg: true, defQty: 1, basket: 0.5 },
  { id: 'butche', name: 'Пилешко бутче', group: 'Месо и риба', cats: [17], inc: /бут/, exc: /замраз/, unit: 'kg', perKg: true, defQty: 1, basket: 1 },
  { id: 'pleshka', name: 'Свинска плешка без кост', group: 'Месо и риба', cats: [18], inc: /плешка/, unit: 'kg', perKg: true, defQty: 1, basket: 1 },
  { id: 'svinski-but', name: 'Свински бут без кост', group: 'Месо и риба', cats: [19], inc: /бут/, exc: /замраз|пушен/, unit: 'kg', perKg: true, defQty: 1, basket: 1 },
  { id: 'svinsko-file', name: 'Свинско филе / шол', group: 'Месо и риба', cats: [20], inc: /филе|шол|бонфиле/, exc: /замраз|пушен/, unit: 'kg', perKg: true, defQty: 1, basket: 0.5 },
  { id: 'svinski-vrat', name: 'Свински врат', group: 'Месо и риба', cats: [21], inc: /врат/, exc: /маринов|пушен|замраз/, unit: 'kg', perKg: true, defQty: 1, basket: 1 },
  { id: 'meso-gotvene', name: 'Свинско месо за готвене', group: 'Месо и риба', cats: [22], inc: /свин|св\.|хапки/, exc: /телешк|замраз/, unit: 'kg', perKg: true, defQty: 1, basket: 1 },
  { id: 'teleshki-shol', name: 'Телешки шол', group: 'Месо и риба', cats: [23], inc: /шол/, exc: /замраз/, unit: 'kg', perKg: true, defQty: 1, basket: 0.5 },
  { id: 'teleshko', name: 'Телешко месо за готвене', group: 'Месо и риба', cats: [24], inc: /телешк|говежд|ангъс/, exc: /замр|обрезк/, unit: 'kg', perKg: true, defQty: 1, basket: 0.5 },
  { id: 'kayma', name: 'Кайма', group: 'Месо и риба', cats: [25], inc: /кайма|kайма/, unit: 'kg', perKg: true, defQty: 1, basket: 0.5 },
  { id: 'skumriya', name: 'Скумрия', group: 'Месо и риба', cats: [29, 30], inc: /скумри/, exc: /пушен|консерв|в доматен|в олио/, unit: 'kg', perKg: true, defQty: 1, basket: 1 },
  { id: 'pastarva', name: 'Пъстърва', group: 'Месо и риба', cats: [29, 30], inc: /пъстърв/, exc: /пушен|сьомгова/, unit: 'kg', perKg: true, defQty: 1, basket: 0.5 },
  { id: 'syomga', name: 'Сьомга (филе)', group: 'Месо и риба', cats: [29, 30], inc: /сьомг/, exc: /пушен|пъстърв/, unit: 'kg', perKg: true, defQty: 1, basket: 0.3 },
  // ---------- Колбаси
  { id: 'krenvirshi', deli: true, name: 'Кренвирши', group: 'Колбаси', cats: [26, 27], inc: /кренвирш/, unit: 'kg', perKg: true, defQty: 0.4, maxQty: 1.5, basket: 0.5 },
  { id: 'shunka', deli: true, name: 'Шунка', group: 'Колбаси', cats: [27, 28], inc: /шунка/, exc: /пилешк|пуешк|роле|с кашкавал/, unit: 'kg', perKg: true, defQty: 0.2, maxQty: 1.5, basket: 0.2 },
  { id: 'lukanka', deli: true, name: 'Луканка', group: 'Колбаси', cats: [27, 28], inc: /луканк/, exc: /наденица|салам|колбас|пастет/, unit: 'kg', perKg: true, defQty: 0.25, maxQty: 1.5, basket: 0.25 },
  { id: 'salam', deli: true, name: 'Салам (Бургас, шпек и др.)', group: 'Колбаси', cats: [28], inc: /салам|шпек/, exc: /луканк|пилешк|пуешк/, unit: 'kg', perKg: true, defQty: 0.25, maxQty: 1.5, basket: 0.3 },
  // ---------- Основни храни
  { id: 'bob', name: 'Боб зрял', group: 'Основни храни', cats: [33], inc: /боб|фасул/, exc: /консерв|варен/, unit: 'kg', defQty: 1, maxQty: 2, basket: 1 },
  { id: 'leshta', name: 'Леща', group: 'Основни храни', cats: [34], inc: /леща/, unit: 'kg', defQty: 1, maxQty: 2, basket: 1 },
  { id: 'oriz', name: 'Ориз бял', group: 'Основни храни', cats: [35], inc: /ориз/, exc: /кафяв|див|басмати|жасмин|киноа|boil|пакетчета|за суши|арборио/, unit: 'kg', defQty: 1, maxQty: 5, basket: 1 },
  { id: 'makaroni', name: 'Макарони', group: 'Основни храни', cats: [36], inc: /макарон|паста|пене|фусили|рогче|спирали|лазаня|юфка/, exc: /пълнозър|без глутен|оризов/, unit: 'kg', defQty: 0.5, maxQty: 1, basket: 0.5 },
  { id: 'spageti', name: 'Спагети', group: 'Основни храни', cats: [37], inc: /спагет/, exc: /пълнозър|без глутен/, unit: 'kg', defQty: 0.5, maxQty: 1, basket: 0.5 },
  { id: 'zahar', name: 'Захар бяла', group: 'Основни храни', cats: [38], inc: /захар/, exc: /кафява|пудра|ванил|тръстикова|кубч/, unit: 'kg', defQty: 1, maxQty: 5, basket: 1 },
  { id: 'sol', name: 'Готварска сол', group: 'Основни храни', cats: [39], inc: /сол/, exc: /хималайск|розова|едра|с билки|трюфел/, unit: 'kg', defQty: 1, maxQty: 3, basket: 1 },
  { id: 'brashno', name: 'Брашно тип 500', group: 'Основни храни', cats: [40], inc: /брашно/, exc: /пълнозърн|царевич|оризов|без глутен|ръжено|лимец/, unit: 'kg', defQty: 1, maxQty: 5, basket: 1 },
  { id: 'brashno-ekstra', name: 'Брашно „Екстра“', group: 'Основни храни', cats: [41], inc: /брашно/, exc: /пълнозърн|царевич|оризов|без глутен|ръжено|лимец/, unit: 'kg', defQty: 1, maxQty: 5, basket: 1 },
  { id: 'olio', name: 'Слънчогледово олио', group: 'Основни храни', cats: [42], inc: /олио|слънчоглед|масло/, exc: /маслинов|рапич|царевич|високо олеиново|шарлан|ленено|кокос/, unit: 'l', defQty: 1, maxQty: 5, basket: 1 },
  { id: 'zehtin', name: 'Зехтин (маслиново масло)', group: 'Основни храни', cats: [43], inc: /маслин|зехтин|olive/, exc: /кюспе|помас|pomace/, unit: 'l', defQty: 1, maxQty: 5, basket: 0.5 },
  { id: 'ocet-vinen', name: 'Винен оцет', group: 'Основни храни', cats: [44], inc: /оцет/, exc: /балсам|ябълк/, unit: 'l', defQty: 0.7, maxQty: 2, basket: 0.7 },
  { id: 'ocet-qbalkov', name: 'Ябълков оцет', group: 'Основни храни', cats: [45], inc: /оцет/, exc: /балсам/, unit: 'l', defQty: 0.7, maxQty: 2, basket: 0.7 },
  { id: 'kafe', name: 'Кафе мляно', group: 'Основни храни', cats: [70], inc: /кафе|coffee|caffe/, exc: /капсул|дози|разтворим|зърна|3в1|3 в 1/, unit: 'kg', defQty: 0.25, maxQty: 1, basket: 0.25 },
  { id: 'kafe-zarna', name: 'Кафе на зърна', group: 'Основни храни', cats: [71], inc: /кафе|coffee|caffe|зърн|espresso|еспресо/, exc: /капсул|мляно|дози/, unit: 'kg', defQty: 1, maxQty: 2, basket: 1 },
  { id: 'chai', name: 'Чай (в пакетчета)', group: 'Основни храни', cats: [72], inc: /чай|tea/, exc: /студен|ice/, unit: 'kg', defQty: 0.03, maxQty: 0.5, basket: 0.04 },
  { id: 'biskviti', name: 'Бисквити', group: 'Основни храни', cats: [66], inc: /бисквит|biscuit|cookie/, unit: 'kg', defQty: 0.2, maxQty: 1, basket: 0.2 },
  { id: 'shokolad', name: 'Шоколад', group: 'Основни храни', cats: [69], inc: /шоколад|chocolate/, exc: /бонбон|десерт|напитка|крем|вафл|бисквит/, unit: 'kg', defQty: 0.1, maxQty: 0.5, basket: 0.1 },
  // ---------- Консерви
  { id: 'bob-konserva', name: 'Боб варен (консерва/буркан)', group: 'Консерви', cats: [46], inc: /боб|фасул/, exc: /печен|зелен/, unit: 'kg', defQty: 0.4, maxQty: 1, basket: 0.4 },
  { id: 'grah', name: 'Грах (консерва/буркан)', group: 'Консерви', cats: [47], inc: /грах/, exc: /нахут|моркови/, unit: 'kg', defQty: 0.4, maxQty: 1, basket: 0.4 },
  { id: 'domati-konserva', name: 'Домати консерва / пасата', group: 'Консерви', cats: [48], inc: /домат|пасат|passata|пюре/, exc: /сос|кетчуп|сушен/, unit: 'kg', defQty: 0.4, maxQty: 1.2, basket: 0.4 },
  { id: 'lyutenitsa', name: 'Лютеница', group: 'Консерви', cats: [49], inc: /лютениц/, unit: 'kg', defQty: 0.5, maxQty: 1, basket: 0.5 },
  { id: 'maslini', deli: true, name: 'Маслини', group: 'Консерви', cats: [62], inc: /маслин/, exc: /паста|пастет|масло/, unit: 'kg', perKg: true, defQty: 0.3, maxQty: 1.5, basket: 0.3 },
  // ---------- Плодове и зеленчуци
  { id: 'domati', name: 'Домати', group: 'Плодове и зеленчуци', cats: [54], inc: /домат/, exc: /чери|сушен|консерв/, unit: 'kg', perKg: true, defQty: 1, basket: 1 },
  { id: 'krastavici', name: 'Краставици', group: 'Плодове и зеленчуци', cats: [58], inc: /краставиц/, exc: /корнишон|кисел|туршия/, unit: 'kg', perKg: true, defQty: 1, basket: 1 },
  { id: 'kartofi', name: 'Картофи', group: 'Плодове и зеленчуци', cats: [61], inc: /картоф/, exc: /сладки|бейби|пържени/, unit: 'kg', perKg: true, defQty: 1, basket: 2 },
  { id: 'luk', name: 'Кромид лук', group: 'Плодове и зеленчуци', cats: [55], inc: /лук/, exc: /пресен|зелен|праз|червен/, unit: 'kg', perKg: true, defQty: 1, basket: 1 },
  { id: 'morkovi', name: 'Моркови', group: 'Плодове и зеленчуци', cats: [56], inc: /морков/, exc: /био|бейби/, unit: 'kg', perKg: true, defQty: 1, basket: 1 },
  { id: 'zele', name: 'Зеле', group: 'Плодове и зеленчуци', cats: [57], inc: /зеле/, exc: /червено|кисело|салата/, unit: 'kg', perKg: true, defQty: 1, basket: 1 },
  { id: 'chesan', name: 'Чесън', group: 'Плодове и зеленчуци', cats: [59], inc: /чесън/, exc: /био|пресен/, unit: 'kg', perKg: true, defQty: 1, basket: 0.2 },
  { id: 'gabi', name: 'Гъби печурки', group: 'Плодове и зеленчуци', cats: [60], inc: /печурк|гъби/, exc: /консерв|маринов|замраз/, unit: 'kg', perKg: true, defQty: 1, basket: 0.5 },
  { id: 'banani', name: 'Банани', group: 'Плодове и зеленчуци', cats: [52], inc: /банан/, exc: /био|бейби|мини/, unit: 'kg', perKg: true, defQty: 1, basket: 1 },
  { id: 'qbalki', name: 'Ябълки', group: 'Плодове и зеленчуци', cats: [53], inc: /ябълк/, exc: /био|сушени/, unit: 'kg', perKg: true, defQty: 1, basket: 1 },
  { id: 'portokali', name: 'Портокали', group: 'Плодове и зеленчуци', cats: [51], inc: /портокал/, exc: /био|сок от/, unit: 'kg', perKg: true, defQty: 1, basket: 1 },
  { id: 'limoni', name: 'Лимони', group: 'Плодове и зеленчуци', cats: [50], inc: /лимон/, exc: /био|сок/, unit: 'kg', perKg: true, defQty: 1, basket: 0.5 },
  // ---------- Напитки
  { id: 'voda', name: 'Минерална вода', group: 'Напитки', cats: [73], inc: /вода/, exc: /газиран|ароматизир|с вкус/, unit: 'l', defQty: 1.5, maxQty: 12, basket: 6 },
  { id: 'bira', name: 'Бира', group: 'Напитки', cats: [74], inc: /./, exc: /безалкохол|0[.,]0\s*%|радлер|alcohol free|без алкохол/, unit: 'l', defQty: 0.5, maxQty: 12, basket: 3 },
  { id: 'vino-byalo', name: 'Бяло вино', group: 'Напитки', cats: [75], inc: /./, exc: /пенлив|газира|безалкох|шампан/, unit: 'l', defQty: 0.75, maxQty: 3, basket: 0.75 },
  { id: 'vino-cherveno', name: 'Червено вино', group: 'Напитки', cats: [76], inc: /./, exc: /пенлив|газира|безалкох/, unit: 'l', defQty: 0.75, maxQty: 3, basket: 0.75 },
  { id: 'rakiya', name: 'Ракия', group: 'Напитки', cats: [77], inc: /./, exc: /подарък|кутия с чаши/, unit: 'l', defQty: 0.7, maxQty: 3, basket: 0.7 },
  // ---------- Бебешки храни
  { id: 'bebe-kasha', name: 'Бебешка каша', group: 'Бебешки храни', cats: [63], inc: /./, unit: 'kg', defQty: 0.2, maxQty: 1, basket: 0.2 },
  { id: 'bebe-pyure', name: 'Бебешко пюре (бурканче)', group: 'Бебешки храни', cats: [64], inc: /./, unit: 'kg', defQty: 0.19, maxQty: 1, basket: 0.19 },
  { id: 'bebe-mlqko', name: 'Адаптирано мляко', group: 'Бебешки храни', cats: [65], inc: /./, exc: /каша|пюре|бисквит|кашичка/, unit: 'kg', defQty: 0.8, maxQty: 1.2, basket: 0.8 },
  // ---------- Дрогерия и дом (детските стоки са отделно – в „Бебе и деца“)
  { id: 'toaletna', name: 'Тоалетна хартия', group: 'Дом и почистване', cats: [85], inc: /тоал|хартия/, unit: 'roll', defQty: 8, maxQty: 32, basket: 8 },
  { id: 'preparat', name: 'Препарат за съдове', group: 'Дом и почистване', cats: [79], inc: /препарат|съдове|fairy|medix/, exc: /таблетки|капсули|машин/, unit: 'l', defQty: 0.45, maxQty: 1.5, basket: 0.5 },
  { id: 'pasta-zabi', name: 'Паста за зъби', group: 'Грижа за зъбите', cats: [81], inc: /паста|зъб|colgate|sensodyne|aquafresh|blend|elmex|parodontax/, exc: new RegExp('четка|' + KIDS.source), unit: 'l', defQty: 0.075, maxQty: 0.3, basket: 0.075 },
  { id: 'chetka', name: 'Четка за зъби', group: 'Грижа за зъбите', cats: [80], inc: /четк/, exc: new RegExp('електр|глава|накрайни|' + KIDS.source), unit: 'br', defQty: 1, maxQty: 6, basket: 1 },
  { id: 'shampoan', name: 'Шампоан', group: 'Коса и тяло', cats: [82], inc: /шампоан|shampoo/, exc: new RegExp('сух|за кучета|за котки|' + KIDS.source), unit: 'l', defQty: 0.4, maxQty: 1, basket: 0.4 },
  { id: 'sapun', name: 'Сапун (твърд)', group: 'Коса и тяло', cats: [83], inc: /сапун|soap/, exc: /течен|liquid|(?<![а-яa-z])(?:мл|ml)(?![а-яa-z])|пълнител/, unit: 'kg', defQty: 0.1, maxQty: 1, basket: 0.1 },
  { id: 'sapun-techen', name: 'Течен сапун', group: 'Коса и тяло', cats: [83], inc: /сапун|soap/, req: /течен|liquid|(?<![а-яa-z])(?:мл|ml)(?![а-яa-z])|пълнител/, unit: 'l', defQty: 0.5, maxQty: 1.5, basket: 0.5 },
  { id: 'mokri-karpi', name: 'Мокри кърпи', group: 'Дом и почистване', cats: [84], inc: /кърп|wipes/, exc: KIDS, unit: 'br', defQty: 60, maxQty: 600, basket: 60 },
  // ---------- Бебе и деца: нови видове – винаги в края на списъка (номерът на вида участва в линковете)
  { id: 'mokri-bebe', name: 'Бебешки мокри кърпи', group: 'Бебешка и детска козметика', cats: [84], inc: /кърп|wipes/, req: KIDS, unit: 'br', defQty: 60, maxQty: 600, basket: 60 },
  { id: 'pasta-detska', name: 'Детска паста за зъби', group: 'Бебешка и детска козметика', cats: [81], inc: /паста|зъб|colgate|sensodyne|aquafresh|blend|elmex|parodontax/, req: KIDS, exc: /четка/, unit: 'l', defQty: 0.05, maxQty: 0.2, basket: 0.05 },
  { id: 'chetka-detska', name: 'Детска четка за зъби', group: 'Бебешка и детска козметика', cats: [80], inc: /четк/, req: KIDS, exc: /електр|глава|накрайни/, unit: 'br', defQty: 1, maxQty: 6, basket: 1 },
  { id: 'shampoan-detski', name: 'Детски шампоан', group: 'Бебешка и детска козметика', cats: [82], inc: /шампоан|shampoo/, req: KIDS, exc: /сух|за кучета|за котки/, unit: 'l', defQty: 0.3, maxQty: 1, basket: 0.3 },
];

// раздели на сайта: всеки със своя избор, кошница и класиране
export const SECTIONS = [
  { id: 'food', name: 'Храни и напитки' },
  { id: 'home', name: 'Дрогерия и дом' },
  { id: 'baby', name: 'Бебе и деца' },
];
const SECTION_OF_GROUP = { 'Дом и почистване': 'home', 'Грижа за зъбите': 'home', 'Коса и тяло': 'home', 'Бебешки храни': 'baby', 'Бебешка и детска козметика': 'baby' };
for (const t of TYPES) t.sec = SECTION_OF_GROUP[t.group] || 'food';

export const UNIT_LABEL = { kg: 'кг', l: 'л', pc: 'бр.', roll: 'рол.', br: 'бр.' };
