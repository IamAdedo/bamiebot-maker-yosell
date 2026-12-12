import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import type { Merchant } from './types.ts';

let publicClient: SupabaseClient | null = null;
let adminClient: SupabaseClient | null = null;

export function isSupabaseEnabled(): boolean {
  if (process.env.YOSELL_DB_PATH === ':memory:') return false;
  return Boolean(process.env.SUPABASE_URL && process.env.SUPABASE_PUBLISHABLE_KEY);
}

export function getSupabaseClient(): SupabaseClient | null {
  if (!isSupabaseEnabled()) return null;
  if (!publicClient) {
    publicClient = createClient(
      process.env.SUPABASE_URL!,
      process.env.SUPABASE_PUBLISHABLE_KEY!,
      {
        auth: {
          persistSession: false,
          autoRefreshToken: false,
        },
      }
    );
  }
  return publicClient;
}

export function getSupabaseAdminClient(): SupabaseClient | null {
  if (process.env.YOSELL_DB_PATH === ':memory:') return null;
  if (!process.env.SUPABASE_URL || !process.env.SUPABASE_SERVICE_ROLE_KEY) return null;
  if (!adminClient) {
    adminClient = createClient(
      process.env.SUPABASE_URL,
      process.env.SUPABASE_SERVICE_ROLE_KEY,
      {
        auth: {
          persistSession: false,
          autoRefreshToken: false,
        },
      }
    );
  }
  return adminClient;
}

export async function verifySupabaseJwt(
  token: string
): Promise<{ email: string; id: string } | null> {
  const client = getSupabaseClient();
  if (!client || !token || token.split('.').length !== 3) return null;
  try {
    const { data, error } = await client.auth.getUser(token);
    if (error || !data?.user?.email) return null;
    return { id: data.user.id, email: data.user.email.toLowerCase() };
  } catch {
    return null;
  }
}

export async function mirrorSignupToSupabaseAuth(
  email: string,
  password: string,
  fullName: string
): Promise<{ synced: boolean; supabaseUserId?: string; note?: string }> {
  const client = getSupabaseClient();
  if (!client) return { synced: false, note: 'local_sqlite_mode' };
  try {
    const { data, error } = await client.auth.signUp({
      email,
      password,
      options: { data: { full_name: fullName } },
    });
    if (error) {
      return { synced: false, note: error.message };
    }
    return { synced: true, supabaseUserId: data.user?.id };
  } catch (err) {
    return { synced: false, note: (err as Error).message };
  }
}

export async function syncMerchantToSupabase(merchant: Merchant): Promise<void> {
  const admin = getSupabaseAdminClient();
  if (!admin) return;
  try {
    await admin.from('merchants').upsert(
      {
        slug: merchant.slug,
        name: merchant.name,
        tagline: merchant.tagline,
        whatsapp_number: merchant.whatsapp_number,
        bank_name: merchant.bank_name,
        account_number: merchant.account_number,
        account_name: merchant.account_name,
        subaccount_code: merchant.subaccount_code,
        settlement_provider: merchant.settlement_provider,
        category: merchant.category,
        city: merchant.city,
        plan: merchant.plan,
        verified: Boolean(merchant.verified),
        suspended: Boolean(merchant.suspended),
        onboarding_completed: Boolean(merchant.onboarding_completed),
      },
      { onConflict: 'slug' }
    );
  } catch {
    // Non-fatal background mirror
  }
}

export function getSupabaseStatus() {
  const url = process.env.SUPABASE_URL || '';
  const hasKey = Boolean(process.env.SUPABASE_PUBLISHABLE_KEY);
  const hasServiceRole = Boolean(process.env.SUPABASE_SERVICE_ROLE_KEY);
  return {
    configured: Boolean(url && hasKey),
    mode: url && hasKey ? (hasServiceRole ? 'cloud_full' : 'cloud_auth_and_public_read') : 'local_sqlite_fallback',
    projectUrl: url || null,
  };
}
