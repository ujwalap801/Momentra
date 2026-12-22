import { z } from 'zod';

const pointSchema = z.object({
  id: z.string().uuid(),
  score: z.number(),
  payload: z.object({
    owner_id: z.string().uuid(),
    memory_id: z.string().uuid(),
    version: z.number().int().positive(),
    ordinal: z.number().int().nonnegative(),
  }),
});

export type SearchPoint = z.infer<typeof pointSchema>;
export type VectorPoint = {
  id: string;
  vector: number[];
  payload: {
    owner_id: string;
    memory_id: string;
    version: number;
    ordinal: number;
  };
};

export class QdrantStore {
  private readonly base: string;
  private readonly collection: string;
  private readonly key?: string;
  private readonly embeddingProvider?: string;
  private readonly embeddingModel?: string;

  constructor(env: NodeJS.ProcessEnv = process.env) {
    const url = env.QDRANT_URL || 'http://localhost:6333';
    const collection = env.QDRANT_COLLECTION;
    if (!collection || !/^[a-zA-Z0-9_-]+$/.test(collection))
      throw new Error(
        'QDRANT_COLLECTION must contain letters, digits, underscores, or hyphens',
      );
    this.base = new URL(url).toString().replace(/\/$/, '');
    this.collection = encodeURIComponent(collection);
    this.key = env.QDRANT_API_KEY || undefined;
    this.embeddingProvider = env.AI_EMBEDDING_PROVIDER || undefined;
    this.embeddingModel = env.AI_EMBEDDING_MODEL || undefined;
  }

  private async request(path: string, method: string, body?: unknown) {
    const response = await fetch(
      `${this.base}/collections/${this.collection}${path}`,
      {
        method,
        headers: {
          'content-type': 'application/json',
          ...(this.key ? { 'api-key': this.key } : {}),
        },
        body: body === undefined ? undefined : JSON.stringify(body),
        signal: AbortSignal.timeout(10000),
      },
    );
    if (!response.ok)
      throw new Error(`Qdrant request failed (${response.status})`);
    return response.json() as Promise<unknown>;
  }

  async ensureCollection(dimension: number) {
    if (!this.embeddingProvider || !this.embeddingModel)
      throw new Error(
        'Embedding provider and model are required for Qdrant collection setup',
      );
    const embeddingIdentity = `${this.embeddingProvider}:${this.embeddingModel}:${dimension}`;
    const url = `${this.base}/collections/${this.collection}`;
    const headers = {
      'content-type': 'application/json',
      ...(this.key ? { 'api-key': this.key } : {}),
    };
    const existing = await fetch(url, {
      headers,
      signal: AbortSignal.timeout(10000),
    });
    if (existing.status === 404) {
      const created = await fetch(url, {
        method: 'PUT',
        headers,
        body: JSON.stringify({
          vectors: { size: dimension, distance: 'Cosine' },
          metadata: { momentra_embedding: embeddingIdentity },
        }),
        signal: AbortSignal.timeout(10000),
      });
      if (!created.ok)
        throw new Error(
          `Qdrant collection creation failed (${created.status})`,
        );
      return;
    }
    if (!existing.ok)
      throw new Error(`Qdrant collection lookup failed (${existing.status})`);
    const details = z
      .object({
        result: z.object({
          config: z.object({
            params: z.object({ vectors: z.object({ size: z.number() }) }),
            metadata: z.record(z.string(), z.unknown()).optional(),
          }),
        }),
      })
      .parse(await existing.json());
    if (details.result.config.params.vectors.size !== dimension)
      throw new Error(
        'Qdrant collection dimension does not match AI_EMBEDDING_DIMENSION',
      );
    if (
      details.result.config.metadata?.momentra_embedding !== embeddingIdentity
    )
      throw new Error(
        'Qdrant collection embedding model does not match configuration; use a new collection and reindex',
      );
  }

  async upsert(points: VectorPoint[]) {
    if (!points.length) return;
    await this.request('/points?wait=true', 'PUT', { points });
  }

  async deleteMemory(ownerId: string, memoryId: string) {
    const response = await fetch(
      `${this.base}/collections/${this.collection}/points/delete?wait=true`,
      {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          ...(this.key ? { 'api-key': this.key } : {}),
        },
        body: JSON.stringify({
          filter: {
            must: [
              { key: 'owner_id', match: { value: ownerId } },
              { key: 'memory_id', match: { value: memoryId } },
            ],
          },
        }),
        signal: AbortSignal.timeout(10000),
      },
    );
    if (response.status !== 404 && !response.ok)
      throw new Error(`Qdrant deletion failed (${response.status})`);
  }

  async search(
    ownerId: string,
    vector: number[],
    limit = 12,
  ): Promise<SearchPoint[]> {
    const raw = await this.request('/points/query', 'POST', {
      query: vector,
      filter: { must: [{ key: 'owner_id', match: { value: ownerId } }] },
      limit,
      with_payload: true,
      with_vector: false,
    });
    return z
      .object({ result: z.object({ points: z.array(pointSchema) }) })
      .parse(raw).result.points;
  }
}
