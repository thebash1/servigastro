import { z } from "zod";

export const menuCategorySchema = z.enum([
  "entradas",
  "menu_infantil",
  "desayunos",
  "almuerzos",
  "comida",
  "bebidas",
  "licores",
]);

export const userRoleSchema = z.enum([
  "super_admin",
  "admin",
  "cashier",
  "cook",
  "waiter",
  "customer",
]);

export const registerSchema = z.object({
  name: z.string().trim().min(2, "Ingresa tu nombre completo").max(100),
  email: z.string().trim().email("Correo electrónico inválido").toLowerCase(),
  password: z.string().min(6, "La contraseña debe tener mínimo 6 caracteres").max(100),
  phone: z.string().trim().max(25).optional(),
  role: z.enum(["customer", "admin"]).optional().default("customer"),
  acceptedTerms: z.literal(true, {
    errorMap: () => ({
      message:
        "Upps, no puedes registrarte debido a que no quieres aceptar nuestros términos descritos",
    }),
  }),
});

export const loginSchema = z.object({
  email: z.string().trim().email("Correo inválido").toLowerCase(),
  password: z.string().min(1, "Ingresa tu contraseña"),
  acceptedTerms: z.literal(true, {
    errorMap: () => ({
      message:
        "Upps, no puedes registrarte debido a que no quieres aceptar nuestros términos descritos",
    }),
  }),
});

export const createOrderSchema = z.object({
  tableNumber: z.string().trim().min(1, "Indica la mesa o barra").max(40),
  customerName: z.string().trim().min(2, "Nombre del cliente requerido").max(100).optional(),
  customerEmail: z.string().trim().email("Correo válido requerido para la factura").optional(),
  notes: z.string().trim().max(300).optional(),
  branchId: z.string().optional(),
  items: z
    .array(
      z.object({
        productId: z.string().min(1),
        quantity: z.number().int().min(1).max(50),
        notes: z.string().max(150).optional(),
      })
    )
    .min(1, "Agrega al menos un producto al pedido"),
});

export const createProductSchema = z.object({
  name: z.string().trim().min(2).max(120),
  description: z.string().trim().min(2).max(400),
  category: menuCategorySchema,
  price: z.number().int().min(500),
  prepMinutes: z.number().int().min(1).max(120).default(10),
  available: z.boolean().default(true),
  stockQuantity: z.number().int().min(0).default(20),
  minStock: z.number().int().min(0).default(5),
  branchId: z.string().optional(),
});

export const createExpenseSchema = z.object({
  concept: z.string().trim().min(2).max(160),
  category: z.enum([
    "insumos",
    "nomina",
    "servicios",
    "arriendo",
    "mantenimiento",
    "otros",
  ]),
  amount: z.number().int().min(100),
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Formato de fecha YYYY-MM-DD"),
  notes: z.string().max(300).optional(),
});

export const adminCreateUserSchema = z.object({
  name: z.string().trim().min(2).max(100),
  email: z.string().trim().email().toLowerCase(),
  password: z.string().min(6).max(100),
  role: z.enum(["admin", "cashier", "cook", "waiter", "customer"]),
  phone: z.string().trim().max(25).optional(),
  branchId: z.string().optional(),
});

export const emailPayloadSchema = z.object({
  email: z.string().trim().email("Correo electrónico destino inválido"),
});
