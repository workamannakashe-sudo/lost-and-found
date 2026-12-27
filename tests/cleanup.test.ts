import { describe, expect, it } from 'vitest';

const PAGE_SIZE = 1000;

interface StorageEntry {
  name: string;
  created_at?: string | null;
  metadata?: Record<string, unknown> | null;
}

interface MockDeps {
  fetchPostImagesPage: (offset: number, limit: number) => Promise<{ data: Array<{ path: string }> | null; error: { message: string } | null }>;
  listPostImages: (prefix: string, offset: number, limit: number) => Promise<{ data: StorageEntry[] | null; error: { message: string } | null }>;
  removePostImages: (paths: string[]) => Promise<{ error: { message: string } | null }>;
  nowMs?: number;
}

/**
 * Mirrors the exact two-phase pagination logic in supabase/functions/cleanup/index.ts.
 */
async function findAndRemoveOrphanPostImages(deps: MockDeps) {
  const linkedSet = new Set<string>();
  for (let offset = 0; ; offset += PAGE_SIZE) {
    const { data, error } = await deps.fetchPostImagesPage(offset, PAGE_SIZE);
    if (error) return { ok: false, error: error.message, removed: [] as string[] };
    const rows = data ?? [];
    for (const r of rows) if (r.path) linkedSet.add(r.path);
    if (rows.length < PAGE_SIZE) break;
  }

  const folders: string[] = [];
  for (let offset = 0; ; offset += PAGE_SIZE) {
    const { data, error } = await deps.listPostImages('', offset, PAGE_SIZE);
    if (error) return { ok: false, error: error.message, removed: [] as string[] };
    const items = data ?? [];
    for (const item of items) {
      if (item.name && !item.metadata) folders.push(item.name);
    }
    if (items.length < PAGE_SIZE) break;
  }

  const cutoff1d = (deps.nowMs ?? Date.now()) - 24 * 60 * 60 * 1000;
  const orphanPaths: string[] = [];
  for (const folder of folders) {
    for (let offset = 0; ; offset += PAGE_SIZE) {
      const { data, error } = await deps.listPostImages(folder, offset, PAGE_SIZE);
      if (error) return { ok: false, error: error.message, removed: [] as string[] };
      const files = data ?? [];
      for (const file of files) {
        if (!file.name) continue;
        const fullPath = `${folder}/${file.name}`;
        const createdMs = file.created_at ? new Date(file.created_at).getTime() : cutoff1d + 1;
        if (!linkedSet.has(fullPath) && createdMs < cutoff1d) {
          orphanPaths.push(fullPath);
        }
      }
      if (files.length < PAGE_SIZE) break;
    }
  }

  if (orphanPaths.length > 0) {
    const { error } = await deps.removePostImages(orphanPaths);
    if (error) return { ok: false, error: error.message, removed: [] as string[] };
  }

  return { ok: true, linkedCount: linkedSet.size, removed: orphanPaths };
}

describe('Cleanup pagination & fail-safe deletion', () => {
  it('keeps ALL linked photos when post_images has > 1,000 rows (1,250 rows across 2 pages)', async () => {
    const now = Date.parse('2026-12-27T12:00:00Z');
    const oldIso = '2026-12-20T12:00:00Z';
    const freshIso = '2026-12-27T10:00:00Z';

    const linkedRows = Array.from({ length: 1250 }, (_, i) => ({
      path: `user-1/linked-${i}.jpg`,
    }));

    const storageFiles: StorageEntry[] = [
      ...linkedRows.map((r) => ({
        name: r.path.split('/')[1],
        created_at: oldIso,
        metadata: { size: 1234 },
      })),
      { name: 'orphan-old.jpg', created_at: oldIso, metadata: { size: 500 } },
      { name: 'orphan-fresh.jpg', created_at: freshIso, metadata: { size: 500 } },
    ];

    const removedBatches: string[][] = [];
    const res = await findAndRemoveOrphanPostImages({
      nowMs: now,
      fetchPostImagesPage: async (offset, limit) => ({
        data: linkedRows.slice(offset, offset + limit),
        error: null,
      }),
      listPostImages: async (prefix, offset, limit) => {
        if (prefix === '') {
          return {
            data: offset === 0 ? [{ name: 'user-1', metadata: null }] : [],
            error: null,
          };
        }
        return { data: storageFiles.slice(offset, offset + limit), error: null };
      },
      removePostImages: async (paths) => {
        removedBatches.push(paths);
        return { error: null };
      },
    });

    expect(res.ok).toBe(true);
    expect(res.linkedCount).toBe(1250);
    // Only the old unlinked orphan is removed; rows 1000..1249 and fresh orphan are kept.
    expect(res.removed).toEqual(['user-1/orphan-old.jpg']);
    expect(removedBatches.flat()).toEqual(['user-1/orphan-old.jpg']);
  });

  it('deletes NOTHING if a DB query fails partway through pagination', async () => {
    let removeCalled = false;
    const res = await findAndRemoveOrphanPostImages({
      fetchPostImagesPage: async (offset) => {
        if (offset === 0) {
          return {
            data: Array.from({ length: 1000 }, (_, i) => ({ path: `u/img-${i}.jpg` })),
            error: null,
          };
        }
        return { data: null, error: { message: 'connection reset' } };
      },
      listPostImages: async () => ({ data: [], error: null }),
      removePostImages: async () => {
        removeCalled = true;
        return { error: null };
      },
    });

    expect(res.ok).toBe(false);
    expect(removeCalled).toBe(false);
    expect(res.removed).toEqual([]);
  });
});

