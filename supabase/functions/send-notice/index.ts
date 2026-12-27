import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';
import { buildCorsHeaders } from '../_shared/cors.ts';

const MAX_EMAIL_ATTEMPTS = 3;

function json(
  body: Record<string, unknown>,
  status: number,
  corsHeaders: Record<string, string>
): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, 'Content-Type': 'application/json' },
  });
}

Deno.serve(async (req) => {
  const corsHeaders = buildCorsHeaders(req);
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: corsHeaders });
  }
  if (req.method !== 'POST') {
    return json({ error: 'Method not allowed' }, 405, corsHeaders);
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
      return json({ error: 'Staff access required' }, 403, corsHeaders);
    }

    const { notificationId } = (await req.json()) as { notificationId?: string };
    if (!notificationId) {
      return json({ error: 'notificationId required' }, 400, corsHeaders);
    }

    const adminClient = createClient(supabaseUrl, serviceKey);
    const { data: notice, error: nErr } = await adminClient
      .from('notifications')
      .select('id, user_id, message, email_status, email_attempts, profiles(email, name)')
      .eq('id', notificationId)
      .single();

    if (nErr || !notice) {
      return json({ error: 'Notification not found' }, 404, corsHeaders);
    }

    if (notice.email_status === 'sent') {
      return json({ email_status: 'sent', error: 'Notice already sent' }, 409, corsHeaders);
    }

    const currentAttempts = Number(notice.email_attempts ?? 0);
    if (currentAttempts >= MAX_EMAIL_ATTEMPTS) {
      return json(
        { email_status: 'failed', error: `Retry limit (${MAX_EMAIL_ATTEMPTS}) reached` },
        429,
        corsHeaders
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
      }, 200, corsHeaders);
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

    return json({ email_status: newStatus, attempts: nextAttempts }, 200, corsHeaders);
  } catch (err) {
    return json(
      { error: err instanceof Error ? err.message : 'Unexpected error' },
      500,
      corsHeaders
    );
  }
});
