# ServiGastro — Plataforma Web Monolítica para Restaurantes y Bares

**Desarrollado por KoreLabs S.A.S.**

ServiGastro es un aplicativo web diseñado para digitalizar y unificar el flujo completo de atención gastronómica y control administrativo de **restaurantes, bares y gastrobares**: carta digital con 7 categorías y turnos organizados, cocina (KDS FIFO), entrega en mesa por meseros, caja POS **exclusivamente en efectivo**, facturación POS en PDF con envío automático al correo del cliente, control de inventario y panel gerencial con analítica financiera y transferencia de titularidad del negocio.

---

## Enfoque y Modelo de Negocio

ServiGastro está enfocado en comercios gastronómicos que requieren coordinar en tiempo real a clientes, cocina, meseros, caja física y administración desde una sola plataforma multi-tenant y multi-sucursal.

- **Licencia de Pago Único ($1,000 USD):** Adquisición del producto mediante un **único pago de $1,000 dólares estadounidenses (USD)** por el derecho de uso e implementación de la plataforma completa, sin cuotas recurrentes de suscripción.
- **Mantenimiento del Software:** Servicio adicional con costo estimado y cotizado por **KoreLabs S.A.S.** para soporte técnico continuo, actualizaciones, mantenimiento evolutivo, respaldos y acompañamiento operativo.
- **Desarrollo de Nuevas Funcionalidades a Medida:** Capacidad de diseñar e incorporar nuevas funcionalidades, módulos o personalizaciones propuestas por el cliente —tanto **antes** de iniciar la puesta en marcha como **después** de estar operando con el producto—, bajo estimación previa de **KoreLabs S.A.S.**

---

## Arquitectura y Patrones de Diseño

- **Arquitectura por Features (Vertical Slices)** bajo `src/features/`:
  - `auth/` — Autenticación, RBAC y contrato obligatorio de Términos y Condiciones (Ley 1581/2012, Ley 527/1999, Ley 1480/2011, Ley 23/1982).
  - `menu/` — Carta digital responsiva con barra de navegación de 7 categorías (`Entradas`, `Menú Infantil`, `Desayunos`, `Almuerzos`, `Comida`, `Bebidas`, `Licores`), carrito, turnos organizados y notificación de factura enviada al correo.
  - `orders/` — Máquina de estados del pedido y asignación secuencial de turnos por ciclo mensual.
  - `kitchen/` — Pantalla KDS para cocinero (cola FIFO, iniciar preparación y marcar como terminada).
  - `waiter/` — Tablero de meseros para recoger órdenes listas en cocina y marcarlas como entregadas en mesa.
  - `cashier/` — Caja POS en dinero físico (apertura/cierre/arqueo de turno, cobro en efectivo con cálculo de cambio, sin pagos en línea).
  - `invoices/` — Vista previa tipo tirilla POS, descarga en PDF (`pdf-lib`) y envío/recompartición a correo electrónico.
  - `subscriptions/` — Módulo técnico de parametrización de capacidades, cuotas operativas y alianzas comerciales en código (`src/features/subscriptions/plans.ts`).
  - `admin/` — Panel de administración (KPIs de ventas, promedios mensuales de ventas y gastos, CRUD de usuarios + **Transferencia de Super Admin** por venta del negocio, inventario, sucursales y configuración).

- **Patrones de Diseño Aplicados**:
  1. **Strategy Pattern**: Parametrización de capacidades (`src/features/subscriptions/plans.ts`), estrategias de caché (`Redis` vs `MemoryFallback` en `src/core/cache/redis-cache.ts`) y estrategias de correo (`SMTP` vs `LocalOutbox` en `src/core/mail/mailer.ts`).
  2. **State Pattern**: Ciclo de vida estricto de órdenes con control por rol (`src/features/orders/order-state.ts`).
  3. **Observer Pattern**: Bus de eventos de dominio (`src/core/patterns/event-bus.ts`) que dispara invalidación de caché Redis y auditoría sin acoplar módulos.
  4. **Repository + Singleton Pattern**: Capa de persistencia (`src/core/db/store.ts`, `pg-pool.ts`, `supabase.ts`).
  5. **Adapter Pattern**: Integración desacoplada con Medusa.js (`src/core/commerce/medusa-adapter.ts`) usando `@medusajs/js-sdk`.

---

## Stack Tecnológico

- **Frontend / Monolito**: Next.js 15 (App Router), React 19, TypeScript, Tailwind CSS v4, shadcn/ui (Radix UI + Lucide icons).
- **Base de Datos**: PostgreSQL 16 + Supabase (`supabase/migrations/001_initial_schema.sql`) con modelo relacional multi-tenant (RLS) + columnas `JSONB` no relacionales para metadatos, historial de estados y payloads DIAN.
- **Caché**: Redis (`ioredis`) con degradación controlada a caché TTL en memoria si `REDIS_URL` no está configurado.
- **Comercio**: Adaptador compatible con Medusa.js (`@medusajs/js-sdk`).
- **Facturación POS y Correo**: Generación de PDF térmico POS (`pdf-lib`) + envío SMTP (`nodemailer`) con bandeja de salida local para pruebas sin credenciales.
- **Contenedores**: `Dockerfile` multi-stage + `docker-compose.yml` (Next.js + PostgreSQL 16 + Redis 7 + perfil opcional `medusa`).

---

## Inicio Rápido (Modo Local Inmediato)

```bash
cd servigastro
npm install
npm run dev
```

Abre [http://localhost:3000](http://localhost:3000). Si no configuras `.env`, el sistema crea automáticamente una base local persistente en `.data/servigastro-db.json` con datos de demostración de **Brasa & Sazón Resto-Bar (Aguachica, Cesar)**.

### Cuentas de Demostración (Contraseña para todas: `123456`)

| Rol | Correo | Acceso Principal |
| --- | --- | --- |
| **Super Admin (Propietario)** | `superadmin@servigastro.co` | `/admin` (incluye Transferir Super Admin) |
| **Administrador** | `admin@servigastro.co` | `/admin`, `/cashier`, `/kitchen`, `/waiter` |
| **Caja** | `caja@servigastro.co` | `/cashier` (arqueo y cobro en efectivo) |
| **Cocinero** | `cocina@servigastro.co` | `/kitchen` (cola FIFO de comandas) |
| **Mesero** | `mesero@servigastro.co` | `/waiter` (recogida y entrega a mesas) |
| **Cliente** | `cliente@servigastro.co` | `/menu` (carta 7 categorías, turnos y facturas) |

---

## Despliegue con Docker (PostgreSQL + Redis + App)

```bash
cp .env.example .env
docker compose up --build
```

Para levantar además el perfil opcional de Medusa.js:

```bash
docker compose --profile medusa up --build
```
