# DEPLOY.md — Guía de Despliegue: pos-v2

> **LEER ANTES DE HACER CUALQUIER COSA EN EL SERVIDOR.**
> Este documento es la única fuente de verdad para desplegar esta app.
> Seguirlo protege las otras apps que conviven en el VPS.

## Repositorio GitHub

**El repositorio YA EXISTE. No crear uno nuevo.**

```
https://github.com/cahdz41/pos-tienda
```

- Rama principal: `main`
- Para clonar en el VPS: `git clone https://github.com/cahdz41/pos-tienda.git pos-v2`
- Para clonar en una PC nueva: `git clone https://github.com/cahdz41/pos-tienda.git`
- Para sincronizar desde cualquier PC ya clonada: `git pull origin main`

---

## Índice

1. [Mapa del servidor](#mapa-del-servidor)
2. [Prerequisitos](#prerequisitos)
3. [Primera vez: Setup inicial en el VPS](#primera-vez-setup-inicial-en-el-vps)
4. [Deploy regular desde cualquier PC](#deploy-regular-desde-cualquier-pc)
5. [Variables de entorno](#variables-de-entorno)
6. [Nginx — configuración](#nginx--configuración)
7. [Comandos útiles](#comandos-útiles)
8. [Rollback](#rollback)
9. [Reglas de oro](#reglas-de-oro)

---

## Mapa del servidor

**VPS:** Hostinger KVM2  
**Acceso:** Terminal en hPanel de Hostinger  
**Dominio principal:** `chocholand.cloud`  
**Dominio legacy (aún activo):** `pos-storeonline.duckdns.org`

### Flujo de tráfico real (cómo llega una petición a la app)

```
Navegador
    │
    ▼ puerto 443 (HTTPS)
Traefik  [Docker: n8n-traefik-1]
    │  lee: /docker/n8n/traefik-dynamic/pos.yml
    │  regla: Host = chocholand.cloud || pos-storeonline.duckdns.org
    ▼
172.17.0.1:3000  (IP del host desde Docker)
    │
    ▼
Nginx  [puerto 8082]  ← /etc/nginx/sites-enabled/pos-v2
    │  proxy_pass → localhost:3000
    ▼
Next.js app  [PM2: pos-v2, puerto 3000]
```

> `172.17.0.1` es la IP del host vista desde los contenedores Docker (bridge gateway). No cambiar.

### Servicios que NO debes tocar

| Servicio | Cómo corre | Ubicación | Advertencia |
|---|---|---|---|
| n8n | Docker (`n8n-n8n-1`) | — | NUNCA `docker stop n8n-n8n-1` |
| Traefik | Docker (`n8n-traefik-1`) | — | Maneja TODO el tráfico 80/443 |
| OpenClaw bot | Docker (`openclaw-gateway`) | — | Puerto 6151 |
| Dashboard Gym | Docker (`dashboard_gym-gym-dashboard-1`) | `/root/Dashboard_Gym` | — |
| Chocholand | Docker (`dashboard-chocholand-chocholand-1`) | — | Puerto 5000 interno |
| bot-gym (WhatsApp) | PM2 id `0` (`bot-gym`) | `/root/Dashboard_Gym` | Puerto 3001 — **MUY SENSIBLE** |

### Este servicio

| Servicio | Cómo corre | Puerto | Archivos clave |
|---|---|---|---|
| pos-v2 | PM2 (`pos-v2`) | **3000** | `/var/www/pos-v2` |

### Puertos reservados (NO USAR)

- `80`, `443` — Traefik (Docker)
- `3001` — bot-gym (WhatsApp — **no tocar bajo ninguna circunstancia**)
- `3003` — fue el viejo pos-tienda (ya eliminado, no reutilizar)
- `5678` — n8n (interno Docker)
- `6151` — OpenClaw
- `8080` — Nginx (gym-dashboard + chocholand)
- `8082` — Nginx (pos-v2)

---

## Prerequisitos

### En el VPS (verificar una vez)

```bash
# Node.js >= 18
node -v

# npm
npm -v

# PM2 global
pm2 -v

# Carpeta de logs de PM2
mkdir -p /var/log/pm2
```

### En tu PC (cualquiera de las dos)

- Git instalado y configurado con acceso al repositorio
- Acceso SSH al VPS o acceso a la terminal de hPanel

---

## Primera vez: Setup inicial en el VPS

Ejecutar **solo la primera vez**. Si el servicio ya existe, ir a [Deploy regular](#deploy-regular-desde-cualquier-pc).

### 1. Clonar el repositorio

```bash
cd /var/www
git clone https://github.com/cahdz41/pos-tienda.git pos-v2
cd pos-v2
```

> Repositorio: `https://github.com/cahdz41/pos-tienda`

### 2. Crear el archivo de variables de entorno

```bash
nano /var/www/pos-v2/.env.production
```

Pegar el contenido (ver sección [Variables de entorno](#variables-de-entorno)) y guardar con `Ctrl+O`, `Enter`, `Ctrl+X`.

### 3. Instalar dependencias y compilar

```bash
cd /var/www/pos-v2
npm install
npm run build
```

> El build puede tardar 2-3 minutos. Esperar a que termine sin errores.

### 4. Registrar en PM2

```bash
cd /var/www/pos-v2
pm2 start ecosystem.config.js --env production
pm2 save
pm2 startup  # Seguir las instrucciones que imprima (solo la primera vez)
```

### 5. Verificar que levantó

```bash
pm2 list
# Debe aparecer "pos-v2" con status "online" y 0 reinicios
```

```bash
curl http://localhost:3000
# Debe responder HTML
```

### 6. Crear el bloque Nginx

```bash
nano /etc/nginx/sites-enabled/pos-v2
```

Pegar exactamente este contenido:

```nginx
server {
    listen 8082;
    server_name pos-storeonline.duckdns.org chocholand.cloud www.chocholand.cloud;

    location / {
        proxy_pass http://localhost:3000;
        proxy_http_version 1.1;
        proxy_set_header Upgrade $http_upgrade;
        proxy_set_header Connection 'upgrade';
        proxy_set_header Host $host;
        proxy_set_header X-Real-IP $remote_addr;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto $scheme;
        proxy_cache_bypass $http_upgrade;
    }
}
```

### 7. Validar y recargar Nginx

```bash
nginx -t
# Debe decir: syntax is ok / test is successful

nginx -s reload
```

---

## Deploy regular desde cualquier PC

Este es el proceso cada vez que quieras actualizar la app en producción.

### Desde tu PC (cualquiera de las dos)

```bash
# 1. Asegúrate de estar en la rama main y sin cambios pendientes
git status
git checkout main
git push origin main
```

### Desde la terminal del VPS (hPanel)

```bash
# 2. Ir a la carpeta
cd /var/www/pos-v2

# 3. Traer los últimos cambios
git pull origin main

# 4. Instalar dependencias nuevas (si cambiaron)
npm install

# 5. Compilar
npm run build

# 6. Reiniciar el proceso (zero-downtime reload)
pm2 reload pos-v2

# 7. Verificar que quedó bien
pm2 list
```

### Checklist de verificación post-deploy

- [ ] `pm2 list` muestra `pos-v2` en `online` con pocos reinicios
- [ ] `curl http://localhost:3000` responde HTML
- [ ] El dominio `https://chocholand.cloud` carga correctamente en el navegador
- [ ] Los otros servicios siguen funcionando (`docker ps` muestra todos `Up`)

---

## Variables de entorno

Las variables de entorno **nunca se suben a Git** (están en `.gitignore`).  
Deben crearse manualmente en el VPS la primera vez y actualizarse si cambian.

**Archivo en el VPS:** `/var/www/pos-v2/.env.production`

```env
NEXT_PUBLIC_SUPABASE_URL=https://isbsckatvtangowdvjdl.supabase.co
NEXT_PUBLIC_SUPABASE_ANON_KEY=<tu_anon_key>
SUPABASE_SERVICE_ROLE_KEY=<tu_service_role_key>
RESEND_API_KEY=<tu_resend_key>
NEXT_PUBLIC_STORE_WHATSAPP=524427086715
CLOUDINARY_CLOUD_NAME=do90m24xe
CLOUDINARY_API_KEY=<tu_cloudinary_key>
CLOUDINARY_API_SECRET=<tu_cloudinary_secret>

# ── Asistente IA ─────────────────────────────────────────────────────────────
GEMINI_API_KEY=<tu_gemini_key>
TELEGRAM_BOT_TOKEN=<tu_telegram_bot_token>
TELEGRAM_ADMIN_CHAT_ID=<tu_telegram_chat_id>

# ── Envíos a todo México (catálogo de TSN) ───────────────────────────────────
TSN_API_URL=https://sistemadeinventariomayoristas.vercel.app/api/v1
TSN_API_KEY=<llave del socio Chocholand en TSN: /admin/socios → Llaves de API>
NEXT_PUBLIC_ENVIO_NACIONAL=1

# ── Pago en línea de pedidos nacionales (Mercado Pago, Checkout Pro) ─────────
# Access Token de PRODUCCIÓN (empieza con APP_USR-): mercadopago.com.mx/developers → Tus integraciones
# → tu aplicación → Credenciales de producción. Sin esta variable solo se ofrece pagar por WhatsApp.
MP_ACCESS_TOKEN=<access token de producción de Mercado Pago>

# ── Medición de ventas (opcionales; solo cargan en /tienda, nunca en el POS) ─
# Google Analytics 4: ID de medición (empieza con G-). Píxel de Meta: número del píxel.
NEXT_PUBLIC_GA_ID=<G-XXXXXXXXXX>   # opcional: sin ella se usa el de la tienda, G-6YLZM3188K
NEXT_PUBLIC_META_PIXEL_ID=<número del píxel de Meta>   # opcional: sin ella se usa el de la tienda, 3678783452285798
```

> Medición: `NEXT_PUBLIC_GA_ID` y `NEXT_PUBLIC_META_PIXEL_ID` se meten al compilar (`npm run build` y
> `pm2 reload pos-v2`). Sin ellas no se carga nada. Eventos que se mandan: ver producto, agregar al
> carrito, iniciar pedido y compra pagada (una vez por pedido). Nunca se mandan nombre, teléfono,
> correo ni dirección del cliente.

> Google Shopping gratis: la lista de productos está en `https://chocholand.cloud/feeds/google-shopping.xml`
> (se actualiza sola con el catálogo de TSN). En Google Merchant Center → Productos → Fuentes de datos →
> "Agregar productos desde un archivo" → "Ingresar un vínculo", con ese vínculo y descarga diaria.
> Nunca incluye CBD, Delta 8, fármacos ni productos sin foto. Las páginas por categoría viven en
> `/tienda/nacional/c/<categoria>` y ya están en el sitemap.

> Mercado Pago: antes de poner la llave, corre `sql/pedidos_nacionales_mercadopago.sql` en Supabase.
> El aviso de pago llega a `https://chocholand.cloud/api/store/nacional/pago/aviso` (va en cada cobro,
> no hay que configurarlo en el panel). Un pago aprobado deja el pedido en "Pagado (falta enviar a TSN)"
> y avisa por Telegram; el dueño lo revisa y lo manda a TSN. Después de agregar la llave: `npm run build`
> y `pm2 reload pos-v2` (los textos de la tienda dicen "paga en línea" solo si la llave existe al compilar).

> Flujo con TSN (cotización, comprobante, guías): corre `sql/pedidos_nacionales_tsn_flujo.sql` y
> `sql/pedidos_nacionales_comprobante_nota.sql` en
> Supabase (crea el bucket privado `comprobantes-nacionales`). En el panel de TSN (Admin → Socios →
> Llaves de API → "Aviso de cambios") va `https://chocholand.cloud/api/store/nacional/tsn/aviso`:
> TSN avisa ahí cada cambio y el POS vuelve a consultar el pedido con `TSN_API_KEY`.

> `NEXT_PUBLIC_ENVIO_NACIONAL` se mete al compilar: después de cambiarla hay que correr
> `npm run build` y `pm2 reload pos-v2` (no basta con reiniciar).
> La llave de TSN solo funciona mientras la membresía del socio Chocholand esté vigente.

> Los valores reales están en `.env.local` de tu PC (nunca se commitean).  
> Si cambias alguna variable, debes hacer `pm2 restart pos-v2` después de editar el archivo.

### Webhook de Telegram (registrar una sola vez en producción)

Después de hacer el primer deploy con el asistente IA, ejecutar en el VPS:

```bash
curl -X POST "https://api.telegram.org/bot<TELEGRAM_BOT_TOKEN>/setWebhook" \
  -d '{"url": "https://chocholand.cloud/api/telegram/webhook"}'
```

Respuesta esperada: `{"ok":true,"result":true}`. Solo se necesita hacer esto una vez.

---

## Nginx — configuración

El archivo de configuración de Nginx para esta app es:

```
/etc/nginx/sites-enabled/pos-v2
```

**No modificar** `/etc/nginx/sites-enabled/mis_proyectos` — contiene la configuración de gym-dashboard y chocholand.

Después de cualquier cambio en Nginx:

```bash
nginx -t && nginx -s reload
```

**Nunca usar** `nginx -s stop` o `systemctl stop nginx` — afecta a gym-dashboard y chocholand.

---

## Traefik — configuración de rutas

Traefik es el punto de entrada de todo el tráfico HTTPS. Su configuración dinámica vive en:

```
/docker/n8n/traefik-dynamic/
├── pos.yml       ← ruta de pos-storeonline (ESTA app)
└── whatsapp.yml  ← ruta del bot de WhatsApp — NO TOCAR
```

Traefik detecta cambios en estos archivos automáticamente (`--providers.file.watch=true`).  
**No es necesario reiniciar Traefik** — el cambio aplica solo al guardar.

### pos.yml — contenido actual

```yaml
http:
  routers:
    pos-router:
      rule: "Host(`pos-storeonline.duckdns.org`) || Host(`chocholand.cloud`) || Host(`www.chocholand.cloud`)"
      entrypoints:
        - websecure
      tls:
        certresolver: mytlschallenge
      service: pos-service

  services:
    pos-service:
      loadBalancer:
        servers:
          - url: "http://172.17.0.1:3000"
```

> Si alguna vez cambias el puerto de la app, este es el único lugar donde actualizarlo.  
> `172.17.0.1` es la IP fija del host desde Docker — no cambiar.

### whatsapp.yml — NO MODIFICAR

Este archivo controla el bot de WhatsApp del gimnasio. Es crítico y no tiene relación con pos-v2.  
Ubicación: `/docker/n8n/traefik-dynamic/whatsapp.yml` — solo leer, nunca editar.

---

## Comandos útiles

```bash
# Ver estado de todos los procesos
pm2 list

# Ver logs en tiempo real
pm2 logs pos-v2

# Ver logs de errores
pm2 logs pos-v2 --err

# Reiniciar sin downtime
pm2 reload pos-v2

# Reinicio forzado (solo si reload falla)
pm2 restart pos-v2

# Ver estado de Docker (las otras apps)
docker ps

# Ver uso de puertos
ss -tlnp | grep LISTEN
```

---

## Rollback

Si el deploy rompió algo y necesitas volver a la versión anterior:

```bash
cd /var/www/pos-v2

# Ver los commits disponibles
git log --oneline -10

# Volver al commit anterior (reemplaza HASH con el id del commit)
git checkout HASH

# Reconstruir con esa versión
npm install
npm run build
pm2 reload pos-v2
```

Para volver a la versión más reciente después:

```bash
git checkout main
git pull origin main
npm run build
pm2 reload pos-v2
```

---

## Reglas de oro

1. **Nunca borrar ni modificar** `/etc/nginx/sites-enabled/mis_proyectos`
2. **Nunca detener Docker** — n8n, traefik, openclaw, gym-dashboard y chocholand viven ahí
3. **Nunca tocar el puerto 3001 ni `/docker/n8n/traefik-dynamic/whatsapp.yml`** — es el bot de WhatsApp del gimnasio, crítico
4. **Siempre correr `nginx -t` antes de `nginx -s reload`** — si hay error de sintaxis, no recargar
5. **Siempre correr `pm2 save` después de agregar o quitar procesos** — para que PM2 recuerde el estado al reiniciar el servidor
6. **Las variables de entorno nunca van a Git** — crearlas o editarlas directamente en el VPS en `.env.production`
7. **Verificar `pm2 list` y `docker ps` después de cada deploy** — confirmar que todo sigue `online`/`Up`
8. **Usar `pm2 reload` (no `restart`)** para deploys en caliente sin interrumpir sesiones activas
9. **Si la app carga en `:8082` pero no en el dominio** — revisar `/docker/n8n/traefik-dynamic/pos.yml` y verificar que el puerto sea `3000`
10. **Nunca reutilizar el puerto 3003** — era el viejo pos-tienda, puede causar confusión
