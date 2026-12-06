#!/usr/bin/env bash
# Нощно обновяване в облака (GitHub Actions), работи и на Windows (Git Bash) за проба.
# 1) най-новият архив на КЗП -> discover.mjs + build.mjs (цени, магазини, продукти, история)
# 2) пропуснати дни от последните 90 без запис в историята -> history-day.mjs (най-много MAX_CATCHUP на пускане)
# 3) promos.mjs (цени с карта; при неуспех остават последните) и deals.mjs (проверка на промоциите)
# 4) чистене на записите, по-стари от 100 дни
# Изход: web/ е готов за публикуване. Код за грешка само ако няма нито един архив или build.mjs се провали.
set -uo pipefail
cd "$(dirname "$0")"
WORK="${WORK:-${RUNNER_TEMP:-/tmp}/kzp}"
MAX_CATCHUP="${MAX_CATCHUP:-12}"
mkdir -p "$WORK" history cache/pd
log() { echo "[$(date -u +%H:%M:%S)] $*"; }

# сваля и разархивира деня; отпечатва папката с CSV файловете
fetch() {
  local d=$1 z="$WORK/$1.zip" dir="$WORK/$1"
  if [ -d "$dir" ] && [ -n "$(ls -A "$dir" 2>/dev/null)" ]; then echo "$dir"; return 0; fi
  curl -fsSL --retry 3 --retry-delay 15 --max-time 600 -A "kalkulator-koshnica/1.0 (nightly price calculator)" \
       -o "$z" "https://kolkostruva.bg/opendata_files/$d.zip" 2>/dev/null || { rm -f "$z"; return 1; }
  if [ "$(head -c 2 "$z")" != "PK" ]; then rm -f "$z"; return 1; fi      # страница за грешка, не ZIP
  rm -rf "$dir"; mkdir -p "$dir"
  unzip -q -o "$z" -d "$dir" || { rm -rf "$dir" "$z"; return 1; }
  rm -f "$z"; echo "$dir"
}
day() { TZ=Europe/Sofia date -d "$1" +%F 2>/dev/null || date -u -d "$1" +%F; }

# 1) най-новият наличен ден (архивът излиза около 00:01 българско време за предишния ден)
found=""; csv=""
for back in 0 1 2 3 4; do
  d=$(day "-$back day")
  if csv=$(fetch "$d"); then found=$d; break; fi
done
if [ -z "$found" ]; then log "ГРЕШКА: няма архив на КЗП за последните 5 дни"; exit 1; fi
log "Архив на КЗП: $found"
node discover.mjs "$csv" > "$WORK/discover.log" 2>&1 || log "Регистърът на веригите не е обновен"
head -1 "$WORK/discover.log"
node build.mjs "$csv" "$found" > "$WORK/build.log" 2>&1 || { tail -20 "$WORK/build.log"; log "ГРЕШКА в build.mjs"; exit 1; }
tail -c 300 "$WORK/build.log" | tail -1 | cut -c1-200
rm -rf "$csv"

# 2) пропуснати дни (компютърът/облакът не е пускал, или КЗП е публикувала със закъснение)
caught=0
for back in $(seq 1 90); do
  [ "$caught" -ge "$MAX_CATCHUP" ] && break
  d=$(date -u -d "$found -$back day" +%F)
  [ -s "history/$d.json" ] && [ -s "cache/pd/$d.json.gz" ] && continue
  if dir=$(fetch "$d"); then
    if node history-day.mjs "$dir" "$d" > /dev/null 2>&1; then caught=$((caught + 1)); log "Допълнен ден $d"; fi
    rm -rf "$dir"
  fi
done
[ "$caught" -gt 0 ] && node history-day.mjs --compile

# 3) промоции: при неуспех (сайтът не отговаря) остават последните web/promos.js
cp -f ../web/promos.js "$WORK/promos.prev.js" 2>/dev/null || true
if node promos.mjs > "$WORK/promos.log" 2>&1; then tail -1 "$WORK/promos.log"
else log "Промоциите не са обновени, остават последните"; cp -f "$WORK/promos.prev.js" ../web/promos.js 2>/dev/null || true; fi
node deals.mjs | tail -1 || log "Проверката на промоциите не мина"
node product-history.mjs || log "Историята на продуктите не е обновена"
node geocode.mjs | tail -1 || log "Координатите на магазините не са обновени"   # „Най-близо до мен“: само новите магазини, най-много 150 на нощ
node seo.mjs || log "Страниците за търсачките не са обновени"

# 4) чистене: записи по-стари от 100 дни
limit=$(date -u -d "$found -100 day" +%F)
for f in history/*.json cache/pd/*.json.gz; do
  b=$(basename "$f"); b=${b%%.*}
  [[ "$b" < "$limit" ]] && rm -f "$f"
done
log "Готово: цени за $found, история $(ls history | wc -l) дни"
