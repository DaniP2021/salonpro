# Instalar la app en el celular o la PC

SalonPro se instala como aplicación (PWA): queda un ícono en la pantalla de inicio
o en el escritorio y abre a pantalla completa, sin barra del navegador.

Requisito: entrar por **HTTPS**. En esta instalación:

- Personal: <https://salonpro.eu1.netbird.services>
- Reservas (clientes): <https://salonpro.eu1.netbird.services/reservar>

---

## Personal (administración, recepción, profesionales)

1. Abrir la app en el navegador y iniciar sesión.
2. En el menú lateral, tocar **⤓ Instalar app**.
   - **Android / Chrome / Edge:** aparece el cartel del sistema → *Instalar*.
   - **iPhone / iPad (Safari):** el botón muestra los pasos: *Compartir* →
     *Añadir a pantalla de inicio* → *Añadir*.
   - **PC (Chrome / Edge):** instala un acceso en el escritorio y en el menú Inicio.
3. Queda el ícono **SalonPro**; al abrirlo entra directo a la app.

Si el botón no dispara el cartel (algunos navegadores), el mismo resultado está en
el menú del navegador: *Instalar aplicación* / *Agregar a la pantalla principal*.

## Clientes (módulo de reservas)

1. Abrir <https://salonpro.eu1.netbird.services/reservar>.
2. Tocar el botón flotante **⤓ Instalar app** (abajo a la derecha).
3. Confirmar. Queda el ícono **Reservar** y abre directo el formulario de turnos.

Es opcional: quien no lo instala puede reservar igual desde el navegador.

## Profesionales

Usan la misma app del personal. Cuando su módulo esté operativo, inician sesión
con su usuario y repiten los pasos de la sección del personal.

---

## Detalles técnicos

- `public/manifest.webmanifest` — app del personal (`start_url: /#/hoy`).
- `public/reservar.webmanifest` — reservas (`start_url: /reservar`).
- `public/sw.js` — service worker: guarda el shell y los estáticos; **nunca**
  cachea `/api/`, `/mi/` ni `/c/`. Los JS/CSS van por red primero, así una
  actualización se ve al recargar.
- `public/js/pwa.js` — registra el service worker, expone `window.instalarApp()`
  y agrega el botón flotante en `/reservar`.
- Íconos: `public/icons/` (192, 512, maskable y apple-touch). Se regeneran con
  `scripts/generar-iconos.ps1`.
