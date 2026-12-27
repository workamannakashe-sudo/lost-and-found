import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
};

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: corsHeaders });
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
      return new Response(JSON.stringify({ error: 'Admin (aal2) access required' }), {
        status: 403,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    const { data: actorData } = await userClient.auth.getUser();
    const body = (await req.json()) as {
      name?: string;
      email?: string;
      password?: string;
    };

    const name = String(body.name ?? '').trim();
    const email = String(body.email ?? '').trim().toLowerCase();
    const password = String(body.password ?? '');

    if (!name || !/^[^@ ]+@[^@ ]+\.[^@ ]+$/.test(email)) {
      return new Response(JSON.stringify({ error: 'Valid name and email are required' }), {
        status: 400,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }
    if (password.length < 10) {
      return new Response(JSON.stringify({ error: 'Password must be at least 10 characters' }), {
        status: 400,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    const adminClient = createClient(supabaseUrl, serviceKey);

    // 1. Ensure allowed_users has this staff member
    const { error: allowErr } = await adminClient
      .from('allowed_users')
      .upsert({ email, name, role: 'staff', active: true }, { onConflict: 'email' });
    if (allowErr) throw allowErr;

    // 2. Create auth user with password (auto-confirmed)
    const { data: created, error: createErr } = await adminClient.auth.admin.createUser({
      email,
      password,
      email_confirm: true,
      user_metadata: { name },
    });

    if (createErr) {
      // If user already exists, update password and confirm email
      const { data: existingProf } = await adminClient
        .from('profiles')
        .select('id')
        .eq('email', email)
        .maybeSingle();
      if (!existingProf?.id) {
        throw createErr;
      }
      const { error: updErr } = await adminClient.auth.admin.updateUserById(existingProf.id, {
        password,
        email_confirm: true,
      });
      if (updErr) throw updErr;
      await adminClient
        .from('profiles')
        .update({ role: 'staff', active: true, name })
        .eq('id', existingProf.id);
    } else if (created?.user?.id) {
      await adminClient
        .from('profiles')
        .upsert(
          { id: created.user.id, email, name, role: 'staff', active: true },
          { onConflict: 'id' }
        );
    }

    await adminClient.from('audit_log').insert({
      actor: actorData?.user?.id ?? null,
      action: 'staff_created_with_password',
      target: email,
    });

    return new Response(JSON.stringify({ ok: true, email }), {
      status: 200,
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });
  } catch (err) {
    return new Response(
      JSON.stringify({ error: err instanceof Error ? err.message : 'Could not create staff' }),
      { status: 500, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
    );
  }
});
