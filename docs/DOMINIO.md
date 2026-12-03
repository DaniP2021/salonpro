# Dominio propio y publicación con Cloudflare

Estado al 2026-12-03. Reemplaza al túnel de NetBird para el acceso público de la app.
NetBird queda solo para el escritorio remoto.

---

## 1. Datos del dominio

| Cosa | Valor |
|---|---|
| Dominio | `pra-xis.com.ar` |
| Registrador | nic.ar (pago en pesos) |
| Estado | **Pago en acreditación** — hasta 72 h desde el 2026-12-03 |
| Nameserver 1 | `collins.ns.cloudflare.com` |
| Nameserver 2 | `eugene.ns.cloudflare.com` |
| Cuenta Cloudflare | `Sgc_2026@outlook...` (Default account) |

Los nameservers también están en `Escritorio\Cloudflare\cloudflare.txt`.

---

## 2. Estructura elegida

Un dominio, un subdominio por proyecto. **Un solo nivel**, porque el certificado
gratuito de Cloudflare no cubre niveles anidados (`www.proyecto.dominio` pediría
Advanced Certificate Manager, que es pago).

```
pra-xis.com.ar              → portfolio / presentación
├── salonpro.pra-xis.com.ar → SalonPro (túnel a la PC del salón)
├── viandas.pra-xis.com.ar  → proyecto de viandas
└── sgc.pra-xis.com.ar      → SGC
```

Dentro de `salonpro.pra-xis.com.ar` vive todo:

```
/                                panel de administración
/reservar                        reserva pública
/mi/<token>                      portal de cada clienta
/instalar/administracion.html    instalación de la PWA
/api/whatsapp/webhook            webhook de Meta
```

---

## 3. El túnel ya está hecho

| Cosa | Valor |
|---|---|
| Nombre | `salonpro` |
| Tunnel ID | `e9e3c2dc-0dc2-4c27-ad50-f95ffe522ccb` |
| Estado | Healthy, 1 réplica conectada |
| Servicio instalado | Servicio de Windows `Cloudflared` (arranca solo) |
| Origen | PC del salón, `http://localhost:8100` |
| Rutas | **0** — falta crearlas cuando el dominio esté activo |

> **Token del túnel expuesto:** el token se pegó en un chat el 2026-12-03. Conviene
> rotarlo desde el panel (*Rotate token*) y reinstalar el servicio cuando esté todo
> andando:
> `cloudflared.exe service install <token nuevo>`

---

## 4. Pasos pendientes, en orden

**1. Esperar la acreditación del pago** en nic.ar (hasta 72 h).

**2. Delegar los nameservers en nic.ar**

Entrar al dominio → sección de DNS / delegación de servidores → reemplazar lo que
haya por los dos de Cloudflare → guardar.

**3. Esperar que Cloudflare active el dominio**

Llega un mail: *"pra-xis.com.ar is now active"*. De minutos a unas horas.

**4. Crear la ruta pública**

```
Networking → Tunnels → salonpro → Add route → Published application
  Subdomain:  salonpro
  Domain:     pra-xis.com.ar
  Path:       (vacío)
  Service:    http://localhost:8100
```

**5. Actualizar la dirección en la app** (Ajustes → Dirección pública):

```
https://salonpro.pra-xis.com.ar
```

**6. Actualizar el webhook en Meta** (Casos de uso → Paso 2 → Configurar webhooks):

```
https://salonpro.pra-xis.com.ar/api/whatsapp/webhook
```

Token de verificación: el que está en la base,
`SELECT valor FROM ajustes WHERE clave = 'wa_verify_token'`.

> **Orden importante:** primero el dominio responde, después se cambia Meta. Si se
> cambia antes, los mensajes de los clientes dejan de entrar a la app.

**7. Recién entonces, retirar el servicio de NetBird para lo público**

El servicio `salonpro` del panel de NetBird se puede borrar. NetBird sigue
instalado en la PC: es lo que sostiene el escritorio remoto.

---

## 5. Cómo verificar

```powershell
Resolve-DnsName salonpro.pra-xis.com.ar -Type A
```

Y desde un navegador:

```
https://salonpro.pra-xis.com.ar/            → panel
https://salonpro.pra-xis.com.ar/reservar    → reserva pública
```

## 6. Por qué vale la pena

| | NetBird | Cloudflare |
|---|---|---|
| Costo | $0 | $0 (más el dominio, anual) |
| Latencia medida | 4 a 6 segundos | menos de 1 segundo |
| Dirección | `salonpro.eu1.netbird.services` | `salonpro.pra-xis.com.ar` |
