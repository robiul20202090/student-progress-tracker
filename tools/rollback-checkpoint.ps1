<#
.SYNOPSIS
  Compatibility wrapper forwarding legacy checkpoint/rollback calls to tools\release-manager.ps1.
#>
param(
  [ValidateSet('list', 'checkpoint', 'rollback-file', 'rollback-all')]
  [string]$Action = 'list',
  [string]$Target = '',
  [string]$File = '',
  [string]$Message = 'manual-checkpoint'
)

$rm = Join-Path $PSScriptRoot 'release-manager.ps1'
switch ($Action) {
  'list' { & powershell -NoProfile -ExecutionPolicy Bypass -File $rm -Action list; break }
  'checkpoint' { & powershell -NoProfile -ExecutionPolicy Bypass -File $rm -Action checkpoint -Message $Message; break }
  'rollback-file' { & powershell -NoProfile -ExecutionPolicy Bypass -File $rm -Action recall-file -File $File -Target $(if ($Target) { $Target } else { 'stable' }); break }
  'rollback-all' {
    $mapped = if ($Target -eq 'v1-baseline') { 'recall-v1' } else { 'recall-stable' }
    & powershell -NoProfile -ExecutionPolicy Bypass -File $rm -Action $mapped
    break
  }
}
exit $LASTEXITCODE
