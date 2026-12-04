# ServiGastro — Plataforma Web Desacoplada para Restaurantes y Bares

**Desarrollado por KoreLabs S.A.S.**

ServiGastro digitaliza y unifica el flujo completo de atención gastronómica y control administrativo de **restaurantes, bares y gastrobares**: carta digital con 7 categorías y turnos organizados en vivo, cocina (KDS FIFO en tiempo real vía WebSockets), entrega en mesa por meseros, caja POS **exclusivamente en efectivo**, facturación POS térmica en PDF con envío automático al correo del cliente, control de inventario y panel gerencial con analítica financiera, múltiples sucursales y transferencia de titularidad del negocio.

---

## Enfoque y Modelo de Negocio

- **Licencia de Pago Único ($1,000 USD):** Adquisición del producto completo mediante un **único pago de $1,000 dólares estadounidenses (USD)**, sin suscripciones mensuales ni límites artificiales de pedidos, personal o sucursales.
- **Mantenimiento del Software:** Servicio adicional con costo estimado y cotizado por **KoreLabs S.A.S.** para soporte técnico continuo, actualizaciones, mantenimiento evolutivo, respaldos y acompañamiento operativo.
- **Desarrollo de Nuevas Funcionalidades a Medida:** Capacidad de diseñar e incorporar nuevos módulos, integraciones o personalizaciones propuestas por el cliente —antes o después de iniciar la operación del producto—, bajo cotización de **KoreLabs S.A.S.**

---

## Arquitectura Desacoplada (Monorepo npm workspaces)

El frontend y el backend están completamente separados para optimizar rendimiento, escalabilidad e independencia de despliegues en producción:

- **`apps/api/` — Backend NestJS sobre Express (`:4000`):**
  - `src/modules/auth/` — Autenticación con hashing `scrypt`, cookies firmadas `httpOnly` HMAC-SHA256, `SessionAuthGuard`, `RolesGuard` y contrato obligatorio de Términos y Condiciones.
  - `src/modules/menu/` — Catálogo cacheado de 7 categorías (`Entradas`, `Menú Infantil`, `Desayunos`, `Almuerzos`, `Comida`, `Bebidas`, `Licores`).
  - `src/modules/orders/` — Máquina de estados (`ORDER_STATE_MACHINE`) con control por rol y turnos secuenciales por ciclo mensual.
  - `src/modules/cashier/` — Caja POS estrictamente en dinero físico (turnos, movimientos, arqueo, cálculo de cambio y descuento automático de inventario).
  - `src/modules/invoices/` — Generación de tirillas POS térmicas en PDF (`pdf-lib`) y envío/reenvío al correo electrónico (`nodemailer` / bandeja local).
  - `src/modules/admin/` — Analítica financiera cacheada, gastos, inventario, CRUD de usuarios + **Transferencia de Super Admin**, sucursales y alianzas.
  - `src/realtime/` — Gateway **Socket.IO** (`@nestjs/websockets`) para sincronización instantánea entre Cliente, Cocina (KDS), Meseros, Caja y Admin.
  - `src/core/` — Configuración, Redis Cache (**Strategy + Proxy**), Mailer (**Strategy**), PDF, pools listos para **Supabase / PostgreSQL** y almacén local JSON (Repository Pattern).

- **`apps/web/` — Frontend SPA con Vite 6 + React 19 + shadcn/ui (`:5173` dev / `:3000` Nginx prod):**
  - Consume la API desacoplada vía cliente HTTP configurable (`VITE_API_URL` o proxy `/api`) con `credentials: "include"` y cliente **Socket.IO** (`src/lib/realtime.ts`).
  - Primitivas UI accesibles (`Radix UI` + `shadcn/ui` + `Tailwind CSS v4`) y fuentes locales (`@fontsource/inter`, `@fontsource/jetbrains-mono`).

- **`packages/shared/` — Contratos y Dominio Compartido (`@servigastro/shared`):**
  - Tipos TypeScript, esquemas de validación `Zod`, máquina de estados `ORDER_STATE_MACHINE`, formateadores (`COP`, `USD`, `America/Bogota`), licencia comercial de KoreLabs S.A.S. y Términos Legales.

---

## Stack Tecnológico

- **Backend:** NestJS 11 sobre Express (`@nestjs/platform-express`), TypeScript, `helmet`, `compression`, `cookie-parser`, `@nestjs/event-emitter`, Socket.IO, `zod`, `pdf-lib`, `nodemailer`.
- **Frontend:** Vite 6, React 19, React Router v7, TypeScript, Tailwind CSS v4, shadcn/ui (Radix UI + Lucide icons), `socket.io-client`.
- **Base de Datos y Caché:** Esquema multi-tenant con RLS listo para **Supabase / PostgreSQL 16** (`supabase/migrations/001_initial_schema.sql`), persistencia local inmediata en `.data/servigastro-db.json` y **Redis 7** (`ioredis`) con degradación controlada a caché TTL en memoria.
- **Contenedores:** Dockerfiles multi-stage independientes (`apps/api/Dockerfile` y `apps/web/Dockerfile` con Nginx) + `docker-compose.yml`.

---

## Inicio Rápido (Modo Local)

```bash
npm install
npm run dev
```

- **Frontend (Vite):** [http://localhost:5173](http://localhost:5173)
- **Backend API (NestJS + Express):** [http://localhost:4000/api/health](http://localhost:4000/api/health)

Si no configuras `.env`, el backend crea automáticamente una base local persistente en `.data/servigastro-db.json` con datos de demostración de **Brasa & Sazón Resto-Bar (Aguachica, Cesar)**.

### Cuentas de Demostración (Contraseña para todas: `123456`)

| Rol | Correo | Acceso Principal |
| --- | --- | --- |
| **Super Admin (Propietario)** | `superadmin@servigastro.co` | `/admin` (incluye Transferir Super Admin) |
| **Administrador** | `admin@servigastro.co` | `/admin`, `/cashier`, `/kitchen`, `/waiter` |
| **Caja** | `caja@servigastro.co` | `/cashier` (arqueo y cobro en efectivo) |
| **Cocinero** | `cocina@servigastro.co` | `/kitchen` (cola FIFO KDS en vivo) |
| **Mesero** | `mesero@servigastro.co` | `/waiter` (recogida y entrega a mesas) |
| **Cliente** | `cliente@servigastro.co` | `/menu` (carta 7 categorías, turnos y facturas) |

---

## Despliegue en Producción con Docker

```bash
cp .env.example .env
docker compose up -d --build
```

Levanta servicios independientes para **PostgreSQL 16**, **Redis 7**, **API NestJS + Express (`:4000`)** y **Frontend Vite + Nginx (`:3000`)**.
