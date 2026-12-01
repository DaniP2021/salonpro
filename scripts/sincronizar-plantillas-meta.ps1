# Sincroniza las plantillas aprobadas de Meta con las de la app.
# Se puede correr cuando Meta apruebe (o programar una vez al día).
#
#   .\scripts\sincronizar-plantillas-meta.ps1

param(
  [string]$RutaDb = ''
)

$ErrorActionPreference = 'Stop'
$raiz = Split-Path -Parent $PSScriptRoot
if (-not $RutaDb) { $RutaDb = Join-Path $raiz 'data\salon.db' }

$token = (Get-ItemProperty -Path 'HKCU:\Environment' -Name 'WHATSAPP_TOKEN_SALON' -ErrorAction SilentlyContinue).WHATSAPP_TOKEN_SALON
if (-not $token) {
  Write-Host '  Falta la variable WHATSAPP_TOKEN_SALON.' -ForegroundColor Red
  exit 2
}

$env:TOKEN = $token
& node (Join-Path $PSScriptRoot 'sincronizar-plantillas-meta.mjs') $RutaDb
exit $LASTEXITCODE
