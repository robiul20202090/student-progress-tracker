<#
.SYNOPSIS
  Syncs the active SSD workspace (E:\code\student-progress-tracker) to the pendrive mirror
  (F:\app latest\anothr one\main-clone) while keeping the original pendrive snapshot (main) untouched.
.EXAMPLE
  powershell -ExecutionPolicy Bypass -File tools\sync-pendrive.ps1
  powershell -ExecutionPolicy Bypass -File tools\sync-pendrive.ps1 -DryRun
#>
param(
  [string]$PendriveRoot = 'F:\app latest\anothr one',
  [switch]$DryRun
)

$ErrorActionPreference = 'Stop'
$ssdRoot = (Resolve-Path (Join-Path $PSScriptRoot '..')).Path
$targetMain = Join-Path $PendriveRoot 'main'
$targetClone = Join-Path $PendriveRoot 'main-clone'

if (-not (Test-Path -LiteralPath $PendriveRoot)) {
  Write-Error "Pendrive path '$PendriveRoot' is not connected. Plug in F:\ drive and try again."
  exit 1
}
if (-not (Test-Path -LiteralPath $targetMain)) {
  Write-Error "Original baseline '$targetMain' not found on pendrive. Aborting to protect drive contents."
  exit 1
}
if (-not (Test-Path -LiteralPath $targetClone)) {
  New-Item -ItemType Directory -Path $targetClone -Force | Out-Null
}

$argsList = @($ssdRoot, $targetClone, '/MIR', '/XD', '.git', '/R:2', '/W:1', '/NFL', '/NDL')
if ($DryRun) {
  $argsList += '/L'
  Write-Host "[DRY-RUN] Previewing sync: $ssdRoot -> $targetClone" -ForegroundColor Yellow
} else {
  Write-Host "Syncing SSD workspace -> Pendrive mirror: $ssdRoot -> $targetClone" -ForegroundColor Cyan
  Write-Host "(Original frozen snapshot '$targetMain' stays untouched)" -ForegroundColor DarkGray
}

& robocopy @argsList
$code = $LASTEXITCODE
if ($code -ge 8) {
  Write-Error "Robocopy finished with error exit code $code"
  exit $code
}

Write-Host "Sync completed cleanly (robocopy exit code $code)." -ForegroundColor Green
exit 0