interface ReturnCleanupDeps {
  removeReturnPhotos: (paths: string[]) => Promise<{ data: Array<{ name: string }> | null; error: { message: string } | null }>;
  listReturnPhotos: (folder: string, search: string) => Promise<{ data: Array<{ name: string }> | null; error: { message: string } | null }>;
  clearPhotoPaths: (ids: string[]) => Promise<{ error: { message: string } | null }>;
}

/**
 * Mirrors the return-photo confirmation logic in supabase/functions/cleanup/index.ts.
 */
async function confirmAndClearReturnPhotos(
  batch: Array<{ id: string; photo_path: string }>,
  deps: ReturnCleanupDeps
) {
  const paths = batch.map((r) => r.photo_path);
  const { data: removed, error: removeErr } = await deps.removeReturnPhotos(paths);
  if (removeErr) {
    return { ok: false, error: removeErr.message, clearedIds: [] as string[], skipped: batch.length };
  }

  const removedNames = new Set((removed ?? []).map((f) => f.name));
  const confirmedIds: string[] = [];
  let skipped = 0;

  for (const r of batch) {
    if (removedNames.has(r.photo_path)) {
      confirmedIds.push(r.id);
      continue;
    }
    const slashIdx = r.photo_path.lastIndexOf('/');
    const folder = slashIdx >= 0 ? r.photo_path.slice(0, slashIdx) : '';
    const filename = slashIdx >= 0 ? r.photo_path.slice(slashIdx + 1) : r.photo_path;

    const { data: listed, error: checkErr } = await deps.listReturnPhotos(folder, filename);
    if (checkErr) {
      skipped++;
      continue;
    }
    const stillExists = (listed ?? []).some((f) => f.name === filename);
    if (!stillExists) {
      confirmedIds.push(r.id);
    } else {
      skipped++;
    }
  }

  if (confirmedIds.length > 0) {
    const { error: updateErr } = await deps.clearPhotoPaths(confirmedIds);
    if (updateErr) {
      return { ok: false, error: updateErr.message, clearedIds: [] as string[], skipped };
    }
  }

  return { ok: true, clearedIds: confirmedIds, skipped };
}

describe('Cleanup return photo_path confirmation', () => {
  it('does NOT clear photo_path when remove() returns [] and the file still exists', async () => {
    const cleared: string[] = [];
    const res = await confirmAndClearReturnPhotos(
      [{ id: 'ret-1', photo_path: 'staff-1/photo.jpg' }],
      {
        removeReturnPhotos: async () => ({ data: [], error: null }),
        listReturnPhotos: async () => ({ data: [{ name: 'photo.jpg' }], error: null }),
        clearPhotoPaths: async (ids) => {
          cleared.push(...ids);
          return { error: null };
        },
      }
    );

    expect(res.ok).toBe(true);
    expect(res.clearedIds).toEqual([]);
    expect(res.skipped).toBe(1);
    expect(cleared).toEqual([]);
  });

  it('clears photo_path when remove() returns [] and existence check confirms file is gone', async () => {
    const cleared: string[] = [];
    const res = await confirmAndClearReturnPhotos(
      [{ id: 'ret-2', photo_path: 'staff-1/gone.jpg' }],
      {
        removeReturnPhotos: async () => ({ data: [], error: null }),
        listReturnPhotos: async () => ({ data: [], error: null }),
        clearPhotoPaths: async (ids) => {
          cleared.push(...ids);
          return { error: null };
        },
      }
    );

    expect(res.ok).toBe(true);
    expect(res.clearedIds).toEqual(['ret-2']);
    expect(res.skipped).toBe(0);
    expect(cleared).toEqual(['ret-2']);
  });

  it('does NOT clear photo_path when remove() returns [] and existence check errors', async () => {
    const cleared: string[] = [];
    const res = await confirmAndClearReturnPhotos(
      [{ id: 'ret-3', photo_path: 'staff-1/err.jpg' }],
      {
        removeReturnPhotos: async () => ({ data: [], error: null }),
        listReturnPhotos: async () => ({ data: null, error: { message: 'storage timeout' } }),
        clearPhotoPaths: async (ids) => {
          cleared.push(...ids);
          return { error: null };
        },
      }
    );

    expect(res.ok).toBe(true);
    expect(res.clearedIds).toEqual([]);
    expect(res.skipped).toBe(1);
    expect(cleared).toEqual([]);
  });

  it('clears only confirmed removed rows on partial batch removal', async () => {
    const cleared: string[] = [];
    const res = await confirmAndClearReturnPhotos(
      [
        { id: 'ret-a', photo_path: 'staff-1/a.jpg' },
        { id: 'ret-b', photo_path: 'staff-1/b.jpg' },
      ],
      {
        removeReturnPhotos: async () => ({
          data: [{ name: 'staff-1/a.jpg' }],
          error: null,
        }),
        listReturnPhotos: async (_folder, search) => ({
          data: search === 'b.jpg' ? [{ name: 'b.jpg' }] : [],
          error: null,
        }),
        clearPhotoPaths: async (ids) => {
          cleared.push(...ids);
          return { error: null };
        },
      }
    );

    expect(res.ok).toBe(true);
    expect(res.clearedIds).toEqual(['ret-a']);
    expect(res.skipped).toBe(1);
    expect(cleared).toEqual(['ret-a']);
  });
});
