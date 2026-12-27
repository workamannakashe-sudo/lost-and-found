/**
 * Shared origin allowlist & CORS helper for browser-facing Supabase Edge Functions.
 * Configure ALLOWED_ORIGIN as a single origin or comma-separated list, e.g.:
 *   https://lost-and-found-phi-ashy.vercel.app,http://localhost:3000
 */
export function getAllowedOrigins(): string[] {
  const raw = Deno.env.get('ALLOWED_ORIGIN') ?? '';
  return raw
    .split(',')
    .map((s) => s.trim().replace(/\/+$/, ''))
    .filter(Boolean);
}

export function isOriginAllowed(origin: string | null): boolean {
  if (!origin) return false;
  const normalized = origin.trim().replace(/\/+$/, '');
  const allowed = getAllowedOrigins();
  if (allowed.length === 0) return false;
  return allowed.includes(normalized);
}

export function buildCorsHeaders(req: Request): Record<string, string> {
  const origin = req.headers.get('Origin');
  const headers: Record<string, string> = {
    'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
    'Access-Control-Allow-Methods': 'POST, OPTIONS',
    Vary: 'Origin',
  };
  if (origin && isOriginAllowed(origin)) {
    headers['Access-Control-Allow-Origin'] = origin.trim().replace(/\/+$/, '');
  }
  return headers;
}

/**
 * Validates that a redirectTo URL matches an explicitly allowed origin.
 * Returns the sanitized URL string if allowed, or null otherwise.
 */
export function validateRedirectUrl(raw: unknown): string | null {
  if (typeof raw !== 'string' || !raw.trim()) return null;
  try {
    const parsed = new URL(raw.trim());
    if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') return null;
    if (!isOriginAllowed(parsed.origin)) return null;
    return parsed.toString();
  } catch {
    return null;
  }
}
