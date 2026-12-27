import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
};

function csvCell(value: unknown): string {
  const raw = String(value ?? '').replace(/\r?\n/g, ' ');
  const safe = /^[=+\-@\t\r]/.test(raw) ? `'${raw}` : raw;
  return `"${safe.replace(/"/g, '""')}"`;
}

function toCsv(headers: string[], rows: unknown[][]): string {
  return [
    headers.map(csvCell).join(','),
    ...rows.map((r) => r.map(csvCell).join(',')),
  ].join('\n');
}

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

    const { data: userData } = await userClient.auth.getUser();
    const { kind } = (await req.json()) as { kind?: 'lost' | 'found' | 'returns' | 'audit' };
    const adminClient = createClient(supabaseUrl, serviceKey);

    let csv = '';
    if (kind === 'lost') {
      const { data, error } = await adminClient
        .from('lost_posts')
        .select('id, item_name, brand, colour, place, lost_date, status, created_at')
        .order('created_at', { ascending: false });
      if (error) throw error;
      csv = toCsv(
        ['ID', 'Item', 'Brand', 'Colour', 'Place', 'Lost Date', 'Status', 'Created At'],
        (data ?? []).map((r) => [
          r.id, r.item_name, r.brand, r.colour, r.place, r.lost_date, r.status, r.created_at,
        ])
      );
    } else if (kind === 'found') {
      const { data, error } = await adminClient
        .from('found_items')
        .select('id, item_name, brand, colour, place, found_date, status, created_at')
        .order('created_at', { ascending: false });
      if (error) throw error;
      csv = toCsv(
        ['ID', 'Item', 'Brand', 'Colour', 'Place', 'Found Date', 'Status', 'Created At'],
        (data ?? []).map((r) => [
          r.id, r.item_name, r.brand, r.colour, r.place, r.found_date, r.status, r.created_at,
        ])
      );
    } else if (kind === 'returns') {
      const { data, error } = await adminClient
        .from('returns')
        .select('id, found_item_id, receiver_name, college_id, department, phone, email, verification_note, created_at, cancelled_at, cancel_reason')
        .order('created_at', { ascending: false });
      if (error) throw error;
      csv = toCsv(
        ['ID', 'Found Item ID', 'Receiver', 'College ID', 'Department', 'Phone', 'Email', 'Note', 'Returned At', 'Cancelled At', 'Cancel Reason'],
        (data ?? []).map((r) => [
          r.id, r.found_item_id, r.receiver_name, r.college_id, r.department, r.phone, r.email, r.verification_note, r.created_at, r.cancelled_at ?? '', r.cancel_reason ?? '',
        ])
      );
    } else {
      const { data, error } = await adminClient
        .from('audit_log')
        .select('id, actor, action, target, reason, at')
        .order('id', { ascending: false });
      if (error) throw error;
      csv = toCsv(
        ['ID', 'Actor', 'Action', 'Target', 'Reason', 'At'],
        (data ?? []).map((r) => [r.id, r.actor ?? '', r.action, r.target ?? '', r.reason ?? '', r.at])
      );
    }

    await adminClient.from('audit_log').insert({
      actor: userData?.user?.id ?? null,
      action: 'csv_exported',
      target: kind ?? 'audit',
    });

    return new Response(csv, {
      status: 200,
      headers: {
        ...corsHeaders,
        'Content-Type': 'text/csv; charset=utf-8',
      },
    });
  } catch (err) {
    return new Response(
      JSON.stringify({ error: err instanceof Error ? err.message : 'Export failed' }),
      { status: 500, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
    );
  }
});
