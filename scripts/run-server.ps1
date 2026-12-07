$ErrorActionPreference = 'Continue'

$projectRoot = Split-Path -Parent $PSScriptRoot
$serverDir   = Join-Path $projectRoot 'server'
$logDir      = Join-Path $serverDir 'data\logs'
$logFile     = Join-Path $logDir 'server.log'
$nodeExe     = 'C:\Program Files\nodejs\node.exe'

New-Item -ItemType Directory -Force -Path $logDir | Out-Null

$env:NODE_ENV = 'production'
$env:HOST     = '0.0.0.0'
$env:PORT     = '3001'

Set-Location $serverDir

while ($true) {
  $ts = Get-Date -Format 'yyyy-MM-dd HH:mm:ss'
  Add-Content -Path $logFile -Value "[$ts] Starting Koperasi Web Server on $env:HOST`:$env:PORT ..."
  try {
    & $nodeExe 'src\index.js' *>> $logFile
    $code = $LASTEXITCODE
  } catch {
    Add-Content -Path $logFile -Value "[$ts] ERROR: $($_.Exception.Message)"
    $code = -1
  }
  $tsEnd = Get-Date -Format 'yyyy-MM-dd HH:mm:ss'
  Add-Content -Path $logFile -Value "[$tsEnd] Server exited (code $code). Restarting in 5 seconds..."
  Start-Sleep -Seconds 5
}
