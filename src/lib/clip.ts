import { supabase } from './supabase';

let workerInstance: Worker | null = null;

function getWorker(): Worker | null {
  if (typeof Worker === 'undefined') return null;
  if (!workerInstance) {
    workerInstance = new Worker(new URL('../workers/clipWorker.ts', import.meta.url), {
      type: 'module',
    });
  }
  return workerInstance;
}

/**
 * Validates that an embedding is a finite, non-zero 512-dim numeric vector.
 */
export function isValidEmbedding(embedding: unknown): embedding is number[] {
  if (!Array.isArray(embedding) || embedding.length !== 512) return false;
  let normSq = 0;
  for (let i = 0; i < 512; i++) {
    const v = embedding[i];
    if (typeof v !== 'number' || !Number.isFinite(v)) return false;
    normSq += v * v;
  }
  return normSq > 0;
}

/**
 * Computes a 512-dim CLIP embedding in a background Web Worker.
 * Never throws: returns null if the worker or model is unavailable.
 */
export function computeClipEmbedding(blob: Blob, timeoutMs = 20_000): Promise<number[] | null> {
  const worker = getWorker();
  if (!worker) return Promise.resolve(null);

  return new Promise((resolve) => {
    const id = crypto.randomUUID();
    const timer = window.setTimeout(() => {
      worker.removeEventListener('message', onMessage);
      resolve(null);
    }, timeoutMs);

    const onMessage = (
      event: MessageEvent<{ id: string; embedding: number[] | null }>
    ) => {
      if (event.data?.id !== id) return;
      window.clearTimeout(timer);
      worker.removeEventListener('message', onMessage);
      resolve(isValidEmbedding(event.data.embedding) ? event.data.embedding : null);
    };

    worker.addEventListener('message', onMessage);
    worker.postMessage({ id, blob });
  });
}

/**
 * Best-effort background embedding upload. Checks the RPC error and returns
 * true only when the embedding was actually saved to Supabase.
 */
export async function attachClipEmbeddingInBackground(
  kind: 'lost' | 'found',
  itemId: string,
  blob: Blob | null | undefined
): Promise<boolean> {
  if (!blob) return false;
  try {
    const embedding = await computeClipEmbedding(blob);
    if (!isValidEmbedding(embedding)) return false;
    const { error } = await supabase.rpc('set_item_embedding', {
      p_kind: kind,
      p_id: itemId,
      p_embedding: embedding,
    });
    if (error) {
      console.warn('Could not save CLIP embedding:', error.message);
      return false;
    }
    return true;
  } catch (err) {
    console.warn('CLIP embedding failed:', err instanceof Error ? err.message : err);
    return false;
  }
}
