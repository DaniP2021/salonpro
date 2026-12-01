# Arranca la app REAL de SalonPro en el puerto que atiende el dominio publico
# (8100 por defecto), con la base real data\salon.db.
#
#   .\scripts\servidor-real.ps1
#   .\scripts\servidor-real.ps1 -Puerto 8100 -UrlPublica "https://salonpro.eu1.netbird.services"
#
# No necesita administrador. Para cortarla: Ctrl + C en esta ventana,
# o .\scripts\detener-demo.ps1 -Puerto 8100

param(
  [int]$Puerto = 8100,
  [string]$UrlPublica = 'https://salonpro.eu1.netbird.services'
)

$ErrorActionPreference = 'Stop'
$raiz = Split-Path -Parent $PSScriptRoot
Set-Location -LiteralPath $raiz

$rutaDb = Join-Path $raiz 'data\salon.db'
if (-not (Test-Path -LiteralPath $rutaDb)) {
  Write-Host ('  No encuentro la base real: ' + $rutaDb) -ForegroundColor Red
  exit 2
}

$env:SALON_DB = $rutaDb
$env:SALON_PORT = $Puerto
$env:SALON_HOST = '0.0.0.0'
$env:SALON_BASE_URL = $UrlPublica.TrimEnd('/')
# El despachador queda encendido: es el que manda la cola de WhatsApp sola.

Write-Host ''
Write-Host '  SalonPro - servidor real' -ForegroundColor Yellow
Write-Host ('  Base:   ' + $rutaDb)
Write-Host ('  Puerto: ' + $Puerto)
Write-Host ('  URL:    ' + $UrlPublica)
Write-Host ''
Write-Host '  Ctrl + C para cortar.' -ForegroundColor DarkGray
Write-Host ''

# Copia de seguridad al arrancar. Va en un proceso aparte para que un fallo
# del respaldo (por ejemplo, D: no disponible) no impida levantar la app.
try {
  & powershell -NoProfile -ExecutionPolicy Bypass -File (Join-Path $PSScriptRoot 'backup-base.ps1') -Silencioso
} catch {
  Write-Host '  (no se pudo respaldar la base al arrancar)' -ForegroundColor DarkYellow
}

& node server.js
