<#
.SYNOPSIS
  Stages the clean offline web app into android-app/www, generates adaptive icons & splash screens,
  signs a minified Android Release APK using the persistent keystore in E:\recovery key\android-signing,
  verifies the APK signature with apksigner, scans with Windows Defender, and publishes the binary
  to downloads/student-progress-tracker.apk + downloads/apk-meta.json.
#>
param(
  [switch]$SkipIcons
)

$ErrorActionPreference = 'Stop'
$repo = (Resolve-Path (Join-Path $PSScriptRoot '..')).Path
$appDir = Join-Path $repo 'android-app'
$androidDir = Join-Path $appDir 'android'
$resDir = Join-Path $androidDir 'app\src\main\res'
$wwwDir = Join-Path $appDir 'www'
$downloadsDir = Join-Path $repo 'downloads'
$signingDir = 'E:\recovery key\android-signing'

$env:JAVA_HOME = 'C:\Program Files\Eclipse Adoptium\jdk-21.0.13.10002-hotspot'
$env:ANDROID_HOME = 'E:\AndroidSDK'
$env:ANDROID_SDK_ROOT = 'E:\AndroidSDK'
$env:GRADLE_USER_HOME = 'E:\.gradle'
$env:PATH = "E:\DevTools\node;$env:JAVA_HOME\bin;$env:ANDROID_HOME\platform-tools;$env:PATH"

New-Item -ItemType Directory -Path $signingDir, $downloadsDir, $env:GRADLE_USER_HOME -Force | Out-Null

# 1. Persistent Release Signing Keystore on E:\recovery key (never inside git repo)
$ksFile = Join-Path $signingDir 'spt-release.keystore'
$ksMeta = Join-Path $signingDir 'keystore-config.json'
$ksAlias = 'spt-release'

