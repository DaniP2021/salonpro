# Detiene la demo de SalonPro que esta escuchando en el puerto indicado.
#
#   .\scripts\detener-demo.ps1
#   .\scripts\detener-demo.ps1 -BorrarBase     (ademas borra data/demo-netbird.db*)
#
# No necesita administrador si la demo corre con la sesion del usuario.

param(
  [int]$Puerto = 8100,
  [switch]$BorrarBase
)

$ErrorActionPreference = 'Stop'
$raiz = Split-Path -Parent $PSScriptRoot
$dirDatos = Join-Path $raiz 'data'

function Pid-EnPuerto([int]$p) {
  $linea = netstat -ano 2>$null | Where-Object { $_ -match ":$p\s" -and $_ -match 'LISTENING' } | Select-Object -First 1
  if ($linea -and $linea -match '\s(\d+)\s*$') { return [int]$Matches[1] }
  return $null
}

$pidDemo = Pid-EnPuerto $Puerto
if (-not $pidDemo) {
  Write-Host ('  No hay nada escuchando en el puerto ' + $Puerto + '.') -ForegroundColor Yellow
} else {
  $proceso = Get-Process -Id $pidDemo -ErrorAction SilentlyContinue
  if (-not $proceso) {
    Write-Host ('  El PID ' + $pidDemo + ' no es visible: probablemente corre elevado.') -ForegroundColor Red
    Write-Host ('  Abri una consola de administrador y ejecuta: Stop-Process -Id ' + $pidDemo + ' -Force')
    exit 3
  }

  Stop-Process -Id $pidDemo -Force
  Write-Host ('  Demo detenida (PID ' + $pidDemo + ').') -ForegroundColor Green

  # Esperar a que el puerto se libere.
  $limite = (Get-Date).AddSeconds(10)
  while ((Get-Date) -lt $limite -and (Pid-EnPuerto $Puerto)) { Start-Sleep -Milliseconds 300 }
}

if ($BorrarBase) {
  Start-Sleep -Milliseconds 500
  foreach ($archivo in @("$dirDatos\demo-netbird.db", "$dirDatos\demo-netbird.db-wal", "$dirDatos\demo-netbird.db-shm", "$dirDatos\demo-netbird.db-journal")) {
    if (Test-Path -LiteralPath $archivo) {
      Remove-Item -LiteralPath $archivo -Force -ErrorAction SilentlyContinue
    }
  }
  Write-Host '  Base de demo borrada: la proxima corrida siembra desde cero.' -ForegroundColor Green
}

Write-Host ''
