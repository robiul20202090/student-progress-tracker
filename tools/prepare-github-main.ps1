<#
.SYNOPSIS
  Prepares a clean, fast-forward local 'main' branch commit based directly on 'origin/main',
  taking ONLY the live GitHub Pages web app files from 'dev' (excluding zips, nested backup copies,
  and local .bat/.ps1 dev tools), without disturbing the active 'dev' working directory.
#>
param(
  [string]$CommitMessage = 'Publish Stage 2+: Book-First Student & Batch Workspaces, Relational DB & Guardian Upgrade'
)

$ErrorActionPreference = 'Stop'
$repo = (Resolve-Path (Join-Path $PSScriptRoot '..')).Path
$wt = Join-Path $env:TEMP ("spt-gh-main-" + [guid]::NewGuid().ToString('N').Substring(0, 8))

$currentBranch = (git -C $repo branch --show-current).Trim()
if ($currentBranch -ne 'dev') {
  throw "Expected active branch 'dev', got '$currentBranch'. Switch to 'dev' first."
}
if (git -C $repo status --porcelain) {
  git -C $repo add -A
  git -C $repo commit -q -m "checkpoint before preparing github main"
}

$baseRef = if ((git -C $repo rev-parse --verify origin/main 2>$null)) { 'origin/main' } else { 'v1-baseline' }

# Create temporary worktree at $baseRef so 'dev' never moves and localhost stays undisturbed
git -C $repo worktree add --detach -q $wt $baseRef
try {
  # Clear existing tracked files in the worktree except .git so removed/reorganized paths match cleanly
  Get-ChildItem -LiteralPath $wt -Force | Where-Object { $_.Name -ne '.git' } | Remove-Item -Recurse -Force

  # Allowlisted live web app files & directories from dev
  $includePaths = @(
    '.gitignore',
    '.nojekyll',
    'index.html',
    'compare.html',
    'data-explorer.html',
    'manifest.json',
    'sw.js',
    'privacy.html',
    'firebase.json',
    'firestore.rules',
    'README.md',
    'MANUAL_DEPLOYMENT_GUIDE.md',
    'brand-logo.png',
    'icon-192.png',
    'icon-512.png',
    'icon.svg',
    'pwa-icon-192-v2.png',
    'pwa-icon-512-v2.png',
    'pwa-icon-maskable-512-v2.png',
    'start.bat',
    'start.sh',
    'assets',
    'data',
    'docs',
    'downloads',
    'js',
    'scripts',
    'styles',
    'student-workspace',
    'student-workspace-next',
    'tools/build-curriculum.mjs',
    'tools/known-issues.json',
    'tools/sources'
  )

  foreach ($rel in $includePaths) {
    $src = Join-Path $repo ($rel -replace '/', '\')
    $dst = Join-Path $wt ($rel -replace '/', '\')
    if (-not (Test-Path -LiteralPath $src)) { continue }
    $item = Get-Item -LiteralPath $src -Force
    if ($item.PSIsContainer) {
      & robocopy $src $dst /E /NFL /NDL /NJH /NJS /NC /NS | Out-Null
      if ($LASTEXITCODE -ge 8) { throw "Failed copying $rel" }
    } else {
      $parent = Split-Path $dst -Parent
      if (-not (Test-Path -LiteralPath $parent)) { New-Item -ItemType Directory -Path $parent -Force | Out-Null }
      Copy-Item -LiteralPath $src -Destination $dst -Force
    }
  }

  git -C $wt add -A
  $hasDiff = git -C $wt status --porcelain
  if ($hasDiff) {
    git -C $wt commit -q -m $CommitMessage
  }
  $commitHash = (git -C $wt rev-parse HEAD).Trim()
  git -C $repo branch -f main $commitHash
  Write-Output "Clean GitHub publish branch 'main' updated at $commitHash (parented cleanly on $baseRef)."
}
finally {
  git -C $repo worktree remove --force $wt 2>$null | Out-Null
  if (Test-Path -LiteralPath $wt) { Remove-Item -LiteralPath $wt -Recurse -Force -ErrorAction SilentlyContinue }
}

