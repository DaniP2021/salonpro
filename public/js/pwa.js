// Instalación de la app (PWA).
//
// - Registra el service worker para que el navegador ofrezca "Instalar".
// - Expone window.instalarApp() para los botones de la interfaz.
// - En la página de reserva agrega un botón flotante para el cliente.
//
// iOS no dispara beforeinstallprompt: ahí se muestran los pasos manuales.

(() => {
  let eventoInstalar = null;

  window.addEventListener('beforeinstallprompt', (evento) => {
    evento.preventDefault();
    eventoInstalar = evento;
    document.dispatchEvent(new CustomEvent('pwa-instalable'));
  });

  window.addEventListener('appinstalled', () => {
    eventoInstalar = null;
  });

  function esIOS() {
    return /iphone|ipad|ipod/i.test(navigator.userAgent)
      || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  }

  async function instalar() {
    if (eventoInstalar) {
      eventoInstalar.prompt();
      try {
        const eleccion = await eventoInstalar.userChoice;
        eventoInstalar = null;
        return eleccion?.outcome || 'dismissed';
      } catch {
        eventoInstalar = null;
        return 'dismissed';
      }
    }
    if (esIOS()) {
      window.alert('Para instalar en iPhone:\n\n1. Tocá el botón Compartir (el cuadrado con la flecha).\n2. Elegí "Añadir a pantalla de inicio".\n3. Confirmá con "Añadir".');
    } else {
      window.alert('Para instalar:\n\n1. Abrí el menú del navegador (⋮ o ≡).\n2. Elegí "Instalar aplicación" o "Agregar a la pantalla principal".\n3. Confirmá.');
    }
    return 'manual';
  }

  window.instalarApp = instalar;
  window.appInstalable = () => Boolean(eventoInstalar) || esIOS();

  // Botones marcados con data-instalar (páginas /instalar/...).
  document.addEventListener('DOMContentLoaded', () => {
    document.querySelectorAll('[data-instalar]').forEach((boton) => {
      if (window.matchMedia?.('(display-mode: standalone)')?.matches) {
        boton.textContent = '✓ App instalada';
        boton.disabled = true;
        return;
      }
      boton.addEventListener('click', async () => {
        boton.disabled = true;
        const resultado = await instalar();
        if (resultado === 'accepted') {
          boton.textContent = '✓ Instalada';
        } else {
          boton.disabled = false;
        }
      });
    });
  });

  if ('serviceWorker' in navigator) {
    window.addEventListener('load', () => {
      navigator.serviceWorker.register('/sw.js').catch(() => { /* sin SW igual funciona */ });
    });
  }

  // Botón flotante solo en la página pública de reserva.
  if (location.pathname === '/reservar') {
    const enApp = window.matchMedia?.('(display-mode: standalone)')?.matches;
    if (!enApp) {
      const boton = document.createElement('button');
      boton.type = 'button';
      boton.textContent = '⤓ Instalar app';
      boton.setAttribute('aria-label', 'Instalar la app de reservas');
      boton.style.cssText = [
        'position:fixed', 'right:14px', 'bottom:14px', 'z-index:999',
        'border:1px solid #c9a96b', 'background:#141110', 'color:#f6e7c4',
        'border-radius:999px', 'padding:9px 14px', 'font:600 12px ui-sans-serif,system-ui',
        'box-shadow:0 8px 22px rgba(0,0,0,.45)', 'cursor:pointer',
      ].join(';');
      boton.addEventListener('click', instalar);
      document.body.appendChild(boton);
    }
  }
})();
