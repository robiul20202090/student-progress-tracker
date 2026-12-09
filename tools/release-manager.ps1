<#
.SYNOPSIS
  GitHub-style local Release & Rollback Manager for Student Progress Tracker (E:\code\student-progress-tracker).
  Maintains a clean two-branch workflow completely offline:
    - 'stable' branch : Your last verified "Best Stable Version"
    - 'dev' branch    : Your active testing & feature development workspace (served on localhost:8000)
#>
param(
  [ValidateSet('status', 'list', 'checkpoint', 'promote-stable', 'recall-stable', 'recall-file', 'recall-v1', 'visual', 'gui', 'sync-pendrive')]
  [string]$Action = 'status',
  [string]$Target = '',
  [string]$File = '',
  [string]$Message = 'testing-checkpoint'
)

$ErrorActionPreference = 'Stop'
$repo = (Resolve-Path (Join-Path $PSScriptRoot '..')).Path

function Ensure-Repo {
  if (-not (Test-Path -LiteralPath (Join-Path $repo '.git'))) {
    throw "Git repository missing at $repo"
  }
}

function Save-WorkingSnapshot([string]$prefix, [string]$note) {
  $stamp = Get-Date -Format 'yyyyMMdd-HHmmss'
  $slug = ($note -replace '[^a-zA-Z0-9_-]+', '-').Trim('-').ToLower()
  if (-not $slug) { $slug = 'snap' }
  $tagName = "$prefix-$stamp-$slug"

  $dirty = git -C $repo status --porcelain
  if ($dirty) {
    git -C $repo add -A
    git -C $repo commit -q -m "checkpoint ($tagName): $note"
  }
  git -C $repo tag -f $tagName | Out-Null
  return $tagName
}

function Restore-WorktreeToRef([string]$ref, [string]$commitMsg) {
  $null = git -C $repo rev-parse --verify $ref 2>$null
  if ($LASTEXITCODE -ne 0) { throw "Reference '$ref' does not exist." }

  $backupTag = Save-WorkingSnapshot -prefix 'pre-recall' -note "before-recall-$ref"
  $targetCommit = (git -C $repo rev-parse $ref).Trim()

  git -C $repo read-tree --reset -u $targetCommit
  if ($LASTEXITCODE -ne 0) { throw "git read-tree failed." }
  git -C $repo clean -fd -e '*.zip'
  git -C $repo commit -q --allow-empty -m "$commitMsg (safety backup: $backupTag)"
  return $backupTag
}

Ensure-Repo

switch ($Action) {
  { $_ -in @('status', 'list') } {
    $branch = (git -C $repo branch --show-current).Trim()
    $stableHash = (git -C $repo rev-parse --short stable 2>$null)
    $devHash = (git -C $repo rev-parse --short dev 2>$null)
    $dirtyCount = @(git -C $repo status --porcelain).Count

    Write-Host "`n=== Student Progress Tracker Release Status ===" -ForegroundColor Cyan
    Write-Host "Active branch  : $branch (uncommitted files: $dirtyCount)" -ForegroundColor Yellow
    Write-Host "Best Stable    : $stableHash" -ForegroundColor Green
    Write-Host "Testing (dev)  : $devHash" -ForegroundColor White

    Write-Host "`n=== Release Tags & Checkpoints ===" -ForegroundColor Cyan
    git -C $repo tag -l --sort=-creatordate | Select-Object -First 15

    Write-Host "`n=== Recent History ===" -ForegroundColor Cyan
    git -C $repo log --oneline --decorate --graph -n 12
    break
  }

  'checkpoint' {
    $tag = Save-WorkingSnapshot -prefix 'cp' -note $Message
    Write-Host "Saved checkpoint '$tag' cleanly." -ForegroundColor Green
    break
  }

  'promote-stable' {
    $curBranch = (git -C $repo branch --show-current).Trim()
    if ($curBranch -ne 'dev') {
      git -C $repo checkout -q dev
    }
    $stamp = Get-Date -Format 'yyyyMMdd-HHmmss'
    $releaseTag = "stable-$stamp"
    $dirty = git -C $repo status --porcelain
    if ($dirty) {
      git -C $repo add -A
      git -C $repo commit -q -m "stable release ($releaseTag): $Message"
    }
    $devCommit = (git -C $repo rev-parse dev).Trim()
    git -C $repo branch -f stable $devCommit
    git -C $repo tag -f best-stable $devCommit
    git -C $repo tag -f $releaseTag $devCommit
    Write-Host "Promoted current 'dev' ($($devCommit.Substring(0,7))) to 'stable' + tag '$releaseTag'." -ForegroundColor Green
    break
  }

  'recall-stable' {
    $curBranch = (git -C $repo branch --show-current).Trim()
    if ($curBranch -ne 'dev') {
      git -C $repo checkout -q dev
    }
    $backup = Restore-WorktreeToRef -ref 'stable' -commitMsg "recall-stable: reverted dev back to Best Stable"
    Write-Host "Recalled Best Stable cleanly onto 'dev'. Broken state preserved safely at tag '$backup'." -ForegroundColor Green
    break
  }

  'recall-v1' {
    $curBranch = (git -C $repo branch --show-current).Trim()
    if ($curBranch -ne 'dev') {
      git -C $repo checkout -q dev
    }
    $backup = Restore-WorktreeToRef -ref 'v1-baseline' -commitMsg "recall-v1: reverted dev back to v1-baseline"
    Write-Host "Recalled 'v1-baseline' onto 'dev'. Previous state preserved safely at tag '$backup'." -ForegroundColor Green
    break
  }

  'recall-file' {
    if (-not $File) { throw "Provide -File <relative-path>" }
    $ref = if ($Target) { $Target } else { 'stable' }
    $backup = Save-WorkingSnapshot -prefix 'pre-recall' -note "before-file-recall"
    git -C $repo checkout $ref -- $File
    if ($LASTEXITCODE -ne 0) { throw "Failed to restore '$File' from '$ref'." }
    if (git -C $repo status --porcelain) {
      git -C $repo add -- $File
      git -C $repo commit -q -m "recall-file: restored '$File' from $ref (safety backup: $backup)"
    }
    Write-Host "Restored '$File' from '$ref'. Previous state preserved at '$backup'." -ForegroundColor Green
    break
  }

  'visual' {
    $gitk = Get-Command gitk -ErrorAction SilentlyContinue
    if (-not $gitk) { throw "gitk.exe not found in PATH." }
    Start-Process -FilePath $gitk.Source -ArgumentList '--all' -WorkingDirectory $repo
    Write-Host "Launched Gitk Visual History viewer." -ForegroundColor Green
    break
  }

  'gui' {
    $gitGui = Get-Command git-gui -ErrorAction SilentlyContinue
    if (-not $gitGui) { throw "git-gui.exe not found in PATH." }
    Start-Process -FilePath $gitGui.Source -WorkingDirectory $repo
    Write-Host "Launched Git GUI." -ForegroundColor Green
    break
  }

  'sync-pendrive' {
    $syncScript = Join-Path $PSScriptRoot 'sync-pendrive.ps1'
    & powershell -NoProfile -ExecutionPolicy Bypass -File $syncScript
    if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }
    break
  }
}

