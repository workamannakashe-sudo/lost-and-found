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
    const brevoKey = Deno.env.get('BREVO_API_KEY') ?? '';
    const senderEmail = Deno.env.get('SENDER_EMAIL') ?? '';

    const authHeader = req.headers.get('Authorization') ?? '';
    const userClient = createClient(supabaseUrl, anonKey, {
      global: { headers: { Authorization: authHeader } },
    });

    const { data: rank, error: rankErr } = await userClient.rpc('my_rank');
    if (rankErr || Number(rank) < 2) {
      return new Response(JSON.stringify({ error: 'Staff access required' }), {
        status: 403,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    const { notificationId } = (await req.json()) as { notificationId?: string };
    if (!notificationId) {
      return new Response(JSON.stringify({ error: 'notificationId required' }), {
        status: 400,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    const adminClient = createClient(supabaseUrl, serviceKey);
    const { data: notice, error: nErr } = await adminClient
      .from('notifications')
      .select('id, user_id, message, email_status, profiles(email, name)')
      .eq('id', notificationId)
      .single();

    if (nErr || !notice) {
      return new Response(JSON.stringify({ error: 'Notification not found' }), {
        status: 404,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    const recipient = Array.isArray(notice.profiles) ? notice.profiles[0] : notice.profiles;
    if (!brevoKey || !senderEmail || !recipient?.email) {
      await adminClient
        .from('notifications')
        .update({ email_status: 'failed' })
        .eq('id', notificationId);
      return new Response(
        JSON.stringify({ email_status: 'failed', error: 'Brevo secrets or recipient missing' }),
        { status: 200, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      );
    }

    const res = await fetch('https://api.brevo.com/v3/smtp/email', {
      method: 'POST',
      headers: {
        'api-key': brevoKey,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        sender: { email: senderEmail, name: 'Campus Lost & Found' },
        to: [{ email: recipient.email, name: recipient.name ?? recipient.email }],
        subject: 'Possible match found for your lost item',
        textContent: notice.message,
      }),
    });

    const newStatus = res.ok ? 'sent' : 'failed';
    await adminClient
      .from('notifications')
      .update({ email_status: newStatus })
      .eq('id', notificationId);

    return new Response(JSON.stringify({ email_status: newStatus }), {
      status: 200,
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });
  } catch (err) {
    return new Response(
      JSON.stringify({ error: err instanceof Error ? err.message : 'Unexpected error' }),
      { status: 500, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
    );
  }
});
