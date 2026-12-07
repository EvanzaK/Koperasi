@echo off
title Koperasi Inti Niaga - Manajemen Stok & Keuntungan
echo ============================================================
echo   KOPERASI INTI NIAGA - Aplikasi Manajemen Stok ^& Keuntungan
echo ============================================================
echo.

where node >nul 2>nul
if %ERRORLEVEL% NEQ 0 (
  echo [ERROR] Node.js belum terpasang di komputer ini!
  echo Silakan install Node.js LTS terlebih dahulu dari https://nodejs.org
  echo.
  pause
  exit /b 1
)

if not exist "node_modules" (
  echo [1/3] Menginstal dependensi root, server, dan client...
  call npm run install:all
  if %ERRORLEVEL% NEQ 0 (
    echo [ERROR] Gagal menginstal dependensi.
    pause
    exit /b 1
  )
) else if not exist "server\node_modules" (
  echo [1/3] Menginstal dependensi server dan client...
  call npm run install:all
) else if not exist "client\node_modules" (
  echo [1/3] Menginstal dependensi client...
  call npm run install:all
)

if not exist "client\dist\index.html" (
  echo [2/3] Membangun tampilan frontend...
  call npm run build
  if %ERRORLEVEL% NEQ 0 (
    echo [ERROR] Gagal build frontend.
    pause
    exit /b 1
  )
)

echo.
echo [3/3] Menjalankan server di http://localhost:3001 (juga aktif untuk LAN ^& Wi-Fi)...
echo Login default: admin / admin123
echo Tekan Ctrl+C untuk menghentikan server.
echo.
set HOST=0.0.0.0
start "" http://localhost:3001
call npm start
pause
