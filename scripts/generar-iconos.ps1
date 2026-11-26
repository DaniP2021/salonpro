# Genera los iconos PNG de la app (instalable en celular y PC).
#   .\scripts\generar-iconos.ps1
# Los archivos quedan en public\icons\.

$ErrorActionPreference = 'Stop'
Add-Type -AssemblyName System.Drawing

$raiz = Split-Path -Parent $PSScriptRoot
$destino = Join-Path $raiz 'public\icons'
New-Item -ItemType Directory -Force -Path $destino | Out-Null

function Nuevo-Icono([int]$tam, [string]$ruta, [double]$escala = 1.0) {
  $bmp = New-Object System.Drawing.Bitmap($tam, $tam)
  $g = [System.Drawing.Graphics]::FromImage($bmp)
  $g.SmoothingMode = [System.Drawing.Drawing2D.SmoothingMode]::AntiAlias
  $g.Clear([System.Drawing.Color]::FromArgb(20, 17, 15))

  $factor = ($tam / 512.0) * $escala
  $off = ($tam - (512 * $factor)) / 2
  $oro = New-Object System.Drawing.Pen([System.Drawing.Color]::FromArgb(201, 169, 107), [float]([Math]::Max(2, 26 * $factor)))
  $oro.StartCap = [System.Drawing.Drawing2D.LineCap]::Round
  $oro.EndCap = [System.Drawing.Drawing2D.LineCap]::Round

  $puntosA = @(
    (New-Object System.Drawing.PointF([float]($off + 176 * $factor), [float]($off + 144 * $factor))),
    (New-Object System.Drawing.PointF([float]($off + 246 * $factor), [float]($off + 195 * $factor))),
    (New-Object System.Drawing.PointF([float]($off + 352 * $factor), [float]($off + 336 * $factor)))
  )
  $puntosB = @(
    (New-Object System.Drawing.PointF([float]($off + 176 * $factor), [float]($off + 368 * $factor))),
    (New-Object System.Drawing.PointF([float]($off + 246 * $factor), [float]($off + 317 * $factor))),
    (New-Object System.Drawing.PointF([float]($off + 352 * $factor), [float]($off + 176 * $factor)))
  )
  $g.DrawLines($oro, $puntosA)
  $g.DrawLines($oro, $puntosB)

  $bmp.Save($ruta, [System.Drawing.Imaging.ImageFormat]::Png)
  $g.Dispose()
  $bmp.Dispose()
  Write-Host ('  ' + (Split-Path $ruta -Leaf) + ' (' + $tam + 'x' + $tam + ')')
}

Nuevo-Icono 192 (Join-Path $destino 'icon-192.png')
Nuevo-Icono 512 (Join-Path $destino 'icon-512.png')
Nuevo-Icono 512 (Join-Path $destino 'icon-maskable-512.png') 0.8
Nuevo-Icono 180 (Join-Path $destino 'apple-touch-icon.png')
Write-Host 'Iconos listos en public\icons. '
