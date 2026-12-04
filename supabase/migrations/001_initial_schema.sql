-- ============================================================================
-- ServiGastro SaaS - Migración Inicial Multi-Tenant (PostgreSQL 16 + Supabase)
-- Desarrollado por JKA Devs S.A.S. (Aguachica, Cesar, Colombia)
-- ============================================================================
-- Características clave:
--   * Aislamiento multi-tenant por tenant_id + Row Level Security (RLS)
--   * 7 categorías exactas de carta digital + precios enteros en COP
--   * Pagos estrictamente en efectivo (payment_method = 'cash')
--   * Secuenciación atómica de turnos por restaurante y ciclo mensual (YYYY-MM)
--   * Índices B-Tree, parciales y GIN (JSONB) para alto rendimiento
-- ============================================================================

BEGIN;

-- Extensiones requeridas (compatibles con PostgreSQL 16 puro y Supabase)
CREATE EXTENSION IF NOT EXISTS "pgcrypto";

-- ============================================================================
-- 1. FUNCIÓN GENÉRICA PARA TIMESTAMPS updated_at
-- ============================================================================
CREATE OR REPLACE FUNCTION public.set_updated_at()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
BEGIN
  NEW.updated_at = NOW();
  RETURN NEW;
END;
$$;

-- ============================================================================
-- 2. TABLAS RELACIONALES PRINCIPALES
-- ============================================================================

-- 2.1 Tenants (Restaurantes / Bares suscritos)
CREATE TABLE IF NOT EXISTS public.tenants (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name TEXT NOT NULL,
  nit TEXT NOT NULL UNIQUE,
  address TEXT NOT NULL,
  city TEXT NOT NULL DEFAULT 'Aguachica, Cesar',
  phone TEXT NOT NULL,
  email TEXT NOT NULL,
  dian_resolution TEXT NOT NULL,
  invoice_prefix TEXT NOT NULL DEFAULT 'POS',
  plan_id TEXT NOT NULL DEFAULT 'freemium'
    CHECK (plan_id IN ('freemium', 'basico', 'pro', 'premium')),
  billing_cycle_month TEXT NOT NULL DEFAULT TO_CHAR(NOW() AT TIME ZONE 'America/Bogota', 'YYYY-MM')
    CHECK (billing_cycle_month ~ '^\d{4}-(0[1-9]|1[0-2])$'),
  monthly_order_sequence INTEGER NOT NULL DEFAULT 0
    CHECK (monthly_order_sequence >= 0),
  settings JSONB NOT NULL DEFAULT '{
    "currency": "COP",
    "timezone": "America/Bogota",
    "taxRate": 0.08,
    "cashOnly": true,
    "showSponsorBanners": true
  }'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

DROP TRIGGER IF EXISTS trg_tenants_updated_at ON public.tenants;
CREATE TRIGGER trg_tenants_updated_at
  BEFORE UPDATE ON public.tenants
  FOR EACH ROW
  EXECUTE FUNCTION public.set_updated_at();

