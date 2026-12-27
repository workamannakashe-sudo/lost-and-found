import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';

Deno.serve(async () => {
  try {
    const supabaseUrl = Deno.env.get('SUPABASE_URL')!;
    const serviceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;
    const adminClient = createClient(supabaseUrl, serviceKey);

    // 1. Delete return photos older than 90 days and null photo_path
    const cutoff90 = new Date(Date.now() - 90 * 24 * 60 * 60 * 1000).toISOString();
    const { data: oldReturns } = await adminClient
      .from('returns')
      .select('id, photo_path')
      .not('photo_path', 'is', null)
      .lt('created_at', cutoff90);

    const oldPaths = (oldReturns ?? [])
      .map((r) => r.photo_path)
      .filter((p): p is string => Boolean(p));

    if (oldPaths.length > 0) {
      await adminClient.storage.from('return-photos').remove(oldPaths);
      const ids = (oldReturns ?? []).map((r) => r.id);
      await adminClient.from('returns').update({ photo_path: null }).in('id', ids);
    }

    // 2. Delete unused uploads in post-images older than 1 day
    const cutoff1d = Date.now() - 24 * 60 * 60 * 1000;
    const { data: linkedImgs } = await adminClient.from('post_images').select('path');
    const linkedSet = new Set((linkedImgs ?? []).map((i) => i.path));

    const { data: folders } = await adminClient.storage.from('post-images').list('', { limit: 1000 });
    const orphanPaths: string[] = [];

    for (const folder of folders ?? []) {
      if (!folder.name) continue;
      const { data: files } = await adminClient.storage
        .from('post-images')
        .list(folder.name, { limit: 1000 });
      for (const file of files ?? []) {
        const fullPath = `${folder.name}/${file.name}`;
        const createdMs = file.created_at ? new Date(file.created_at).getTime() : Date.now();
        if (!linkedSet.has(fullPath) && createdMs < cutoff1d) {
          orphanPaths.push(fullPath);
        }
      }
    }

    if (orphanPaths.length > 0) {
      await adminClient.storage.from('post-images').remove(orphanPaths);
    }

    return new Response(
      JSON.stringify({
        ok: true,
        deletedReturnPhotos: oldPaths.length,
        deletedOrphanPostImages: orphanPaths.length,
      }),
      { status: 200, headers: { 'Content-Type': 'application/json' } }
    );
  } catch (err) {
    return new Response(
      JSON.stringify({ error: err instanceof Error ? err.message : 'Cleanup error' }),
      { status: 500, headers: { 'Content-Type': 'application/json' } }
    );
  }
});
