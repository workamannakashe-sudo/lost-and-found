import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
};

function json(body: Record<string, unknown>, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, 'Content-Type': 'application/json' },
  });
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: corsHeaders });
  }
  if (req.method !== 'POST') {
    return json({ error: 'Method not allowed' }, 405);
  }

  try {
    const supabaseUrl = Deno.env.get('SUPABASE_URL')!;
    const anonKey = Deno.env.get('SUPABASE_ANON_KEY')!;
    const serviceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;
    const authHeader = req.headers.get('Authorization') ?? '';

    const userClient = createClient(supabaseUrl, anonKey, {
      global: { headers: { Authorization: authHeader } },
    });

    const { data: rank, error: rankErr } = await userClient.rpc('my_rank');
    if (rankErr || Number(rank) < 3) {
      return json({ error: 'Admin (aal2) access required' }, 403);
    }

    const { data: actorData } = await userClient.auth.getUser();
    const body = (await req.json()) as {
      name?: string;
      email?: string;
      redirectTo?: string;
    };

    const name = String(body.name ?? '').trim();
    const email = String(body.email ?? '').trim().toLowerCase();

    if (!name || !/^[^@ ]+@[^@ ]+\.[^@ ]+$/.test(email)) {
      return json({ error: 'Valid name and email are required' }, 400);
    }

    const adminClient = createClient(supabaseUrl, serviceKey);

    // Reject if email already exists in allowed_users or profiles.
    // Never reset passwords and never modify existing users' roles.
    const [{ data: existingAllow, error: allowCheckErr }, { data: existingProf, error: profCheckErr }] =
      await Promise.all([
        adminClient.from('allowed_users').select('email, role').eq('email', email).maybeSingle(),
        adminClient.from('profiles').select('id, role').eq('email', email).maybeSingle(),
      ]);

    if (allowCheckErr) throw allowCheckErr;
    if (profCheckErr) throw profCheckErr;

    if (existingAllow) {
      return json({ error: 'This email is already in allowed_users.' }, 409);
    }
    if (existingProf) {
      return json({ error: 'This email already has an existing account in profiles.' }, 409);
    }

    // Insert (never upsert) into allowed_users as staff.
    const { error: insertErr } = await adminClient
      .from('allowed_users')
      .insert({ email, name, role: 'staff', active: true });

    if (insertErr) {
      if (insertErr.code === '23505') {
        return json({ error: 'This email is already in allowed_users.' }, 409);
      }
      throw insertErr;
    }

    // Send invite so the staff member chooses their own password.
    const inviteOptions: { data: { name: string }; redirectTo?: string } = {
      data: { name },
    };
    if (body.redirectTo && /^https?:\/\//.test(body.redirectTo)) {
      inviteOptions.redirectTo = body.redirectTo;
    }

    const { error: inviteErr } = await adminClient.auth.admin.inviteUserByEmail(
      email,
      inviteOptions
    );

    if (inviteErr) {
      // Roll back the allowed_users row so a failed invite does not leave stale state.
      await adminClient.from('allowed_users').delete().eq('email', email);
      return json({ error: inviteErr.message }, 400);
    }

    await adminClient.from('audit_log').insert({
      actor: actorData?.user?.id ?? null,
      action: 'staff_invited',
      target: email,
    });

    return json({ ok: true, email }, 200);
  } catch (err) {
    return json(
      { error: err instanceof Error ? err.message : 'Could not invite staff' },
      500
    );
  }
});
