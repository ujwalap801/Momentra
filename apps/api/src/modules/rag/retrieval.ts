import type { DatabaseService } from '../database/database.service';
import type { SearchPoint } from './qdrant';

export type Evidence = {
  memoryId: string;
  version: number;
  content: string;
  score: number;
};

export async function hydrateEvidence(
  db: Pick<DatabaseService, 'memory'>,
  ownerId: string,
  points: SearchPoint[],
  limit = 6,
): Promise<Evidence[]> {
  const ids = [...new Set(points.map((point) => point.payload.memory_id))];
  if (!ids.length) return [];
  const memories = await db.memory.findMany({
    where: {
      id: { in: ids },
      userId: ownerId,
      deletedAt: null,
      indexStatus: 'INDEXED',
    },
  });
  const current = new Map(memories.map((memory) => [memory.id, memory]));
  const evidence: Evidence[] = [];
  const seen = new Set<string>();
  for (const point of points) {
    const { memory_id: id, version, owner_id: indexedOwner } = point.payload;
    const memory = current.get(id);
    if (
      !memory ||
      indexedOwner !== ownerId ||
      memory.version !== version ||
      seen.has(id)
    )
      continue;
    seen.add(id);
    evidence.push({
      memoryId: id,
      version,
      content: memory.content,
      score: point.score,
    });
    if (evidence.length >= limit) break;
  }
  return evidence;
}
