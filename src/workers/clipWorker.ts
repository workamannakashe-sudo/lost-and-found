import { AutoProcessor, CLIPVisionModelWithProjection, RawImage } from '@huggingface/transformers';

const MODEL_ID = 'Xenova/clip-vit-base-patch32';

let processorPromise: Promise<Awaited<ReturnType<typeof AutoProcessor.from_pretrained>>> | null = null;
let modelPromise: Promise<Awaited<ReturnType<typeof CLIPVisionModelWithProjection.from_pretrained>>> | null =
  null;

async function getModel() {
  if (!processorPromise) {
    processorPromise = AutoProcessor.from_pretrained(MODEL_ID);
  }
  if (!modelPromise) {
    modelPromise = CLIPVisionModelWithProjection.from_pretrained(MODEL_ID);
  }
  const [processor, model] = await Promise.all([processorPromise, modelPromise]);
  return { processor, model };
}

self.onmessage = async (event: MessageEvent<{ id: string; blob: Blob }>) => {
  const { id, blob } = event.data;
  try {
    const { processor, model } = await getModel();
    const image = await RawImage.fromBlob(blob);
    const inputs = await processor(image);
    const { image_embeds } = await model(inputs);
    const data = Array.from(image_embeds.data as Float32Array);

    // L2-normalize so cosine similarity equals dot product
    let norm = 0;
    for (const v of data) norm += v * v;
    norm = Math.sqrt(norm) || 1;
    const normalized = data.map((v) => v / norm);

    self.postMessage({ id, embedding: normalized });
  } catch (err) {
    self.postMessage({
      id,
      embedding: null,
      error: err instanceof Error ? err.message : 'CLIP embedding failed',
    });
  }
};