-- 2.2 Branches (Sucursales por restaurante)
CREATE TABLE IF NOT EXISTS public.branches (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id UUID NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  address TEXT NOT NULL,
  phone TEXT NOT NULL,
  active BOOLEAN NOT NULL DEFAULT TRUE,
  is_main BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

DROP TRIGGER IF EXISTS trg_branches_updated_at ON public.branches;
CREATE TRIGGER trg_branches_updated_at
  BEFORE UPDATE ON public.branches
  FOR EACH ROW
  EXECUTE FUNCTION public.set_updated_at();

-- Garantizar máximo una sucursal principal activa por tenant
CREATE UNIQUE INDEX IF NOT EXISTS uq_branches_one_main_per_tenant
  ON public.branches (tenant_id)
  WHERE is_main = TRUE;

-- 2.3 Users (Personal operativo y clientes registrados)
CREATE TABLE IF NOT EXISTS public.users (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id UUID NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
  branch_id UUID NOT NULL REFERENCES public.branches(id) ON DELETE RESTRICT,
  name TEXT NOT NULL,
  email TEXT NOT NULL,
  password_hash TEXT NOT NULL,
  role TEXT NOT NULL
    CHECK (role IN ('super_admin', 'admin', 'cashier', 'cook', 'waiter', 'customer')),
  phone TEXT,
  active BOOLEAN NOT NULL DEFAULT TRUE,
  terms_accepted_at TIMESTAMPTZ NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT uq_users_tenant_email UNIQUE (tenant_id, email)
);

DROP TRIGGER IF EXISTS trg_users_updated_at ON public.users;
CREATE TRIGGER trg_users_updated_at
  BEFORE UPDATE ON public.users
  FOR EACH ROW
  EXECUTE FUNCTION public.set_updated_at();

-- 2.4 Products (Carta digital con 7 categorías exactas e integración Medusa.js)
CREATE TABLE IF NOT EXISTS public.products (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id UUID NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
  branch_id UUID NOT NULL REFERENCES public.branches(id) ON DELETE CASCADE,
  medusa_product_id TEXT,
  name TEXT NOT NULL,
  description TEXT NOT NULL DEFAULT '',
  category TEXT NOT NULL
    CHECK (category IN (
      'entradas',
      'menu_infantil',
      'desayunos',
      'almuerzos',
      'comida',
      'bebidas',
      'licores'
    )),
  price_cop INTEGER NOT NULL CHECK (price_cop >= 0),
  image_url TEXT,
  prep_minutes INTEGER NOT NULL DEFAULT 10 CHECK (prep_minutes >= 0),
  available BOOLEAN NOT NULL DEFAULT TRUE,
  stock_quantity INTEGER NOT NULL DEFAULT 0 CHECK (stock_quantity >= 0),
  min_stock INTEGER NOT NULL DEFAULT 0 CHECK (min_stock >= 0),
  tags TEXT[] NOT NULL DEFAULT '{}',
  metadata JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

DROP TRIGGER IF EXISTS trg_products_updated_at ON public.products;
CREATE TRIGGER trg_products_updated_at
  BEFORE UPDATE ON public.products
  FOR EACH ROW
  EXECUTE FUNCTION public.set_updated_at();

-- 2.5 Orders (Pedidos con turno secuencial único por ciclo mensual y solo efectivo)
CREATE TABLE IF NOT EXISTS public.orders (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id UUID NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
  branch_id UUID NOT NULL REFERENCES public.branches(id) ON DELETE RESTRICT,
  turn_number INTEGER NOT NULL CHECK (turn_number > 0),
  billing_cycle_month TEXT NOT NULL
    CHECK (billing_cycle_month ~ '^\d{4}-(0[1-9]|1[0-2])$'),
  table_number TEXT NOT NULL,
  customer_id UUID REFERENCES public.users(id) ON DELETE SET NULL,
  customer_name TEXT NOT NULL,
  customer_email TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'pending'
    CHECK (status IN ('pending', 'preparing', 'ready', 'delivered', 'paid', 'cancelled')),
  subtotal INTEGER NOT NULL DEFAULT 0 CHECK (subtotal >= 0),
  tax INTEGER NOT NULL DEFAULT 0 CHECK (tax >= 0),
  discount INTEGER NOT NULL DEFAULT 0 CHECK (discount >= 0),
  total INTEGER NOT NULL DEFAULT 0 CHECK (total >= 0),
  payment_method TEXT NOT NULL DEFAULT 'cash'
    CHECK (payment_method = 'cash'),
  cash_received INTEGER CHECK (cash_received IS NULL OR cash_received >= 0),
  cash_change INTEGER CHECK (cash_change IS NULL OR cash_change >= 0),
  notes TEXT,
  cook_id UUID REFERENCES public.users(id) ON DELETE SET NULL,
  waiter_id UUID REFERENCES public.users(id) ON DELETE SET NULL,
  cashier_id UUID REFERENCES public.users(id) ON DELETE SET NULL,
  status_history JSONB NOT NULL DEFAULT '[]'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT uq_orders_tenant_cycle_turn UNIQUE (tenant_id, billing_cycle_month, turn_number)
);

DROP TRIGGER IF EXISTS trg_orders_updated_at ON public.orders;
CREATE TRIGGER trg_orders_updated_at
  BEFORE UPDATE ON public.orders
  FOR EACH ROW
  EXECUTE FUNCTION public.set_updated_at();

-- 2.6 Order Items (Detalle relacional de productos por pedido)
CREATE TABLE IF NOT EXISTS public.order_items (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  order_id UUID NOT NULL REFERENCES public.orders(id) ON DELETE CASCADE,
  product_id UUID REFERENCES public.products(id) ON DELETE SET NULL,
  product_name TEXT NOT NULL,
  category TEXT NOT NULL
    CHECK (category IN (
      'entradas',
      'menu_infantil',
      'desayunos',
      'almuerzos',
      'comida',
      'bebidas',
      'licores'
    )),
  quantity INTEGER NOT NULL CHECK (quantity > 0),
  unit_price INTEGER NOT NULL CHECK (unit_price >= 0),
  subtotal INTEGER NOT NULL CHECK (subtotal >= 0),
  notes TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 2.7 Invoices (Facturas POS en efectivo y preparación electrónica DIAN)
CREATE TABLE IF NOT EXISTS public.invoices (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  invoice_number TEXT NOT NULL,
  tenant_id UUID NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
  branch_id UUID NOT NULL REFERENCES public.branches(id) ON DELETE RESTRICT,
  order_id UUID NOT NULL UNIQUE REFERENCES public.orders(id) ON DELETE RESTRICT,
  turn_number INTEGER NOT NULL CHECK (turn_number > 0),
  customer_name TEXT NOT NULL,
  customer_email TEXT NOT NULL,
  subtotal INTEGER NOT NULL CHECK (subtotal >= 0),
  tax INTEGER NOT NULL DEFAULT 0 CHECK (tax >= 0),
  discount INTEGER NOT NULL DEFAULT 0 CHECK (discount >= 0),
  total INTEGER NOT NULL CHECK (total >= 0),
  payment_method TEXT NOT NULL DEFAULT 'cash'
    CHECK (payment_method = 'cash'),
  cash_received INTEGER NOT NULL CHECK (cash_received >= 0),
  cash_change INTEGER NOT NULL DEFAULT 0 CHECK (cash_change >= 0),
  dian_status TEXT NOT NULL DEFAULT 'generated_local'
    CHECK (dian_status IN ('generated_local', 'queued', 'accepted')),
  cufe_mock TEXT NOT NULL,
  emailed_to JSONB NOT NULL DEFAULT '[]'::jsonb,
  dian_payload JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT uq_invoices_tenant_number UNIQUE (tenant_id, invoice_number)
);

-- 2.8 Cash Shifts (Aperturas, movimientos y cierres de caja)
CREATE TABLE IF NOT EXISTS public.cash_shifts (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id UUID NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
  branch_id UUID NOT NULL REFERENCES public.branches(id) ON DELETE RESTRICT,
  cashier_id UUID NOT NULL REFERENCES public.users(id) ON DELETE RESTRICT,
  cashier_name TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'open'
    CHECK (status IN ('open', 'closed')),
  opening_amount INTEGER NOT NULL DEFAULT 0 CHECK (opening_amount >= 0),
  expected_cash INTEGER NOT NULL DEFAULT 0 CHECK (expected_cash >= 0),
  counted_cash INTEGER CHECK (counted_cash IS NULL OR counted_cash >= 0),
  difference INTEGER,
  movements JSONB NOT NULL DEFAULT '[]'::jsonb,
  opened_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  closed_at TIMESTAMPTZ
);

-- Máximo un turno de caja abierto simultáneamente por cajero en una sucursal
CREATE UNIQUE INDEX IF NOT EXISTS uq_cash_shifts_open_per_cashier
  ON public.cash_shifts (tenant_id, branch_id, cashier_id)
  WHERE status = 'open';

-- 2.9 Expenses (Control operativo de egresos y gastos)
CREATE TABLE IF NOT EXISTS public.expenses (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id UUID NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
  branch_id UUID NOT NULL REFERENCES public.branches(id) ON DELETE RESTRICT,
  concept TEXT NOT NULL,
  category TEXT NOT NULL
    CHECK (category IN ('insumos', 'nomina', 'servicios', 'arriendo', 'mantenimiento', 'otros')),
  amount INTEGER NOT NULL CHECK (amount > 0),
  expense_date DATE NOT NULL DEFAULT CURRENT_DATE,
  recorded_by UUID REFERENCES public.users(id) ON DELETE SET NULL,
  notes TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 2.10 Inventory Movements (Kardex y descuento automático de inventario)
CREATE TABLE IF NOT EXISTS public.inventory_movements (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id UUID NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
  branch_id UUID NOT NULL REFERENCES public.branches(id) ON DELETE RESTRICT,
  product_id UUID NOT NULL REFERENCES public.products(id) ON DELETE CASCADE,
  product_name TEXT NOT NULL,
  movement_type TEXT NOT NULL
    CHECK (movement_type IN ('in', 'out', 'sale_deduction', 'adjustment')),
  quantity_delta INTEGER NOT NULL,
  resulting_stock INTEGER NOT NULL CHECK (resulting_stock >= 0),
  reason TEXT NOT NULL,
  user_id UUID REFERENCES public.users(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 2.11 Sponsor Alliances (Alianzas comerciales y patrocinadores de proveedores)
CREATE TABLE IF NOT EXISTS public.sponsor_alliances (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  provider_name TEXT NOT NULL,
  tagline TEXT NOT NULL,
  category TEXT NOT NULL DEFAULT 'insumos',
  promo_badge TEXT NOT NULL DEFAULT 'Aliado Oficial',
  annual_fee_cop INTEGER NOT NULL DEFAULT 2400000 CHECK (annual_fee_cop >= 0),
  active BOOLEAN NOT NULL DEFAULT TRUE,
  cta_label TEXT NOT NULL DEFAULT 'Solicitar convenio',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

DROP TRIGGER IF EXISTS trg_sponsor_alliances_updated_at ON public.sponsor_alliances;
CREATE TRIGGER trg_sponsor_alliances_updated_at
  BEFORE UPDATE ON public.sponsor_alliances
  FOR EACH ROW
  EXECUTE FUNCTION public.set_updated_at();

-- 2.12 Audit Logs (Trazabilidad de eventos críticos y cumplimiento)
CREATE TABLE IF NOT EXISTS public.audit_logs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id UUID NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
  user_id UUID REFERENCES public.users(id) ON DELETE SET NULL,
  user_name TEXT,
  action TEXT NOT NULL,
  entity TEXT NOT NULL,
  entity_id TEXT,
  details JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- ============================================================================
-- 3. ÍNDICES DE RENDIMIENTO (B-TREE, PARCIALES Y GIN SOBRE JSONB)
-- ============================================================================

-- Branches & Users
CREATE INDEX IF NOT EXISTS idx_branches_tenant_active
  ON public.branches (tenant_id, active);

CREATE INDEX IF NOT EXISTS idx_users_tenant_role
  ON public.users (tenant_id, role)
  WHERE active = TRUE;

CREATE UNIQUE INDEX IF NOT EXISTS uq_users_tenant_lower_email
  ON public.users (tenant_id, LOWER(email));

-- Products (catálogo + alertas de stock bajo + búsqueda en JSONB/tags)
CREATE INDEX IF NOT EXISTS idx_products_tenant_branch_category
  ON public.products (tenant_id, branch_id, category)
  WHERE available = TRUE;

CREATE INDEX IF NOT EXISTS idx_products_medusa_id
  ON public.products (tenant_id, medusa_product_id)
  WHERE medusa_product_id IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_products_low_stock
  ON public.products (tenant_id, branch_id, stock_quantity)
  WHERE available = TRUE AND stock_quantity <= min_stock;

CREATE INDEX IF NOT EXISTS idx_products_metadata_gin
  ON public.products USING GIN (metadata);

CREATE INDEX IF NOT EXISTS idx_products_tags_gin
  ON public.products USING GIN (tags);

-- Orders & Order Items (cocina, meseros, caja y reportes mensuales)
CREATE INDEX IF NOT EXISTS idx_orders_tenant_status_created
  ON public.orders (tenant_id, branch_id, status, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_orders_tenant_cycle
  ON public.orders (tenant_id, billing_cycle_month, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_orders_customer
  ON public.orders (tenant_id, customer_id)
  WHERE customer_id IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_orders_status_history_gin
  ON public.orders USING GIN (status_history);

CREATE INDEX IF NOT EXISTS idx_order_items_order_id
  ON public.order_items (order_id);

CREATE INDEX IF NOT EXISTS idx_order_items_product_id
  ON public.order_items (product_id);

-- Invoices, Cash Shifts, Expenses, Inventory & Audit
CREATE INDEX IF NOT EXISTS idx_invoices_tenant_created
  ON public.invoices (tenant_id, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_invoices_dian_payload_gin
  ON public.invoices USING GIN (dian_payload);

CREATE INDEX IF NOT EXISTS idx_cash_shifts_tenant_branch_status
  ON public.cash_shifts (tenant_id, branch_id, status, opened_at DESC);

CREATE INDEX IF NOT EXISTS idx_expenses_tenant_branch_date
  ON public.expenses (tenant_id, branch_id, expense_date DESC);

CREATE INDEX IF NOT EXISTS idx_inventory_movements_tenant_product
  ON public.inventory_movements (tenant_id, product_id, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_sponsor_alliances_active
  ON public.sponsor_alliances (active)
  WHERE active = TRUE;

CREATE INDEX IF NOT EXISTS idx_audit_logs_tenant_created
  ON public.audit_logs (tenant_id, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_audit_logs_details_gin
  ON public.audit_logs USING GIN (details);

-- ============================================================================
-- 4. SECUENCIACIÓN ATÓMICA DE TURNOS POR TENANT Y CICLO MENSUAL
-- ============================================================================
-- Bloquea la fila del tenant con FOR UPDATE para evitar condiciones de carrera
-- bajo alta concurrencia, reinicia el contador al cambiar de mes (YYYY-MM) y
-- valida el cupo mensual según el plan de suscripción activo.
CREATE OR REPLACE FUNCTION public.next_tenant_turn(
  p_tenant_id UUID,
  p_cycle TEXT
)
RETURNS INTEGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_current_cycle TEXT;
  v_current_seq INTEGER;
  v_plan_id TEXT;
  v_max_orders INTEGER;
  v_next_turn INTEGER;
BEGIN
  IF p_cycle IS NULL OR p_cycle !~ '^\d{4}-(0[1-9]|1[0-2])$' THEN
    RAISE EXCEPTION 'Formato de ciclo mensual inválido (%). Se requiere YYYY-MM.', p_cycle
      USING ERRCODE = '22023';
  END IF;

  -- Bloqueo exclusivo a nivel de fila para garantizar atomicidad en concurrencia
  SELECT billing_cycle_month, monthly_order_sequence, plan_id
    INTO v_current_cycle, v_current_seq, v_plan_id
    FROM public.tenants
   WHERE id = p_tenant_id
     FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Tenant no encontrado: %', p_tenant_id
      USING ERRCODE = 'P0002';
  END IF;

  -- Reinicio automático al cambiar de ciclo mensual
  IF v_current_cycle <> p_cycle THEN
    v_next_turn := 1;
  ELSE
    v_next_turn := v_current_seq + 1;
  END IF;

  -- Cupo mensual según estrategia de planes (NULL = ilimitado)
  v_max_orders := CASE v_plan_id
    WHEN 'freemium' THEN 100
    WHEN 'basico'   THEN 1000
    WHEN 'pro'      THEN 2500
    WHEN 'premium'  THEN NULL
    ELSE 100
  END;

  IF v_max_orders IS NOT NULL AND v_next_turn > v_max_orders THEN
    RAISE EXCEPTION 'Cupo mensual alcanzado (% pedidos) para el plan %.', v_max_orders, v_plan_id
      USING ERRCODE = 'P0001';
  END IF;

  UPDATE public.tenants
     SET billing_cycle_month = p_cycle,
         monthly_order_sequence = v_next_turn,
         updated_at = NOW()
   WHERE id = p_tenant_id;

  RETURN v_next_turn;
END;
$$;

-- ============================================================================
-- 5. ROW LEVEL SECURITY (RLS) MULTI-TENANT
-- ============================================================================
-- En cada transacción autenticada, el backend fija el contexto del restaurante:
--   SET LOCAL app.current_tenant_id = '<uuid-del-tenant>';
-- Los roles de servicio / migración con BYPASSRLS pueden administrar globalmente.

ALTER TABLE public.tenants ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.branches ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.users ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.products ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.orders ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.order_items ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.invoices ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.cash_shifts ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.expenses ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.inventory_movements ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.sponsor_alliances ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.audit_logs ENABLE ROW LEVEL SECURITY;

-- Tenants: solo el restaurante activo en la sesión
DROP POLICY IF EXISTS rls_tenants_isolation ON public.tenants;
CREATE POLICY rls_tenants_isolation
  ON public.tenants
  FOR ALL
  USING (id = NULLIF(current_setting('app.current_tenant_id', true), '')::uuid)
  WITH CHECK (id = NULLIF(current_setting('app.current_tenant_id', true), '')::uuid);

-- Branches
DROP POLICY IF EXISTS rls_branches_tenant_isolation ON public.branches;
CREATE POLICY rls_branches_tenant_isolation
  ON public.branches
  FOR ALL
  USING (tenant_id = NULLIF(current_setting('app.current_tenant_id', true), '')::uuid)
  WITH CHECK (tenant_id = NULLIF(current_setting('app.current_tenant_id', true), '')::uuid);

-- Users
DROP POLICY IF EXISTS rls_users_tenant_isolation ON public.users;
CREATE POLICY rls_users_tenant_isolation
  ON public.users
  FOR ALL
  USING (tenant_id = NULLIF(current_setting('app.current_tenant_id', true), '')::uuid)
  WITH CHECK (tenant_id = NULLIF(current_setting('app.current_tenant_id', true), '')::uuid);

-- Products
DROP POLICY IF EXISTS rls_products_tenant_isolation ON public.products;
CREATE POLICY rls_products_tenant_isolation
  ON public.products
  FOR ALL
  USING (tenant_id = NULLIF(current_setting('app.current_tenant_id', true), '')::uuid)
  WITH CHECK (tenant_id = NULLIF(current_setting('app.current_tenant_id', true), '')::uuid);

-- Orders
DROP POLICY IF EXISTS rls_orders_tenant_isolation ON public.orders;
CREATE POLICY rls_orders_tenant_isolation
  ON public.orders
  FOR ALL
  USING (tenant_id = NULLIF(current_setting('app.current_tenant_id', true), '')::uuid)
  WITH CHECK (tenant_id = NULLIF(current_setting('app.current_tenant_id', true), '')::uuid);

-- Order Items (hereda aislamiento desde orders)
DROP POLICY IF EXISTS rls_order_items_tenant_isolation ON public.order_items;
CREATE POLICY rls_order_items_tenant_isolation
  ON public.order_items
  FOR ALL
  USING (
    EXISTS (
      SELECT 1
        FROM public.orders o
       WHERE o.id = order_items.order_id
         AND o.tenant_id = NULLIF(current_setting('app.current_tenant_id', true), '')::uuid
    )
  )
  WITH CHECK (
    EXISTS (
      SELECT 1
        FROM public.orders o
       WHERE o.id = order_items.order_id
         AND o.tenant_id = NULLIF(current_setting('app.current_tenant_id', true), '')::uuid
    )
  );

-- Invoices
DROP POLICY IF EXISTS rls_invoices_tenant_isolation ON public.invoices;
CREATE POLICY rls_invoices_tenant_isolation
  ON public.invoices
  FOR ALL
  USING (tenant_id = NULLIF(current_setting('app.current_tenant_id', true), '')::uuid)
  WITH CHECK (tenant_id = NULLIF(current_setting('app.current_tenant_id', true), '')::uuid);

-- Cash Shifts
DROP POLICY IF EXISTS rls_cash_shifts_tenant_isolation ON public.cash_shifts;
CREATE POLICY rls_cash_shifts_tenant_isolation
  ON public.cash_shifts
  FOR ALL
  USING (tenant_id = NULLIF(current_setting('app.current_tenant_id', true), '')::uuid)
  WITH CHECK (tenant_id = NULLIF(current_setting('app.current_tenant_id', true), '')::uuid);

-- Expenses
DROP POLICY IF EXISTS rls_expenses_tenant_isolation ON public.expenses;
CREATE POLICY rls_expenses_tenant_isolation
  ON public.expenses
  FOR ALL
  USING (tenant_id = NULLIF(current_setting('app.current_tenant_id', true), '')::uuid)
  WITH CHECK (tenant_id = NULLIF(current_setting('app.current_tenant_id', true), '')::uuid);

-- Inventory Movements
DROP POLICY IF EXISTS rls_inventory_movements_tenant_isolation ON public.inventory_movements;
CREATE POLICY rls_inventory_movements_tenant_isolation
  ON public.inventory_movements
  FOR ALL
  USING (tenant_id = NULLIF(current_setting('app.current_tenant_id', true), '')::uuid)
  WITH CHECK (tenant_id = NULLIF(current_setting('app.current_tenant_id', true), '')::uuid);

-- Sponsor Alliances (catálogo global visible solo si está activo)
DROP POLICY IF EXISTS rls_sponsor_alliances_read_active ON public.sponsor_alliances;
CREATE POLICY rls_sponsor_alliances_read_active
  ON public.sponsor_alliances
  FOR SELECT
  USING (active = TRUE);

-- Audit Logs
DROP POLICY IF EXISTS rls_audit_logs_tenant_isolation ON public.audit_logs;
CREATE POLICY rls_audit_logs_tenant_isolation
  ON public.audit_logs
  FOR ALL
  USING (tenant_id = NULLIF(current_setting('app.current_tenant_id', true), '')::uuid)
  WITH CHECK (tenant_id = NULLIF(current_setting('app.current_tenant_id', true), '')::uuid);

COMMIT;
