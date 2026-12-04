import { Global, Module } from "@nestjs/common";
import { EnvConfigService } from "./config/env.service";
import { AuthCryptoService } from "./security/auth-crypto.service";
import { CacheService } from "./cache/cache.service";
import { PgPoolService } from "./db/pg-pool.service";
import { SupabaseService } from "./db/supabase.service";
import { StoreService } from "./db/store.service";
import { MailService } from "./mail/mail.service";
import { PdfService } from "./pdf/pdf.service";

@Global()
@Module({
  providers: [
    EnvConfigService,
    AuthCryptoService,
    CacheService,
    PgPoolService,
    SupabaseService,
    StoreService,
    MailService,
    PdfService,
  ],
  exports: [
    EnvConfigService,
    AuthCryptoService,
    CacheService,
    PgPoolService,
    SupabaseService,
    StoreService,
    MailService,
    PdfService,
  ],
})
export class CoreModule {}
