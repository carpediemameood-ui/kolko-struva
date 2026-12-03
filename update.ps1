# Обновява цените в калкулатора с последните отворени данни на КЗП (kolkostruva.bg).
# Употреба:  powershell -ExecutionPolicy Bypass -File update.ps1             (най-новият наличен ден)
#            powershell -ExecutionPolicy Bypass -File update.ps1 2026-12-02  (конкретен ден)
#            powershell -ExecutionPolicy Bypass -File update.ps1 -Force      (обработва отново, дори да е актуално)
# Ходът на всяко пускане се записва в update.log до този файл.
# Стъпки: сваляне на архива -> discover.mjs (нови вериги и градове) -> build.mjs (цени, магазини, продукти, история)
#         -> promos.mjs (цени с карта) -> deals.mjs (истински и фалшиви промоции).
param([string]$Date, [switch]$Force)

$ErrorActionPreference = 'Stop'
$ProgressPreference = 'SilentlyContinue'
[Net.ServicePointManager]::SecurityProtocol = [Net.SecurityProtocolType]::Tls12

$root = Split-Path -Parent $MyInvocation.MyCommand.Path
$logFile = Join-Path $root 'update.log'
function Write-Log([string]$msg) {
  $line = (Get-Date -Format 'yyyy-MM-dd HH:mm:ss') + '  ' + $msg
  Write-Host $line
  Add-Content -Path $logFile -Value $line -Encoding UTF8
}

# Промоции и цени с клиентска карта от сайтовете на веригите (Кауфланд онлайн, Лидл от последната снимка)
function Update-Promos([string]$nodeExe) {
  $out = & $nodeExe (Join-Path $root 'pipeline\promos.mjs') 2>&1
  if ($LASTEXITCODE -eq 0) { Write-Log ("Промоции: " + (($out | Select-Object -Last 1) -replace '^Промоции:\s*', '')) }
  else { Write-Log "Промоциите не са обновени (калкулаторът работи и без тях)." }
}
function Get-Node {
  $n = (Get-Command node -ErrorAction SilentlyContinue).Source
  if (-not $n) { $n = Join-Path $env:ProgramFiles 'nodejs\node.exe' }
  if (-not (Test-Path $n)) { throw 'Не е намерен Node.js.' }
  return $n
}

try {
  $work = Join-Path $env:TEMP 'kzp-kalkulator'
  New-Item -ItemType Directory -Force $work | Out-Null

  # за кой ден са данните в момента
  $dataJs = Join-Path $root 'web\data.js'
  $current = $null
  if (Test-Path $dataJs) {
    $headText = (Get-Content $dataJs -TotalCount 1 -Encoding UTF8)
    if ($headText -match '"date":"(\d{4}-\d{2}-\d{2})"') { $current = $Matches[1] }
  }

  if ($Date) { $dates = @($Date) } else { $dates = 0..4 | ForEach-Object { (Get-Date).AddDays(-$_).ToString('yyyy-MM-dd') } }

  $found = $null
  foreach ($d in $dates) {
    if (-not $Force -and -not $Date -and $d -eq $current) {
      Write-Log "Няма нов архив: цените вече са за $current."
      Update-Promos (Get-Node)
      exit 0
    }
    $zip = Join-Path $work "$d.zip"
    if (-not (Test-Path $zip)) {
      try {
        Invoke-WebRequest -Uri "https://kolkostruva.bg/opendata_files/$d.zip" -OutFile $zip -UseBasicParsing
      } catch {
        if (Test-Path $zip) { Remove-Item $zip -Force }
        continue
      }
    }
    # проверка, че е истински ZIP (започва с „PK“), а не страница за грешка
    $bytes = [IO.File]::ReadAllBytes($zip)
    if ($bytes.Length -lt 4 -or $bytes[0] -ne 0x50 -or $bytes[1] -ne 0x4B) { Remove-Item $zip -Force; continue }
    $found = $d
    break
  }
  if (-not $found) { throw 'Не е намерен архив на КЗП за последните дни.' }

  $csv = Join-Path $work $found
  if (Test-Path $csv) { Remove-Item -Recurse -Force $csv }
  Expand-Archive -Path (Join-Path $work "$found.zip") -DestinationPath $csv

  $node = Get-Node

  # нови вериги и градове (добавят се в pipeline\chains.json и cities.json)
  $disc = & $node (Join-Path $root 'pipeline\discover.mjs') $csv 2>&1
  if ($LASTEXITCODE -eq 0) { Write-Log ("Регистър: " + ($disc | Select-Object -First 1)) }
  & $node (Join-Path $root 'pipeline\build.mjs') $csv $found | Out-Null
  if ($LASTEXITCODE -ne 0) { throw 'Грешка при обработката на данните (build.mjs).' }

  # пропуснати нощи (компютърът е бил изключен): дните до 7 назад без запис в историята се допълват,
  # за да няма дупки в графиките и в проверката на промоциите
  $histDir = Join-Path $root 'pipeline\history'
  $caught = @()
  foreach ($i in 1..7) {
    $d = ([datetime]::ParseExact($found, 'yyyy-MM-dd', $null)).AddDays(-$i).ToString('yyyy-MM-dd')
    if (Test-Path (Join-Path $histDir "$d.json")) { continue }
    try {
      $z = Join-Path $work "$d.zip"
      if (-not (Test-Path $z)) { Invoke-WebRequest -Uri "https://kolkostruva.bg/opendata_files/$d.zip" -OutFile $z -UseBasicParsing }
      $b = [IO.File]::ReadAllBytes($z)
      if ($b.Length -lt 4 -or $b[0] -ne 0x50 -or $b[1] -ne 0x4B) { Remove-Item $z -Force; continue }
      $dir = Join-Path $work $d
      if (Test-Path $dir) { Remove-Item -Recurse -Force $dir }
      Expand-Archive -Path $z -DestinationPath $dir
      & $node (Join-Path $root 'pipeline\history-day.mjs') $dir $d | Out-Null
      if ($LASTEXITCODE -eq 0) { $caught += $d }
    } catch { Write-Log "Пропуснатият ден $d не е допълнен: $($_.Exception.Message)" }
  }
  if ($caught.Count -gt 0) {
    & $node (Join-Path $root 'pipeline\history-day.mjs') --compile | Out-Null
    Write-Log ('Допълнени пропуснати дни: ' + ($caught -join ', '))
  }

  Update-Promos $node
  # проверка на промоциите: истински, раздути, фалшиви
  $dl = & $node (Join-Path $root 'pipeline\deals.mjs') 2>&1
  if ($LASTEXITCODE -eq 0) { Write-Log ($dl | Select-Object -Last 1) } else { Write-Log "Проверката на промоциите не мина." }

  # чистене на архиви по-стари от 7 дни
  Get-ChildItem $work | Where-Object { $_.LastWriteTime -lt (Get-Date).AddDays(-7) } | Remove-Item -Recurse -Force

  Write-Log "Готово: цените са обновени за $found (преди: $current)."
  exit 0
} catch {
  Write-Log ("ГРЕШКА: " + $_.Exception.Message)
  exit 1
}
