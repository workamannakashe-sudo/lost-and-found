import { createClient } from '@supabase/supabase-js';
import { describe, expect, it } from 'vitest';

const supabaseUrl = process.env.VITE_SUPABASE_URL ?? '';
const supabaseAnonKey = process.env.VITE_SUPABASE_ANON_KEY ?? '';

const hasEnv = Boolean(supabaseUrl && supabaseAnonKey);

function makeAnonClient() {
  return createClient(supabaseUrl, supabaseAnonKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
}

describe.skipIf(!hasEnv)('Supabase RLS & Anonymous Access Guards', () => {
  it('denies anonymous reads on all protected tables', async () => {
    const client = makeAnonClient();
    const [secrets, returnsRes, audit, foundPriv, profiles, allowed] = await Promise.all([
      client.from('lost_secrets').select('*'),
      client.from('returns').select('*'),
      client.from('audit_log').select('*'),
      client.from('found_private').select('*'),
      client.from('profiles').select('*'),
      client.from('allowed_users').select('*'),
    ]);

    expect(secrets.error).not.toBeNull();
    expect(returnsRes.error).not.toBeNull();
    expect(audit.error).not.toBeNull();
    expect(foundPriv.error).not.toBeNull();
    expect(profiles.error).not.toBeNull();
    expect(allowed.error).not.toBeNull();
  });

  it('denies anonymous RPC execution for staff and admin functions', async () => {
    const client = makeAnonClient();
    const [foundRpc, roleRpc, uploadRpc] = await Promise.all([
      client.rpc('create_found_item', {
        p: {
          item_name: 'Test Wallet',
          category_id: 2,
          place: 'Library',
          found_date: '2026-01-01',
          desk_id: 1,
          request_id: crypto.randomUUID(),
        },
      }),
      client.rpc('set_role', { p_email: 'x@example.com', p_role: 'admin' }),
      client.rpc('upload_staff', { p_rows: [] }),
    ]);

    expect(foundRpc.error).not.toBeNull();
    expect(roleRpc.error).not.toBeNull();
    expect(uploadRpc.error).not.toBeNull();
  });
});
