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
      resolve(Array.isArray(event.data.embedding) ? event.data.embedding : null);
    };

    worker.addEventListener('message', onMessage);
    worker.postMessage({ id, blob });
  });
}

/**
 * Best-effort background embedding upload; silently no-ops if model or migration 003 is unavailable.
 */
export async function attachClipEmbeddingInBackground(
  kind: 'lost' | 'found',
  itemId: string,
  blob: Blob | null | undefined
): Promise<void> {
  if (!blob) return;
  try {
    const embedding = await computeClipEmbedding(blob);
    if (!embedding || embedding.length !== 512) return;
    await supabase.rpc('set_item_embedding', {
      p_kind: kind,
      p_id: itemId,
      p_embedding: embedding,
    });
  } catch {
    // App must work seamlessly without the CLIP model or migration 003
  }
}
