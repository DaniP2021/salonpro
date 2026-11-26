# Genera los iconos PNG de las tres variantes de la app:
#   - administracion (tijera dorada)
#   - profesional    (persona verde)
#   - cliente        (calendario rosado, reservas)
#
#   .\scripts\generar-iconos.ps1
# Quedan en public\icons\.

$ErrorActionPreference = 'Stop'
Add-Type -AssemblyName System.Drawing

$raiz = Split-Path -Parent $PSScriptRoot
$destino = Join-Path $raiz 'public\icons'
New-Item -ItemType Directory -Force -Path $destino | Out-Null

function Punto([double]$x, [double]$y) {
  return New-Object System.Drawing.PointF([float]$x, [float]$y)
}

function Nuevo-Icono([string]$rol, [int]$tam, [string]$ruta, [double]$escala = 1.0) {
  $bmp = New-Object System.Drawing.Bitmap($tam, $tam)
  $g = [System.Drawing.Graphics]::FromImage($bmp)
  $g.SmoothingMode = [System.Drawing.Drawing2D.SmoothingMode]::AntiAlias
  $g.Clear([System.Drawing.Color]::FromArgb(20, 17, 15))

  $factor = ($tam / 512.0) * $escala
  $off = ($tam - (512 * $factor)) / 2
  $color = switch ($rol) {
    'profesional' { [System.Drawing.Color]::FromArgb(130, 200, 165) }
    'cliente' { [System.Drawing.Color]::FromArgb(226, 176, 150) }
    default { [System.Drawing.Color]::FromArgb(201, 169, 107) }
  }
  $pluma = New-Object System.Drawing.Pen($color, [float]([Math]::Max(2, 26 * $factor)))
  $pluma.StartCap = [System.Drawing.Drawing2D.LineCap]::Round
  $pluma.EndCap = [System.Drawing.Drawing2D.LineCap]::Round
  $pluma.LineJoin = [System.Drawing.Drawing2D.LineJoin]::Round

  switch ($rol) {
    'profesional' {
      $cx = $off + 256 * $factor
      $cy = $off + 190 * $factor
      $r = 58 * $factor
      $g.DrawEllipse($pluma, [float]($cx - $r), [float]($cy - $r), [float](2 * $r), [float](2 * $r))
      $ancho = 200 * $factor
      $alto = 170 * $factor
      $g.DrawArc($pluma, [float]($cx - $ancho / 2), [float]($off + 262 * $factor), [float]$ancho, [float]$alto, 205, 130)
    }
    'cliente' {
      $x = $off + 152 * $factor
      $y = $off + 176 * $factor
      $w = 208 * $factor
      $h = 182 * $factor
      $g.DrawRectangle($pluma, [float]$x, [float]$y, [float]$w, [float]$h)
      $g.DrawLine($pluma, [float]$x, [float]($y + 48 * $factor), [float]($x + $w), [float]($y + 48 * $factor))
      $g.DrawLine($pluma, [float]($x + 52 * $factor), [float]($y - 22 * $factor), [float]($x + 52 * $factor), [float]($y + 16 * $factor))
      $g.DrawLine($pluma, [float]($x + $w - 52 * $factor), [float]($y - 22 * $factor), [float]($x + $w - 52 * $factor), [float]($y + 16 * $factor))
      $g.DrawLines($pluma, @(
        (Punto ($x + 58 * $factor) ($y + 112 * $factor)),
        (Punto ($x + 92 * $factor) ($y + 146 * $factor)),
        (Punto ($x + 156 * $factor) ($y + 78 * $factor))
      ))
    }
    default {
      $g.DrawLines($pluma, @(
        (Punto ($off + 176 * $factor) ($off + 144 * $factor)),
        (Punto ($off + 246 * $factor) ($off + 195 * $factor)),
        (Punto ($off + 352 * $factor) ($off + 336 * $factor))
      ))
      $g.DrawLines($pluma, @(
        (Punto ($off + 176 * $factor) ($off + 368 * $factor)),
        (Punto ($off + 246 * $factor) ($off + 317 * $factor)),
        (Punto ($off + 352 * $factor) ($off + 176 * $factor))
      ))
    }
  }

  $bmp.Save($ruta, [System.Drawing.Imaging.ImageFormat]::Png)
  $g.Dispose()
  $bmp.Dispose()
  Write-Host ('  ' + (Split-Path $ruta -Leaf) + ' (' + $tam + 'x' + $tam + ')')
}

foreach ($rol in @('administracion', 'profesional', 'cliente')) {
  Nuevo-Icono $rol 192 (Join-Path $destino "icon-$rol-192.png")
  Nuevo-Icono $rol 512 (Join-Path $destino "icon-$rol-512.png")
  Nuevo-Icono $rol 512 (Join-Path $destino "icon-$rol-maskable-512.png") 0.8
  Nuevo-Icono $rol 180 (Join-Path $destino "apple-touch-$rol.png")
}

# Compatibilidad: los nombres viejos apuntan a administración.
Copy-Item (Join-Path $destino 'icon-administracion-192.png') (Join-Path $destino 'icon-192.png') -Force
Copy-Item (Join-Path $destino 'icon-administracion-512.png') (Join-Path $destino 'icon-512.png') -Force
Copy-Item (Join-Path $destino 'icon-administracion-maskable-512.png') (Join-Path $destino 'icon-maskable-512.png') -Force
Copy-Item (Join-Path $destino 'apple-touch-administracion.png') (Join-Path $destino 'apple-touch-icon.png') -Force

Write-Host 'Iconos listos en public\icons.'
