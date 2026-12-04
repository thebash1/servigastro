import { Injectable } from "@nestjs/common";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { EnvConfigService } from "../config/env.service";

/**
 * Supabase Client Provider ready for connecting ServiGastro to Supabase PostgreSQL in the cloud.
 */
@Injectable()
export class SupabaseService {
  private adminClient: SupabaseClient | null = null;
  private publicClient: SupabaseClient | null = null;

  constructor(private readonly env: EnvConfigService) {
    if (this.env.hasSupabaseConfig()) {
      const adminKey = this.env.supabaseServiceKey || this.env.supabaseAnonKey;
      if (this.env.supabaseUrl && adminKey) {
        this.adminClient = createClient(this.env.supabaseUrl, adminKey, {
          auth: {
            persistSession: false,
            autoRefreshToken: false,
          },
        });
      }
      if (this.env.supabaseUrl && this.env.supabaseAnonKey) {
        this.publicClient = createClient(
          this.env.supabaseUrl,
          this.env.supabaseAnonKey,
          {
            auth: {
              persistSession: false,
            },
          }
        );
      }
    }
  }

  getAdminClient(): SupabaseClient | null {
    return this.adminClient;
  }

  getPublicClient(): SupabaseClient | null {
    return this.publicClient;
  }
}
