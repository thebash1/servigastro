export type UserRole =
  | "super_admin"
  | "admin"
  | "cashier"
  | "cook"
  | "waiter"
  | "customer";

export type SubscriptionPlanId =
  | "freemium"
  | "basico"
  | "pro"
  | "premium";

export type MenuCategory =
  | "entradas"
  | "menu_infantil"
  | "desayunos"
  | "almuerzos"
  | "comida"
  | "bebidas"
  | "licores";

export type OrderStatus =
  | "pending"
  | "preparing"
  | "ready"
  | "delivered"
  | "paid"
  | "cancelled";

export interface Tenant {
  id: string;
  name: string;
  nit: string;
  address: string;
  city: string;
  phone: string;
  email: string;
  dianResolution: string;
  invoicePrefix: string;
  planId: SubscriptionPlanId;
  billingCycleMonth: string; // YYYY-MM
  monthlyOrderSequence: number;
  createdAt: string;
  settings: {
    currency: "COP";
    timezone: "America/Bogota";
    taxRate: number; // e.g., 0.08 impoconsumo
    cashOnly: true;
    showSponsorBanners: boolean;
  };
}

export interface Branch {
  id: string;
  tenantId: string;
  name: string;
  address: string;
  phone: string;
  active: boolean;
  isMain: boolean;
}

export interface User {
  id: string;
  tenantId: string;
  branchId: string;
  name: string;
  email: string;
  passwordHash: string;
  role: UserRole;
  phone?: string;
  active: boolean;
  termsAcceptedAt: string;
  createdAt: string;
}

export type PublicUser = Omit<User, "passwordHash">;

export interface Product {
  id: string;
  tenantId: string;
  branchId: string;
  medusaProductId?: string;
  name: string;
  description: string;
  category: MenuCategory;
  price: number; // COP integer
  imageUrl?: string;
  prepMinutes: number;
  available: boolean;
  stockQuantity: number;
  minStock: number;
  tags?: string[];
  metadata?: Record<string, unknown>; // JSONB non-relational attributes
}

export interface OrderItem {
  productId: string;
  productName: string;
  category: MenuCategory;
  quantity: number;
  unitPrice: number;
  subtotal: number;
  notes?: string;
}

export interface Order {
  id: string;
  tenantId: string;
  branchId: string;
  turnNumber: number; // Sequential organized turn per restaurant/billing cycle
  billingCycleMonth: string;
  tableNumber: string;
  customerId: string;
  customerName: string;
  customerEmail: string;
  status: OrderStatus;
  items: OrderItem[];
  subtotal: number;
  tax: number;
  discount: number;
  total: number;
  paymentMethod: "cash"; // Strictly cash-only per requirements
  cashReceived?: number;
  cashChange?: number;
  notes?: string;
  cookId?: string;
  waiterId?: string;
  cashierId?: string;
  invoiceId?: string;
  createdAt: string;
  updatedAt: string;
  statusHistory: Array<{
    status: OrderStatus;
    at: string;
    byUserId?: string;
    byUserName?: string;
  }>;
}

export interface Invoice {
  id: string;
  invoiceNumber: string; // e.g., POS-00001
  tenantId: string;
  branchId: string;
  orderId: string;
  turnNumber: number;
  customerName: string;
  customerEmail: string;
  items: OrderItem[];
  subtotal: number;
  tax: number;
  discount: number;
  total: number;
  paymentMethod: "cash";
  cashReceived: number;
  cashChange: number;
  dianStatus: "generated_local" | "queued" | "accepted";
  cufeMock: string;
  emailedTo: string[];
  createdAt: string;
  metadata?: Record<string, unknown>;
}

export interface Expense {
  id: string;
  tenantId: string;
  branchId: string;
  concept: string;
  category: "insumos" | "nomina" | "servicios" | "arriendo" | "mantenimiento" | "otros";
  amount: number;
  date: string; // YYYY-MM-DD
  recordedBy: string;
  notes?: string;
}

export interface CashShift {
  id: string;
  tenantId: string;
  branchId: string;
  cashierId: string;
  cashierName: string;
  status: "open" | "closed";
  openingAmount: number;
  expectedCash: number;
  countedCash?: number;
  difference?: number;
  movements: Array<{
    id: string;
    type: "sale" | "income" | "withdrawal";
    amount: number;
    description: string;
    at: string;
  }>;
  openedAt: string;
  closedAt?: string;
}

export interface InventoryMovement {
  id: string;
  tenantId: string;
  branchId: string;
  productId: string;
  productName: string;
  type: "in" | "out" | "sale_deduction" | "adjustment";
  quantityDelta: number;
  resultingStock: number;
  reason: string;
  userId?: string;
  createdAt: string;
}

export interface SponsorAlliance {
  id: string;
  providerName: string;
  tagline: string;
  category: string;
  promoBadge: string;
  annualFeeCop: number;
  active: boolean;
  ctaLabel: string;
}

export interface SentEmailRecord {
  id: string;
  to: string;
  subject: string;
  invoiceId: string;
  invoiceNumber: string;
  htmlPreview: string;
  deliveryMode: "smtp" | "local_outbox";
  sentAt: string;
}

export interface AuditLog {
  id: string;
  tenantId: string;
  userId?: string;
  userName?: string;
  action: string;
  entity: string;
  entityId?: string;
  details?: Record<string, unknown>;
  createdAt: string;
}

export interface DatabaseSnapshot {
  tenants: Tenant[];
  branches: Branch[];
  users: User[];
  products: Product[];
  orders: Order[];
  invoices: Invoice[];
  expenses: Expense[];
  cashShifts: CashShift[];
  inventoryMovements: InventoryMovement[];
  sponsors: SponsorAlliance[];
  sentEmails: SentEmailRecord[];
  auditLogs: AuditLog[];
}
