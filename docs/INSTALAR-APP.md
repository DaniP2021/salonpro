# Instalar la app en el celular o la PC

La app se instala como PWA: queda un ícono en la pantalla de inicio o en el
escritorio y abre a pantalla completa. **Cada rol tiene su propio ícono**, así
se distinguen a simple vista.

Requisito: entrar por **HTTPS**:

- Personal: <https://salonpro.eu1.netbird.services>
- Reservas (clientes): <https://salonpro.eu1.netbird.services/reservar>

---

## Íconos por rol

| Rol | Ícono | Color | Dónde se instala |
|---|---|---|---|
| Administración / recepción | tijera | dorado | <https://salonpro.eu1.netbird.services/instalar/administracion.html> |
| Profesional | persona | verde | <https://salonpro.eu1.netbird.services/instalar/profesional.html> |
| Cliente (reservas) | calendario | rosado | <https://salonpro.eu1.netbird.services/instalar/cliente.html> |

Cada página tiene el botón **⤓ Instalar app** y su propio manifiesto, así el
celular/PC crea **tres aplicaciones distintas** con nombres distintos
(`SalonPro`, `SalonPro Pro`, `Reservar`).

## Personal

1. Iniciar sesión en la app.
2. Menú lateral → **⤓ Instalar app** (abre la página del rol que corresponde).
3. Tocar **Instalar app**.
   - **Android / Chrome / Edge:** cartel del sistema → *Instalar*.
   - **iPhone / Safari:** *Compartir* → *Añadir a pantalla de inicio*.
   - **PC:** acceso en el escritorio y en Inicio.

## Profesionales

Misma app, mismo login; el ícono es el verde. El botón del menú los lleva
directo a la página de profesional. Cuando su módulo esté operativo, instalan
igual y entran con su usuario.

## Clientes

1. Abrir <https://salonpro.eu1.netbird.services/reservar> (o la página
   `/instalar/cliente.html`).
2. Tocar **⤓ Instalar app** (o el botón flotante de la página de reserva).
3. Confirmar. Queda el ícono **Reservar**.

Es opcional: quien no lo instala reserva igual desde el navegador. La
instalación es su consentimiento explícito.

---

## Detalles técnicos

- `public/manifest.webmanifest` — administración (`id: /`, `start_url: /#/hoy`).
- `public/profesional.webmanifest` — profesional (`id: /profesional`).
- `public/reservar.webmanifest` — clientes (`id: /reservar`, `start_url: /reservar`).
- `public/sw.js` — service worker compartido: guarda el shell y los estáticos;
  **nunca** cachea `/api/`, `/mi/` ni `/c/`. JS/CSS van por red primero.
- `public/js/pwa.js` — registra el SW, expone `window.instalarApp()` y conecta
  los botones `data-instalar`.
- `public/instalar/` — una página por rol, con su manifiesto e ícono.
- Íconos: `public/icons/icon-{administracion,profesional,cliente}-{192,512}.png`
  y `apple-touch-*`. Se regeneran con `scripts/generar-iconos.ps1`.
