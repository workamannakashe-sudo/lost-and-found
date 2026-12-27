import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';

const MAX_EMAIL_ATTEMPTS = 3;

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
    const brevoKey = Deno.env.get('BREVO_API_KEY') ?? '';
    const senderEmail = Deno.env.get('SENDER_EMAIL') ?? '';

    const authHeader = req.headers.get('Authorization') ?? '';
    const userClient = createClient(supabaseUrl, anonKey, {
      global: { headers: { Authorization: authHeader } },
    });

    const { data: rank, error: rankErr } = await userClient.rpc('my_rank');
    if (rankErr || Number(rank) < 2) {
      return json({ error: 'Staff access required' }, 403);
    }

    const { notificationId } = (await req.json()) as { notificationId?: string };
    if (!notificationId) {
      return json({ error: 'notificationId required' }, 400);
    }

    const adminClient = createClient(supabaseUrl, serviceKey);
    const { data: notice, error: nErr } = await adminClient
      .from('notifications')
      .select('id, user_id, message, email_status, email_attempts, profiles(email, name)')
      .eq('id', notificationId)
      .single();

    if (nErr || !notice) {
      return json({ error: 'Notification not found' }, 404);
    }

    if (notice.email_status === 'sent') {
      return json({ email_status: 'sent', error: 'Notice already sent' }, 409);
    }

    const currentAttempts = Number(notice.email_attempts ?? 0);
    if (currentAttempts >= MAX_EMAIL_ATTEMPTS) {
      return json(
        { email_status: 'failed', error: `Retry limit (${MAX_EMAIL_ATTEMPTS}) reached` },
        429
      );
    }

    const nextAttempts = currentAttempts + 1;
    const recipient = Array.isArray(notice.profiles) ? notice.profiles[0] : notice.profiles;

    if (!brevoKey || !senderEmail || !recipient?.email) {
      await adminClient
        .from('notifications')
        .update({ email_status: 'failed', email_attempts: nextAttempts })
        .eq('id', notificationId);
      return json({
        email_status: 'failed',
        attempts: nextAttempts,
        error: 'Brevo secrets or recipient missing',
      });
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
      .update({ email_status: newStatus, email_attempts: nextAttempts })
      .eq('id', notificationId);

    return json({ email_status: newStatus, attempts: nextAttempts });
  } catch (err) {
    return json(
      { error: err instanceof Error ? err.message : 'Unexpected error' },
      500
    );
  }
});
