# Traspaso: estado del proyecto y próximos pasos

Documento para retomar el trabajo desde otra PC o con otra sesión del agente.
Última actualización: 2026-12-01.

---

## 1. Dónde está cada cosa

| Cosa | Dónde |
|---|---|
| **Servidor de producción** | PC `DANIEL` (NetBird `100.92.85.105`), puerto **8100** |
| Base de producción | `C:\Users\danie\Documents\Salon\salonpro\data\salon.db` |
| URL pública | <https://salonpro.eu1.netbird.services> (servicio de NetBird, sin contraseña de proxy) |
| Repo en la PC de desarrollo | `C:\Users\Daniel2026\Downloads\App Salones belleza` |
| Repo en la PC servidor | `C:\Users\danie\Documents\Salon\salonpro` |
| Respaldo diario | `D:\SalonPro-Backups` (en la PC servidor) |
| Código en GitHub | `DaniP2021/salonpro`, rama `main` |

**El servidor real corre en la PC DANIEL.** La otra PC es para desarrollo: no levantar
otra instancia contra la misma base ni cambiar el servicio de NetBird.

---

## 2. Credenciales y datos operativos

- App: `admin@salon.local` / `SalonPro2026!`
- WhatsApp Cloud API: token en la variable de usuario **`WHATSAPP_TOKEN_SALON`** (en la PC servidor).
- WABA: `999860146509738`. Phone number ID: `1416990898170125`.
- Número público: **+54 9 11 3297-0544**.
- Webhook: `https://salonpro.eu1.netbird.services/api/whatsapp/webhook` → ver token en la base:
  `SELECT valor FROM ajustes WHERE clave = 'wa_verify_token'`.

---

## 3. Estado actual

| Tema | Estado |
|---|---|
| App real | Corriendo en 8100; local y público 200 |
| WhatsApp | Envío y recepción funcionando; **despachador encendido** |
| Plantillas Meta | `turno_confirmacion` y `mensaje_nuevo` mapeadas; 7 pendientes de aprobación |
| Consumo | Texto libre si el cliente escribió en 24 h; aviso de mensaje limitado solo fuera de ventana; aviso al profesional apagado; recordatorio 24 h apagado |
| Respaldo | Tarea diaria 21:00 a `D:\SalonPro-Backups` + copia al arrancar; conserva 14 |
| PWA | 3 íconos y páginas `/instalar/...`; alcances `/app/` y `/reservar` |
| Repo | Ambas PC en el mismo commit de `main` |

---

## 4. Pendientes, en orden

1. **Reinstalar la PWA en los teléfonos.**
   Desinstalar la app vieja e instalarla de nuevo desde:
   - `/instalar/administracion.html` (admin/recepción, ícono dorado)
   - `/instalar/profesional.html` (profesional, ícono verde)
   - `/reservar` (cliente, botón flotante; opcional)

   Sin esto, los links `/mi/<token>` siguen abriendo el panel de administración.

2. **NetBird “Connect at login”.**
   Abrir la app de NetBird → ajustes → activar conexión automática. Hoy, después de
   reiniciar, hay que conectar a mano o el dominio queda sin respuesta (timeout).

3. **Backfill de hilos. ✅ hecho** (`scripts/backfill-hilos.mjs`).
   Lleva los envíos de WhatsApp anteriores a la integración al hilo de Mensajes,
   con `wa_mensaje_id` para no duplicar. Es idempotente.

   ```powershell
   # primero en seco, para ver qué haría
   node scripts/backfill-hilos.mjs --simular
   # después aplica
   node scripts/backfill-hilos.mjs
   ```

   Correr en la **PC servidor**, con el servidor detenido.

4. **Unificar clientes duplicados. ✅ herramienta hecha** (`scripts/unificar-clientes.mjs`).
   Detecta fichas con el mismo teléfono escrito de distintas formas (con 0, sin 9,
   con espacios) y las fusiona en la que tiene más historia, pasándole turnos,
   ventas, correos y el hilo de mensajes.

   ```powershell
   node scripts/unificar-clientes.mjs --simular
   node scripts/unificar-clientes.mjs
   ```

   Correr en la **PC servidor**, con el servidor detenido. El teléfono de la ficha
   que queda conserva su formato; el envío lo normaliza igual.

5. **Plantillas de Meta.**
   Se mapean solas con la tarea diaria “SalonPro Plantillas Meta” (09:30) o a mano:
   `.\scripts\sincronizar-plantillas-meta.ps1`.

---

## 5. Comandos útiles

En la **PC servidor**:

```powershell
# Arrancar / cortar el servidor
powershell -NoProfile -ExecutionPolicy Bypass -File ".\scripts\servidor-real.ps1"
.\scripts\detener-demo.ps1 -Puerto 8100

# Respaldo manual
.\scripts\backup-base.ps1

# Mapear plantillas aprobadas de Meta
.\scripts\sincronizar-plantillas-meta.ps1
```

En la **PC de desarrollo**:

```bash
cd "/c/Users/Daniel2026/Downloads/App Salones belleza"
git pull origin main
```

---

## 6. Reglas para seguir desarrollando

1. Hacer los cambios en la PC de desarrollo, `git add/commit` y `git push`.
2. En la PC servidor: `git pull` y **reiniciar el servidor** para cargar el código.
3. No borrar `data\salon.db` de la PC de desarrollo: es la copia original de la migración.
4. La base viva es la de la PC servidor. Para probar cambios de datos, usar una copia.
5. No dejar dos servidores escuchando en 8100 ni cambiar el target del servicio de NetBird.

---

## 7. Advertencias

- Si el dominio da timeout: abrir la app de NetBird → **Connect** y verificar
  `ipconfig | findstr 100.`.
- **Ctrl + C** en la consola del servidor lo corta; la PWA queda en blanco hasta levantarlo.
- Al iniciar sesión en Windows, el servidor arranca solo (`SalonProReal`), pero
  NetBird no se conecta solo (pendiente 2).
- El token de WhatsApp vive en una variable de usuario: si se cambia de usuario de
  Windows, hay que volver a setearlo con `setx`.
