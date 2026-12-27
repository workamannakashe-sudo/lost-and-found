import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';
import { buildCorsHeaders } from '../_shared/cors.ts';

const PAGE_SIZE = 1000;
const VALID_KINDS = new Set(['lost', 'found', 'returns', 'audit'] as const);
type ExportKind = 'lost' | 'found' | 'returns' | 'audit';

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

async function fetchAllRows<T>(
  fetchPage: (from: number, to: number) => Promise<{ data: T[] | null; error: { message: string } | null }>
): Promise<T[]> {
  const all: T[] = [];
  for (let offset = 0; ; offset += PAGE_SIZE) {
    const { data, error } = await fetchPage(offset, offset + PAGE_SIZE - 1);
    if (error) throw new Error(error.message);
    const rows = data ?? [];
    all.push(...rows);
    if (rows.length < PAGE_SIZE) break;
  }
  return all;
}

Deno.serve(async (req) => {
  const corsHeaders = buildCorsHeaders(req);
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: corsHeaders });
  }
  if (req.method !== 'POST') {
    return new Response(JSON.stringify({ error: 'Method not allowed' }), {
      status: 405,
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });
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

    const body = (await req.json().catch(() => ({}))) as { kind?: unknown };
    if (typeof body.kind !== 'string' || !VALID_KINDS.has(body.kind as ExportKind)) {
      return new Response(
        JSON.stringify({ error: 'Invalid export kind. Expected lost, found, returns, or audit.' }),
        { status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      );
    }
    const kind = body.kind as ExportKind;

    const { data: userData } = await userClient.auth.getUser();
    const adminClient = createClient(supabaseUrl, serviceKey);

    let csv = '';
    if (kind === 'lost') {
      const rows = await fetchAllRows(async (from, to) =>
        adminClient
          .from('lost_posts')
          .select('id, item_name, brand, colour, place, lost_date, status, created_at')
          .order('created_at', { ascending: false })
          .order('id', { ascending: false })
          .range(from, to)
      );
      csv = toCsv(
        ['ID', 'Item', 'Brand', 'Colour', 'Place', 'Lost Date', 'Status', 'Created At'],
        rows.map((r) => [
          r.id, r.item_name, r.brand, r.colour, r.place, r.lost_date, r.status, r.created_at,
        ])
      );
    } else if (kind === 'found') {
      const rows = await fetchAllRows(async (from, to) =>
        adminClient
          .from('found_items')
          .select('id, item_name, brand, colour, place, found_date, status, created_at')
          .order('created_at', { ascending: false })
          .order('id', { ascending: false })
          .range(from, to)
      );
      csv = toCsv(
        ['ID', 'Item', 'Brand', 'Colour', 'Place', 'Found Date', 'Status', 'Created At'],
        rows.map((r) => [
          r.id, r.item_name, r.brand, r.colour, r.place, r.found_date, r.status, r.created_at,
        ])
      );
    } else if (kind === 'returns') {
      const rows = await fetchAllRows(async (from, to) =>
        adminClient
          .from('returns')
          .select('id, found_item_id, receiver_name, college_id, department, phone, email, verification_note, created_at, cancelled_at, cancel_reason')
          .order('created_at', { ascending: false })
          .order('id', { ascending: false })
          .range(from, to)
      );
      csv = toCsv(
        ['ID', 'Found Item ID', 'Receiver', 'College ID', 'Department', 'Phone', 'Email', 'Note', 'Returned At', 'Cancelled At', 'Cancel Reason'],
        rows.map((r) => [
          r.id, r.found_item_id, r.receiver_name, r.college_id, r.department, r.phone, r.email, r.verification_note, r.created_at, r.cancelled_at ?? '', r.cancel_reason ?? '',
        ])
      );
    } else {
      const rows = await fetchAllRows(async (from, to) =>
        adminClient
          .from('audit_log')
          .select('id, actor, action, target, reason, at')
          .order('id', { ascending: false })
          .range(from, to)
      );
      csv = toCsv(
        ['ID', 'Actor', 'Action', 'Target', 'Reason', 'At'],
        rows.map((r) => [r.id, r.actor ?? '', r.action, r.target ?? '', r.reason ?? '', r.at])
      );
    }

    await adminClient.from('audit_log').insert({
      actor: userData?.user?.id ?? null,
      action: 'csv_exported',
      target: kind,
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
