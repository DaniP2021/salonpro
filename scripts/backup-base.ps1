# Respaldo de la base real de SalonPro.
#
#   .\scripts\backup-base.ps1
#   .\scripts\backup-base.ps1 -Destino "D:\SalonPro-Backups" -Conservar 14
#
# Hace una copia consistente (VACUUM INTO), verifica que abra y rota las viejas.
# Pensado para una tarea diaria de Windows y para llamarlo al arrancar el server.

param(
  [string]$Destino = 'D:\SalonPro-Backups',
  [int]$Conservar = 14,
  [switch]$Silencioso
)

$ErrorActionPreference = 'Stop'
$raiz = Split-Path -Parent $PSScriptRoot
$db = Join-Path $raiz 'data\salon.db'
$scriptCopia = Join-Path $PSScriptRoot 'backup-db.mjs'

function Aviso([string]$texto, [string]$color = 'Gray') {
  if (-not $Silencioso) { Write-Host $texto -ForegroundColor $color }
}

if (-not (Test-Path -LiteralPath $db)) {
  Aviso ('  No existe la base: ' + $db) 'Red'
  exit 2
}

try {
  if (-not (Test-Path -LiteralPath $Destino)) {
    New-Item -ItemType Directory -Force -Path $Destino | Out-Null
  }
} catch {
  Aviso ('  No se puede usar el destino ' + $Destino + ': ' + $_.Exception.Message) 'Red'
  exit 3
}

$marca = Get-Date -Format 'yyyy-MM-dd_HHmm'
$temporal = Join-Path $Destino ('.tmp-' + $marca + '.db')
$final = Join-Path $Destino ('salon-' + $marca + '.db')
$log = Join-Path $Destino 'backup.log'

try {
  $salida = & node $scriptCopia $db $temporal 2>&1 | Out-String
  $resultado = $salida.Trim() | ConvertFrom-Json
} catch {
  $resultado = $null
}

if (-not $resultado -or -not $resultado.ok) {
  if (Test-Path -LiteralPath $temporal) { Remove-Item -LiteralPath $temporal -Force -ErrorAction SilentlyContinue }
  $detalle = if ($resultado) { $resultado.check } else { 'sin respuesta' }
  Add-Content -LiteralPath $log -Value ((Get-Date -Format 'yyyy-MM-dd HH:mm') + ' ERROR: la copia no paso la verificacion (' + $detalle + ')')
  Aviso ('  La copia no paso la verificacion: ' + $detalle) 'Red'
  exit 4
}

Move-Item -LiteralPath $temporal -Destination $final -Force

# Rotacion: se conservan las N mas nuevas.
$viejas = Get-ChildItem -LiteralPath $Destino -Filter 'salon-*.db' |
  Sort-Object Name -Descending | Select-Object -Skip $Conservar
foreach ($archivo in $viejas) {
  Remove-Item -LiteralPath $archivo.FullName -Force -ErrorAction SilentlyContinue
}

$tamanoMb = [math]::Round((Get-Item -LiteralPath $final).Length / 1MB, 2)
Add-Content -LiteralPath $log -Value ((Get-Date -Format 'yyyy-MM-dd HH:mm') + ' OK ' + (Split-Path $final -Leaf) + ' (' + $tamanoMb + ' MB, ' + $resultado.clientes + ' clientes)')

Aviso ('  Respaldo OK: ' + $final + ' (' + $tamanoMb + ' MB, ' + $resultado.clientes + ' clientes)') 'Green'
exit 0
