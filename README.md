<div align="center">

# 📋 Control Seguros Sociales

**Plataforma full-stack para el control mensual de liquidación de Seguros Sociales por convenios colectivos, trabajadoras y empresas.**

[![Next.js](https://img.shields.io/badge/Next.js-16.4-black?style=for-the-badge&logo=next.js)](https://nextjs.org/)
[![React](https://img.shields.io/badge/React-19.3-149ECA?style=for-the-badge&logo=react&logoColor=white)](https://react.dev/)
[![TypeScript](https://img.shields.io/badge/TypeScript-5.9-3178C6?style=for-the-badge&logo=typescript&logoColor=white)](https://www.typescriptlang.org/)
[![SQLite](https://img.shields.io/badge/SQLite-WAL-003B57?style=for-the-badge&logo=sqlite&logoColor=white)](https://www.sqlite.org/)
[![Docker](https://img.shields.io/badge/Docker-Ready-2496ED?style=for-the-badge&logo=docker&logoColor=white)](https://www.docker.com/)

🌐 **[Ver página del proyecto en GitHub Pages](https://wacko87.github.io/control-seguros-sociales/)**

</div>

---

## ✨ Características principales

- **📑 Checklists por Convenio Colectivo:** Controles personalizables por convenio (jornadas reales, plan de pensiones, RLC, RNT, etc.) con marcado individual, completo o por lotes.
- **👥 Reparto por Trabajadora y Supervisión:** Roles diferenciados (`admin`, `trabajadora`, `lector`) con KPIs de progreso en tiempo real, filtros por modalidad de pago (domiciliación o electrónico) y copia rápida de CCC.
- **🔄 Sincronización Multi-usuario (`ETag 304`):** Refresco automático cada 10 segundos con respuestas `304 Not Modified` de 0 bytes cuando no hay cambios, más bloqueo optimista en notas mensuales.
- **📊 Importación y Exportación Excel (`.xlsx`):** Alta masiva de empresas desde Excel/CSV con validación de *magic bytes* y exportación de informes mensuales con protección anti-inyección de fórmulas.
- **🔒 Cierre de Periodos y Auditoría:** Bloqueo de meses cerrados, historial de cambios por empresa y copias de seguridad cifradas en AES-256-GCM.
- **💬 Plantillas WhatsApp:** Avisos rápidos individuales o por difusión para solicitar jornadas reales o documentación pendiente.

---

## 🛠️ Stack tecnológico

| Capa | Tecnología |
| :--- | :--- |
| **Framework** | Next.js 16 (`standalone` + Turbopack) |
| **Frontend** | React 19, Tailwind CSS 3, Lucide Icons, `driver.js` |
| **Base de datos** | SQLite (`better-sqlite3` en modo WAL) |
| **Validación** | Zod |
| **Hojas de cálculo** | SheetJS (`xlsx` 0.20.3) |

---

## 🔐 Seguridad integrada

- **Sesiones firmadas con HMAC-SHA256** (`Web Crypto API`) en cookies `HttpOnly` y `SameSite=Lax` (con soporte `FORCE_HTTPS_COOKIE=1` para `Secure=true`).
- **Hashing seguro y revocación:** Contraseñas con PBKDF2-SHA512 (`210.000` iteraciones), comparación en tiempo constante (`crypto.timingSafeEqual`) y revocación instantánea mediante `token_version`.
- **Rate limiting persistente en SQLite:** Bloqueo por IP, por par IP/usuario y global por usuario, con soporte opcional para **Cloudflare Turnstile**.
- **Control de acceso estricto (RBAC):** Verificación de propiedad en empresas y controles mensuales para trabajadoras, modo solo lectura para `lector` y respaldos cifrados AES-256-GCM solo vía `POST`.
- **Cabeceras de seguridad HTTP:** `Content-Security-Policy` dinámica con *nonce* por petición (`'strict-dynamic'`), `Strict-Transport-Security`, `X-Frame-Options: SAMEORIGIN`, `X-Content-Type-Options: nosniff` y `Referrer-Policy`.

---

## 🚀 Puesta en marcha rápida (Local)

### 1. Requisitos previos
- Node.js 22+
- npm

### 2. Instalación y configuración
```bash
git clone https://github.com/Wacko87/control-seguros-sociales.git
cd control-seguros-sociales
npm install
cp .env.example .env
```

Edita `.env` y define un `AUTH_SECRET` seguro (mínimo 32 bytes):
```bash
openssl rand -hex 32
```

### 3. Arrancar en desarrollo
```bash
npm run dev
```
La aplicación estará disponible en `http://localhost:3000`. En el primer arranque sin usuarios se creará `admin` con `INITIAL_ADMIN_PASSWORD` (o una contraseña temporal impresa en la consola).

### 4. Compilación para producción
```bash
npx tsc --noEmit
npm run build
node .next/standalone/server.js
```

---

## 🐳 Despliegue con Docker

```bash
docker build -t control-seguros-sociales:latest .
docker run -d \
  --name control-seguros-sociales \
  -p 3000:3000 \
  -e NODE_ENV=production \
  -e AUTH_SECRET="$(openssl rand -hex 32)" \
  -e DB_PATH=/app/data/seguros.sqlite \
  -e FORCE_HTTPS_COOKIE=1 \
  -v $(pwd)/data:/app/data \
  --restart unless-stopped \
  control-seguros-sociales:latest
```

---

## 📁 Estructura del proyecto

```text
src/
├── app/
│   ├── api/
│   │   ├── audit/                # Auditoría, diagnósticos, backups cifrados y restauración
│   │   ├── auth/                 # Login, logout, sesión actual (/me)
│   │   ├── controles-mensuales/  # Marcado de controles, notas, cierre y exportación Excel
│   │   ├── convenios/            # CRUD de convenios y checklists
│   │   ├── empresas/             # CRUD de empresas e importación Excel/CSV
│   │   ├── health/               # Healthcheck SQLite para Docker
│   │   ├── users/                # Gestión de perfiles y roles
│   │   └── whatsapp/             # Configuración y plantillas de avisos
│   ├── ajustes/                  # Administración de usuarios, auditoría y backups
│   ├── convenios/                # Gestión de convenios colectivos
│   ├── empresas/                 # Directorio de empresas e importación masiva
│   ├── login/                    # Acceso seguro
│   └── page.tsx                  # Dashboard mensual en tiempo real
├── components/                   # Componentes UI, modales y tour guiado
├── lib/                          # SQLite WAL, auth, hashing, rate limit y validación Zod
└── proxy.ts                      # Control de sesión, métodos HTTP y CSP dinámica con nonce
```