if (-not (Test-Path -LiteralPath $ksFile) -or -not (Test-Path -LiteralPath $ksMeta)) {
  $chars = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnpqrstuvwxyz23456789'
  $rng = [System.Security.Cryptography.RandomNumberGenerator]::Create()
  $bytes = New-Object byte[] 24
  $rng.GetBytes($bytes)
  $pass = -join ($bytes | ForEach-Object { $chars[$_ % $chars.Length] })
  if (Test-Path -LiteralPath $ksFile) { Remove-Item -LiteralPath $ksFile -Force }

  & "$env:JAVA_HOME\bin\keytool.exe" -genkeypair -v `
    -keystore $ksFile `
    -storetype PKCS12 `
    -keyalg RSA `
    -keysize 2048 `
    -validity 10000 `
    -alias $ksAlias `
    -storepass $pass `
    -keypass $pass `
    -dname 'CN=Scholastic Ledger, OU=Student Progress, O=Robiul Education, L=Dhaka, ST=Dhaka, C=BD'
  if ($LASTEXITCODE -ne 0) { throw 'Failed generating release keystore' }

  @{
    keystore = $ksFile
    alias = $ksAlias
    storePass = $pass
    keyPass = $pass
    createdAt = (Get-Date -Format 'o')
  } | ConvertTo-Json | Set-Content -LiteralPath $ksMeta -Encoding UTF8

  $fpText = & "$env:JAVA_HOME\bin\keytool.exe" -list -v -keystore $ksFile -storepass $pass -alias $ksAlias
  $fpText | Set-Content -LiteralPath (Join-Path $signingDir 'certificate-fingerprints.txt') -Encoding UTF8
  Write-Output 'RELEASE_KEYSTORE_CREATED'
}

$cfg = Get-Content -LiteralPath $ksMeta -Raw | ConvertFrom-Json
$env:SPT_KEYSTORE_PATH = $cfg.keystore
$env:SPT_KEYSTORE_PASS = $cfg.storePass
$env:SPT_KEY_ALIAS = $cfg.alias
$env:SPT_KEY_PASS = $cfg.keyPass

# 2. Generate Adaptive Launcher Icons & Centered Splash Screens
if (-not $SkipIcons) {
  Add-Type -AssemblyName System.Drawing
  $srcLogo = [System.Drawing.Image]::FromFile((Join-Path $repo 'pwa-icon-512-v2.png'))
  try {
    function Save-ScaledSquare([System.Drawing.Image]$img, [string]$outPath, [int]$size, [double]$scale = 1.0, [bool]$circle = $false, [bool]$transparentBg = $false) {
      $bmp = New-Object System.Drawing.Bitmap($size, $size, [System.Drawing.Imaging.PixelFormat]::Format32bppArgb)
      $g = [System.Drawing.Graphics]::FromImage($bmp)
      try {
        $g.SmoothingMode = [System.Drawing.Drawing2D.SmoothingMode]::HighQuality
        $g.InterpolationMode = [System.Drawing.Drawing2D.InterpolationMode]::HighQualityBicubic
        $g.PixelOffsetMode = [System.Drawing.Drawing2D.PixelOffsetMode]::HighQuality
        if ($transparentBg) {
          $g.Clear([System.Drawing.Color]::Transparent)
        } else {
          $g.Clear([System.Drawing.ColorTranslator]::FromHtml('#FAF6ED'))
        }
        if ($circle) {
          $gp = New-Object System.Drawing.Drawing2D.GraphicsPath
          $gp.AddEllipse(0, 0, $size, $size)
          $g.SetClip($gp)
          $gp.Dispose()
        }
        $drawSize = [int][math]::Round($size * $scale)
        $pad = [int][math]::Floor(($size - $drawSize) / 2)
        $g.DrawImage($img, $pad, $pad, $drawSize, $drawSize)
        $bmp.Save($outPath, [System.Drawing.Imaging.ImageFormat]::Png)
      } finally {
        $g.Dispose()
        $bmp.Dispose()
      }
    }

    $densities = @{
      'mipmap-mdpi'    = @{ icon = 48;  fg = 108 }
      'mipmap-hdpi'    = @{ icon = 72;  fg = 162 }
      'mipmap-xhdpi'   = @{ icon = 96;  fg = 216 }
      'mipmap-xxhdpi'  = @{ icon = 144; fg = 324 }
      'mipmap-xxxhdpi' = @{ icon = 192; fg = 432 }
    }
    foreach ($d in $densities.Keys) {
      $dir = Join-Path $resDir $d
      New-Item -ItemType Directory -Path $dir -Force | Out-Null
      $s = $densities[$d]
      Save-ScaledSquare $srcLogo (Join-Path $dir 'ic_launcher.png') $s.icon 1.0 $false $false
      Save-ScaledSquare $srcLogo (Join-Path $dir 'ic_launcher_round.png') $s.icon 1.0 $true $false
      Save-ScaledSquare $srcLogo (Join-Path $dir 'ic_launcher_foreground.png') $s.fg 0.72 $false $true
    }

    Get-ChildItem -LiteralPath $resDir -Filter 'splash.png' -Recurse | ForEach-Object {
      $existing = [System.Drawing.Image]::FromFile($_.FullName)
      $w = $existing.Width; $h = $existing.Height
      $existing.Dispose()
      $bmp = New-Object System.Drawing.Bitmap($w, $h, [System.Drawing.Imaging.PixelFormat]::Format32bppArgb)
      $g = [System.Drawing.Graphics]::FromImage($bmp)
      try {
        $g.SmoothingMode = [System.Drawing.Drawing2D.SmoothingMode]::HighQuality
        $g.InterpolationMode = [System.Drawing.Drawing2D.InterpolationMode]::HighQualityBicubic
        $g.Clear([System.Drawing.ColorTranslator]::FromHtml('#FAF6ED'))
        $logoSz = [int][math]::Min($w, $h) * 0.28
        if ($logoSz -lt 120) { $logoSz = [math]::Min($w, $h) * 0.45 }
        $lx = [int](($w - $logoSz) / 2); $ly = [int](($h - $logoSz) / 2)
        $g.DrawImage($srcLogo, $lx, $ly, [int]$logoSz, [int]$logoSz)
        $bmp.Save($_.FullName, [System.Drawing.Imaging.ImageFormat]::Png)
      } finally {
        $g.Dispose()
        $bmp.Dispose()
      }
    }
    Write-Output 'ICONS_SPLASH_GENERATED'
  } finally {
    $srcLogo.Dispose()
  }
}

# 3. Stage lean web assets into android-app/www
if (Test-Path -LiteralPath $wwwDir) { Remove-Item -LiteralPath $wwwDir -Recurse -Force }
New-Item -ItemType Directory -Path $wwwDir -Force | Out-Null

$stageFiles = @('index.html', 'data-explorer.html', 'privacy.html', 'manifest.json', 'pwa-icon-192-v2.png', 'pwa-icon-512-v2.png', 'pwa-icon-maskable-512-v2.png')
foreach ($f in $stageFiles) {
  $src = Join-Path $repo $f
  if (Test-Path -LiteralPath $src) { Copy-Item -LiteralPath $src -Destination (Join-Path $wwwDir $f) -Force }
}
$stageDirs = @('js', 'scripts', 'styles', 'assets', 'data', 'student-workspace-next')
foreach ($d in $stageDirs) {
  $src = Join-Path $repo $d
  $dst = Join-Path $wwwDir $d
  & robocopy $src $dst /E /NFL /NDL /NJH /NJS /NC /NS | Out-Null
  if ($LASTEXITCODE -ge 8) { throw "Failed staging $d" }
}
Write-Output 'WEB_ASSETS_STAGED'

# 4. Sync Capacitor & Compile Release APK
Set-Location $appDir
& 'E:\DevTools\node\npx.cmd' cap sync android
if ($LASTEXITCODE -ne 0) { throw 'cap sync android failed' }

Set-Location $androidDir
& .\gradlew.bat assembleRelease --no-daemon
if ($LASTEXITCODE -ne 0) { throw 'gradlew assembleRelease failed' }

$rawApk = Join-Path $androidDir 'app\build\outputs\apk\release\app-release.apk'
if (-not (Test-Path -LiteralPath $rawApk)) { throw "Signed APK missing at $rawApk" }

# 5. Verify APK Signature
$apksigner = Join-Path $env:ANDROID_HOME 'build-tools\35.0.0\apksigner.bat'
$sigInfo = & $apksigner verify --verbose --print-certs $rawApk
if ($LASTEXITCODE -ne 0) { throw 'apksigner verification failed' }
$sigInfo | Write-Output

# 6. Copy to downloads/ and Scan with Windows Defender
$finalApk = Join-Path $downloadsDir 'student-progress-tracker.apk'
Copy-Item -LiteralPath $rawApk -Destination $finalApk -Force

$mp = Get-ChildItem 'C:\ProgramData\Microsoft\Windows Defender\Platform' -Filter 'MpCmdRun.exe' -Recurse -ErrorAction SilentlyContinue | Select-Object -Last 1 -ExpandProperty FullName
if ($mp) {
  & $mp -Scan -ScanType 3 -File $finalApk
  if ($LASTEXITCODE -ne 0) { throw 'Defender flagged compiled APK!' }
  Write-Output 'DEFENDER_APK_CLEAN'
}

$apkItem = Get-Item -LiteralPath $finalApk
$apkSha = (Get-FileHash $finalApk -Algorithm SHA256).Hash.ToLowerInvariant()
$certShaMatch = ($sigInfo | Select-String -Pattern 'Signer #1 certificate SHA-256 digest:\s*([a-f0-9]+)').Matches
$certSha256 = if ($certShaMatch.Count) { $certShaMatch[0].Groups[1].Value } else { '' }
$certSha1Match = ($sigInfo | Select-String -Pattern 'Signer #1 certificate SHA-1 digest:\s*([a-f0-9]+)').Matches
$certSha1 = if ($certSha1Match.Count) { $certSha1Match[0].Groups[1].Value } else { '' }

@{
  version = '1.0.0'
  versionCode = 100
  fileName = 'student-progress-tracker.apk'
  url = 'downloads/student-progress-tracker.apk'
  sizeBytes = $apkItem.Length
  sizeMB = [math]::Round($apkItem.Length / 1MB, 2)
  sha256 = $apkSha
  certSha1 = $certSha1
  certSha256 = $certSha256
  builtAt = (Get-Date -Format 'o')
} | ConvertTo-Json | Set-Content -LiteralPath (Join-Path $downloadsDir 'apk-meta.json') -Encoding UTF8

Write-Output "APK_READY | sizeMB=$([math]::Round($apkItem.Length / 1MB, 2)) | sha256=$apkSha | certSha1=$certSha1"

