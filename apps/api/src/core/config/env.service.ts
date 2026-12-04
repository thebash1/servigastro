import { Injectable } from "@nestjs/common";

@Injectable()
export class EnvConfigService {
  readonly nodeEnv = process.env.NODE_ENV || "development";
  readonly port = Number(process.env.API_PORT || process.env.PORT || "4000");
  readonly appName = process.env.APP_NAME || "ServiGastro";
  readonly companyName = "KoreLabs S.A.S.";
  readonly corsOrigins: string[] = (
    process.env.CORS_ORIGIN ||
    "http://localhost:5173,http://127.0.0.1:5173,http://localhost:3000,http://127.0.0.1:3000"
  )
    .split(",")
    .map((origin) => origin.trim())
    .filter(Boolean);

  readonly authSecret =
    process.env.AUTH_SECRET ||
    "servigastro-korelabs-local-dev-secret-2026-aguachica";

  readonly supabaseUrl =
    process.env.SUPABASE_URL || process.env.NEXT_PUBLIC_SUPABASE_URL || "";
  readonly supabaseAnonKey =
    process.env.SUPABASE_ANON_KEY ||
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ||
    "";
  readonly supabaseServiceKey = process.env.SUPABASE_SERVICE_ROLE_KEY || "";

  readonly databaseUrl = process.env.DATABASE_URL || "";
  readonly redisUrl = process.env.REDIS_URL || "";

  readonly smtpHost = process.env.SMTP_HOST || "";
  readonly smtpPort = Number(process.env.SMTP_PORT || "587");
  readonly smtpUser = process.env.SMTP_USER || "";
  readonly smtpPass = process.env.SMTP_PASS || "";
  readonly smtpFrom = process.env.SMTP_FROM || "facturacion@korelabs.co";

  get isProduction(): boolean {
    return this.nodeEnv === "production";
  }

  hasPostgresConfig(): boolean {
    return Boolean(this.databaseUrl);
  }

  hasSupabaseConfig(): boolean {
    return Boolean(
      this.supabaseUrl && (this.supabaseServiceKey || this.supabaseAnonKey)
    );
  }

  hasRedisConfig(): boolean {
    return Boolean(this.redisUrl);
  }

  hasSmtpConfig(): boolean {
    return Boolean(this.smtpHost && this.smtpUser && this.smtpPass);
  }
}
