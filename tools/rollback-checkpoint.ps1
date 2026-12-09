<#
.SYNOPSIS
  Local offline Git checkpoint & rollback manager for E:\code\student-progress-tracker.
  Creates reversible recovery points before rolling back either a single broken file or the whole workspace.
.EXAMPLE
  powershell -ExecutionPolicy Bypass -File tools\rollback-checkpoint.ps1 -Action list
  powershell -ExecutionPolicy Bypass -File tools\rollback-checkpoint.ps1 -Action checkpoint -Message "before-exam-tweak"
  powershell -ExecutionPolicy Bypass -File tools\rollback-checkpoint.ps1 -Action rollback-file -File student-workspace-next/js/checklist-panel.js -Target v2-full-workspace
  powershell -ExecutionPolicy Bypass -File tools\rollback-checkpoint.ps1 -Action rollback-all -Target v1-baseline
#>
param(
  [ValidateSet('list', 'checkpoint', 'rollback-file', 'rollback-all')]
  [string]$Action = 'list',
  [string]$Target = '',
  [string]$File = '',
  [string]$Message = 'manual-checkpoint'
)

$ErrorActionPreference = 'Stop'
$repo = (Resolve-Path (Join-Path $PSScriptRoot '..')).Path

if (-not (Test-Path -LiteralPath (Join-Path $repo '.git'))) {
  Write-Error "Git repository not found at $repo."
  exit 1
}

function New-SafetySnapshot([string]$prefix, [string]$note) {
  $stamp = Get-Date -Format 'yyyyMMdd-HHmmss'
  $slug = ($note -replace '[^a-zA-Z0-9_-]+', '-').Trim('-').ToLower()
  if (-not $slug) { $slug = 'snap' }
  $tagName = "$prefix-$stamp-$slug"

  $dirty = git -C $repo status --porcelain
  if ($dirty) {
    git -C $repo add -A
    git -C $repo commit -q -m "snapshot ($tagName): $note"
  }
  git -C $repo tag -f $tagName | Out-Null
  return $tagName
}

switch ($Action) {
  'list' {
    Write-Host "`n=== Saved Checkpoints & Tags ===" -ForegroundColor Cyan
    git -C $repo tag -l --sort=-creatordate
    Write-Host "`n=== Recent Commits ===" -ForegroundColor Cyan
    git -C $repo log --oneline --decorate -n 15
    break
  }
  'checkpoint' {
    $tag = New-SafetySnapshot -prefix 'cp' -note $Message
    Write-Host "Checkpoint saved cleanly: tag '$tag'" -ForegroundColor Green
    break
  }
  'rollback-file' {
    if (-not $File) {
      Write-Error "Please provide -File <relative-path> (e.g. student-workspace-next/js/checklist-panel.js)."
      exit 1
    }
    $ref = if ($Target) { $Target } else { 'v2-full-workspace' }
    $backupTag = New-SafetySnapshot -prefix 'pre-rollback' -note "before-file-revert"
    git -C $repo checkout $ref -- $File
    if ($LASTEXITCODE -ne 0) {
      Write-Error "Failed to restore '$File' from '$ref'. Check path/tag name."
      exit 1
    }
    $dirty = git -C $repo status --porcelain
    if ($dirty) {
      git -C $repo add -- $File
      git -C $repo commit -q -m "rollback-file: restored '$File' from $ref (backup: $backupTag)"
    }
    Write-Host "Restored '$File' from '$ref'. Safety backup saved at tag '$backupTag'." -ForegroundColor Green
    break
  }
  'rollback-all' {
    $ref = if ($Target) { $Target } else { 'v2-full-workspace' }
    $null = git -C $repo rev-parse --verify $ref 2>$null
    if ($LASTEXITCODE -ne 0) {
      Write-Error "Target checkpoint/commit '$ref' does not exist."
      exit 1
    }
    $backupTag = New-SafetySnapshot -prefix 'pre-rollback' -note "before-full-revert"
    $targetCommit = (git -C $repo rev-parse $ref).Trim()

    git -C $repo read-tree --reset -u $targetCommit
    if ($LASTEXITCODE -ne 0) { throw "read-tree failed." }
    git -C $repo clean -fd -e '*.zip'
    git -C $repo commit -q --allow-empty -m "rollback-all: restored workspace to $ref (pre-rollback backup: $backupTag)"
    Write-Host "Workspace cleanly rolled back to '$ref'. Pre-rollback state preserved at tag '$backupTag'." -ForegroundColor Green
    break
  }
}
