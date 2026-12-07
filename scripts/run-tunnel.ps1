$ErrorActionPreference = 'Continue'

$projectRoot = Split-Path -Parent $PSScriptRoot
$cfExe       = Join-Path $projectRoot 'tools\cloudflared.exe'
$logDir      = Join-Path $projectRoot 'server\data\logs'
$logFile     = Join-Path $logDir 'tunnel.log'
$linkFile    = Join-Path $projectRoot 'LINK-PUBLIC.txt'

New-Item -ItemType Directory -Force -Path $logDir | Out-Null

function Write-PublicLinkFile {
  param([string]$Url)
  $ts = Get-Date -Format 'yyyy-MM-dd HH:mm:ss'
  $localIp = (Get-NetIPAddress -AddressFamily IPv4 -ErrorAction SilentlyContinue |
    Where-Object { $_.IPAddress -notlike '127.*' -and $_.IPAddress -notlike '169.254.*' -and $_.InterfaceAlias -notlike 'vEthernet*' } |
    Select-Object -First 1 -ExpandProperty IPAddress)
  if (-not $localIp) { $localIp = '127.0.0.1' }

  $content = @"
============================================================
  KOPERASI INTI NIAGA - LINK AKSES PUBLIK (OTOMATIS)
============================================================

Link Publik (Kuota Internet / WiFi mana saja):
$Url

Link Jaringan Lokal (WiFi/LAN yang sama):
http://$localIp`:3001

Login Default: admin / admin123
Terakhir diperbarui: $ts

Catatan:
- File ini otomatis diperbarui setiap kali PC atau tunnel restart.
- Server & tunnel berjalan via Windows Task Scheduler
  (Koperasi-Web-Server & Koperasi-Cloudflare-Tunnel),
  tetap aktif walaupun Antigravity ditutup atau Windows logout.
"@
  Set-Content -Path $linkFile -Value $content -Encoding UTF8
}

while ($true) {
  # Wait until local server on port 3001 is reachable
  $ready = $false
  for ($i = 0; $i -lt 30; $i++) {
    try {
      $resp = Invoke-RestMethod -Uri 'http://127.0.0.1:3001/api/health' -TimeoutSec 2 -ErrorAction Stop
      if ($resp.ok) { $ready = $true; break }
    } catch {
      Start-Sleep -Seconds 2
    }
  }

  $ts = Get-Date -Format 'yyyy-MM-dd HH:mm:ss'
  Add-Content -Path $logFile -Value "[$ts] Starting Cloudflare Quick Tunnel (server ready=$ready)..."

  try {
    & $cfExe tunnel --url http://127.0.0.1:3001 --protocol http2 --no-autoupdate 2>&1 | ForEach-Object {
      $line = "$_"
      Add-Content -Path $logFile -Value $line
      if ($line -match '(https://[a-zA-Z0-9-]+\.trycloudflare\.com)') {
        Write-PublicLinkFile -Url $Matches[1]
      }
    }
  } catch {
    Add-Content -Path $logFile -Value "[$ts] ERROR: $($_.Exception.Message)"
  }

  $tsEnd = Get-Date -Format 'yyyy-MM-dd HH:mm:ss'
  Add-Content -Path $logFile -Value "[$tsEnd] Tunnel stopped. Reconnecting in 10 seconds..."
  Start-Sleep -Seconds 10
}
