import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';

const PAGE_SIZE = 1000;
const REMOVE_BATCH = 100;

function json(body: Record<string, unknown>, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });
}

function constantTimeEqual(a: string, b: string): boolean {
  const enc = new TextEncoder();
  const bufA = enc.encode(a);
  const bufB = enc.encode(b);
  if (bufA.length !== bufB.length) return false;
  let diff = 0;
  for (let i = 0; i < bufA.length; i++) {
    diff |= bufA[i] ^ bufB[i];
  }
  return diff === 0;
}

Deno.serve(async (req) => {
  if (req.method !== 'POST') {
    return json({ error: 'Method not allowed' }, 405);
  }

  try {
    const expectedSecret = Deno.env.get('CLEANUP_SECRET') ?? '';
    if (!expectedSecret) {
      return json({ error: 'CLEANUP_SECRET is not configured' }, 500);
    }

    const providedSecret = req.headers.get('x-cleanup-secret') ?? '';
    if (!providedSecret || !constantTimeEqual(providedSecret, expectedSecret)) {
      return json({ error: 'Unauthorized' }, 401);
    }

    const supabaseUrl = Deno.env.get('SUPABASE_URL')!;
    const serviceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;
    const adminClient = createClient(supabaseUrl, serviceKey);

    // ===== PHASE A: Read everything with full pagination; abort before deleting anything on ANY error =====

    // 1. Paginate all returns older than 90 days that still have a photo_path
    const cutoff90 = new Date(Date.now() - 90 * 24 * 60 * 60 * 1000).toISOString();
    const oldReturns: Array<{ id: string; photo_path: string }> = [];
    for (let offset = 0; ; offset += PAGE_SIZE) {
      const { data, error } = await adminClient
        .from('returns')
        .select('id, photo_path')
        .not('photo_path', 'is', null)
        .lt('created_at', cutoff90)
        .order('id', { ascending: true })
        .range(offset, offset + PAGE_SIZE - 1);

      if (error) {
        return json({ error: `Failed to query returns: ${error.message}`, deleted: 0 }, 500);
      }
      const rows = (data ?? []) as Array<{ id: string; photo_path: string | null }>;
      for (const r of rows) {
        if (r.photo_path) oldReturns.push({ id: r.id, photo_path: r.photo_path });
      }
      if (rows.length < PAGE_SIZE) break;
    }

    // 2. Paginate ALL linked post_images paths and active return photo_paths
    const linkedSet = new Set<string>();
    for (let offset = 0; ; offset += PAGE_SIZE) {
      const { data, error } = await adminClient
        .from('post_images')
        .select('path')
        .order('id', { ascending: true })
        .range(offset, offset + PAGE_SIZE - 1);

      if (error) {
        return json({ error: `Failed to query post_images: ${error.message}`, deleted: 0 }, 500);
      }
      const rows = (data ?? []) as Array<{ path: string }>;
      for (const r of rows) {
        if (r.path) linkedSet.add(r.path);
      }
      if (rows.length < PAGE_SIZE) break;
    }

    const linkedReturnSet = new Set<string>();
    for (let offset = 0; ; offset += PAGE_SIZE) {
      const { data, error } = await adminClient
        .from('returns')
        .select('photo_path')
        .not('photo_path', 'is', null)
        .order('id', { ascending: true })
        .range(offset, offset + PAGE_SIZE - 1);

      if (error) {
        return json({ error: `Failed to query returns photo_path: ${error.message}`, deleted: 0 }, 500);
      }
      const rows = (data ?? []) as Array<{ photo_path: string | null }>;
      for (const r of rows) {
        if (r.photo_path) linkedReturnSet.add(r.photo_path);
      }
      if (rows.length < PAGE_SIZE) break;
    }

    // 3. Helper to find orphan files (>24h old and not in DB) across a bucket
    const cutoff1d = Date.now() - 24 * 60 * 60 * 1000;
    const scanBucketOrphans = async (bucket: string, linked: Set<string>): Promise<string[]> => {
      const folderNames: string[] = [];
      for (let offset = 0; ; offset += PAGE_SIZE) {
        const { data, error } = await adminClient.storage
          .from(bucket)
          .list('', { limit: PAGE_SIZE, offset, sortBy: { column: 'name', order: 'asc' } });

        if (error) {
          throw new Error(`Failed to list ${bucket} folders: ${error.message}`);
        }
        const items = data ?? [];
        for (const item of items) {
          if (item.name && !item.metadata) {
            folderNames.push(item.name);
          }
        }
        if (items.length < PAGE_SIZE) break;
      }

      const orphans: string[] = [];
      for (const folder of folderNames) {
        for (let offset = 0; ; offset += PAGE_SIZE) {
          const { data, error } = await adminClient.storage
            .from(bucket)
            .list(folder, { limit: PAGE_SIZE, offset, sortBy: { column: 'name', order: 'asc' } });

          if (error) {
            throw new Error(`Failed to list ${bucket}/${folder}: ${error.message}`);
          }
          const files = data ?? [];
          for (const file of files) {
            if (!file.name) continue;
            const fullPath = `${folder}/${file.name}`;
            const createdMs = file.created_at ? new Date(file.created_at).getTime() : Date.now();
            if (!linked.has(fullPath) && createdMs < cutoff1d) {
              orphans.push(fullPath);
            }
          }
          if (files.length < PAGE_SIZE) break;
        }
      }
      return orphans;
    };

    let orphanPaths: string[] = [];
    let orphanReturnPaths: string[] = [];
    try {
      orphanPaths = await scanBucketOrphans('post-images', linkedSet);
      orphanReturnPaths = await scanBucketOrphans('return-photos', linkedReturnSet);
    } catch (scanErr) {
      return json(
        { error: scanErr instanceof Error ? scanErr.message : 'Bucket scan failed', deleted: 0 },
        500
      );
    }

    // ===== PHASE B: Delete files only after all reads succeeded; clear photo_path ONLY after file removal =====

    let deletedReturnPhotos = 0;
    let skippedReturnPhotos = 0;
    for (let i = 0; i < oldReturns.length; i += REMOVE_BATCH) {
      const batch = oldReturns.slice(i, i + REMOVE_BATCH);
      const paths = batch.map((r) => r.photo_path);

      const { data: removed, error: removeErr } = await adminClient.storage
        .from('return-photos')
        .remove(paths);

      if (removeErr) {
        return json(
          {
            error: `Failed to remove return photos batch: ${removeErr.message}`,
            deletedReturnPhotos,
            skippedReturnPhotos,
            deletedOrphanPostImages: 0,
          },
          500
        );
      }

      const removedNames = new Set((removed ?? []).map((f) => f.name));
      const confirmedIds: string[] = [];

      for (const r of batch) {
        if (removedNames.has(r.photo_path)) {
          confirmedIds.push(r.id);
          continue;
        }

        // Storage did not report this path as removed (e.g. returned an empty list).
        // Explicitly check whether the file still exists before clearing photo_path.
        const slashIdx = r.photo_path.lastIndexOf('/');
        const folder = slashIdx >= 0 ? r.photo_path.slice(0, slashIdx) : '';
        const filename = slashIdx >= 0 ? r.photo_path.slice(slashIdx + 1) : r.photo_path;

        const { data: listed, error: checkErr } = await adminClient.storage
          .from('return-photos')
          .list(folder, { limit: 100, search: filename });

        if (checkErr) {
          skippedReturnPhotos++;
          continue;
        }

        const stillExists = (listed ?? []).some((f) => f.name === filename);
        if (!stillExists) {
          confirmedIds.push(r.id);
        } else {
          skippedReturnPhotos++;
        }
      }

      if (confirmedIds.length > 0) {
        const { error: updateErr } = await adminClient
          .from('returns')
          .update({ photo_path: null })
          .in('id', confirmedIds);

        if (updateErr) {
          return json(
            {
              error: `Files removed but failed to clear photo_path: ${updateErr.message}`,
              deletedReturnPhotos,
              skippedReturnPhotos,
              deletedOrphanPostImages: 0,
            },
            500
          );
        }
        deletedReturnPhotos += confirmedIds.length;
      }
    }

    let deletedOrphanPostImages = 0;
    for (let i = 0; i < orphanPaths.length; i += REMOVE_BATCH) {
      const batch = orphanPaths.slice(i, i + REMOVE_BATCH);
      const { error: removeErr } = await adminClient.storage
        .from('post-images')
        .remove(batch);

      if (removeErr) {
        return json(
          {
            error: `Failed to remove orphan post-images batch: ${removeErr.message}`,
            deletedReturnPhotos,
            skippedReturnPhotos,
            deletedOrphanPostImages,
          },
          500
        );
      }
      deletedOrphanPostImages += batch.length;
    }

    let deletedOrphanReturnPhotos = 0;
    for (let i = 0; i < orphanReturnPaths.length; i += REMOVE_BATCH) {
      const batch = orphanReturnPaths.slice(i, i + REMOVE_BATCH);
      const { error: removeErr } = await adminClient.storage
        .from('return-photos')
        .remove(batch);

      if (removeErr) {
        return json(
          {
            error: `Failed to remove orphan return-photos batch: ${removeErr.message}`,
            deletedReturnPhotos,
            skippedReturnPhotos,
            deletedOrphanPostImages,
            deletedOrphanReturnPhotos,
          },
          500
        );
      }
      deletedOrphanReturnPhotos += batch.length;
    }

    return json({
      ok: true,
      linkedPostImagesScanned: linkedSet.size,
      linkedReturnPhotosScanned: linkedReturnSet.size,
      deletedReturnPhotos,
      skippedReturnPhotos,
      deletedOrphanPostImages,
      deletedOrphanReturnPhotos,
    });
  } catch (err) {
    return json(
      { error: err instanceof Error ? err.message : 'Cleanup error' },
      500
    );
  }
});
