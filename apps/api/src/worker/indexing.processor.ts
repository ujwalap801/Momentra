import type { DatabaseService } from '../modules/database/database.service';
import type { EmbeddingAdapter } from '../modules/ai/ai-adapter';
import { chunkText } from '../modules/rag/chunk';
import { chunkPointId } from '../modules/rag/point-id';
import type { QdrantStore } from '../modules/rag/qdrant';
import type { IndexingJob } from './indexing.queue';

export async function processIndexingJob(
  db: DatabaseService,
  store: QdrantStore,
  ai: EmbeddingAdapter | null,
  job: IndexingJob,
) {
  const memory = await db.memory.findFirst({
    where: { id: job.memoryId, userId: job.userId },
  });
  if (!memory) return;
  if (job.action === 'delete') {
    if (!memory.deletedAt || memory.version < job.version) return;
    if (memory.indexStatus === 'DELETED') return;
    await store.deleteMemory(job.userId, job.memoryId);
    await db.memory.updateMany({
      where: { id: job.memoryId, userId: job.userId, deletedAt: { not: null } },
      data: { indexStatus: 'DELETED' },
    });
    return;
  }
  if (!ai) throw new Error('Embedding adapter is not configured');
  if (
    memory.deletedAt ||
    memory.version !== job.version ||
    memory.indexStatus === 'INDEXED'
  )
    return;
  await store.ensureCollection(ai.dimension);
  const chunks = chunkText(memory.content);
  const points = [];
  for (const chunk of chunks) {
    points.push({
      id: chunkPointId(memory.id, memory.version, chunk.ordinal),
      vector: await ai.embedDocument(chunk.text),
      payload: {
        owner_id: job.userId,
        memory_id: memory.id,
        version: memory.version,
        ordinal: chunk.ordinal,
      },
    });
  }
  const current = await db.memory.findFirst({
    where: { id: memory.id, userId: job.userId },
  });
  if (!current || current.deletedAt || current.version !== job.version) return;
  await store.upsert(points);
  const marked = await db.memory.updateMany({
    where: {
      id: memory.id,
      userId: job.userId,
      deletedAt: null,
      version: job.version,
    },
    data: { indexStatus: 'INDEXED' },
  });
  if (marked.count === 0) {
    const latest = await db.memory.findFirst({
      where: { id: memory.id, userId: job.userId },
    });
    if (latest?.deletedAt) await store.deleteMemory(job.userId, memory.id);
  }
}
