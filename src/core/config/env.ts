export const env = {
  appName: process.env.NEXT_PUBLIC_APP_NAME || "ServiGastro",
  appUrl: process.env.NEXT_PUBLIC_APP_URL || "http://localhost:3000",
  authSecret:
    process.env.AUTH_SECRET ||
    "servigastro-jka-devs-local-dev-secret-2026-aguachica",
  supabaseUrl: process.env.NEXT_PUBLIC_SUPABASE_URL || "",
  supabaseAnonKey: process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY || "",
  supabaseServiceKey: process.env.SUPABASE_SERVICE_ROLE_KEY || "",
  databaseUrl: process.env.DATABASE_URL || "",
  redisUrl: process.env.REDIS_URL || "",
  medusaBackendUrl: process.env.MEDUSA_BACKEND_URL || "",
  medusaPublishableKey: process.env.MEDUSA_PUBLISHABLE_KEY || "",
  smtpHost: process.env.SMTP_HOST || "",
  smtpPort: Number(process.env.SMTP_PORT || "587"),
  smtpUser: process.env.SMTP_USER || "",
  smtpPass: process.env.SMTP_PASS || "",
  smtpFrom: process.env.SMTP_FROM || "facturacion@servigastro.co",
} as const;

export function hasPostgresConfig(): boolean {
  return Boolean(env.databaseUrl);
}

export function hasSupabaseConfig(): boolean {
  return Boolean(env.supabaseUrl && (env.supabaseServiceKey || env.supabaseAnonKey));
}

export function hasRedisConfig(): boolean {
  return Boolean(env.redisUrl);
}

export function hasMedusaConfig(): boolean {
  return Boolean(env.medusaBackendUrl);
}

export function hasSmtpConfig(): boolean {
  return Boolean(env.smtpHost && env.smtpUser && env.smtpPass);
}
