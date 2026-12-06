# Control Seguros Sociales

Aplicación web para el control mensual de liquidación de Seguros Sociales por convenios colectivos, empresas y trabajadoras.

## Stack Tecnológico

- **Framework:** Next.js 16 (`standalone`) + React 19 + TypeScript
- **Estilos:** Tailwind CSS 3 + Lucide Icons
- **Base de datos:** SQLite (`better-sqlite3` en modo WAL)
- **Validación y Utilidades:** Zod, SheetJS (`xlsx`), `driver.js`

## Desarrollo Local

1. Instala dependencias:
   ```bash
   npm install
   ```
2. Copia el archivo de ejemplo y configura tus variables de entorno:
   ```bash
   cp .env.example .env
   ```
3. Inicia el servidor de desarrollo:
   ```bash
   npm run dev
   ```
4. Abre `http://localhost:3000`. En el primer arranque sin usuarios en la base de datos se creará el usuario `admin` con `INITIAL_ADMIN_PASSWORD` (o una contraseña aleatoria impresa en los logs).

## Despliegue con Docker

```bash
AUTH_SECRET=$(openssl rand -hex 32) docker compose up -d --build
```
