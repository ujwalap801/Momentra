import type { DatabaseService } from '../modules/database/database.service';
import type { SummaryAdapter } from '../modules/ai/ai-adapter';
import type { SummaryJob } from './summary.queue';

export async function processSummaryJob(
  db: DatabaseService,
  ai: SummaryAdapter,
  job: SummaryJob,
) {
  const summary = await db.memorySummary.findFirst({
    where: { id: job.summaryId, userId: job.userId, status: 'PENDING' },
  });
  if (!summary || summary.updatedAt.toISOString() !== job.updatedAt) return;
  const where = {
    userId: job.userId,
    deletedAt: null,
    content: { not: '' },
    localDate: { gte: summary.periodStart, lte: summary.periodEnd },
  };
  const memories = await db.memory.findMany({
    where,
    orderBy: { id: 'asc' },
    take: 101,
  });
  if (memories.length > 100)
    throw new Error('Recap range has more than 100 memories');
  const versions = memories.map(({ id, version }) => ({ id, version }));
  if (JSON.stringify(versions) !== JSON.stringify(summary.sourceVersions)) {
    await db.memorySummary.updateMany({
      where: {
        id: summary.id,
        userId: job.userId,
        status: 'PENDING',
        updatedAt: summary.updatedAt,
      },
      data: { status: 'FAILED' },
    });
    return;
  }
  const period = `${summary.periodStart.toISOString().slice(0, 10)} to ${summary.periodEnd.toISOString().slice(0, 10)}`;
  const content = memories.length
    ? await ai.summarize(
        period,
        memories.map((memory) => ({
          id: memory.id,
          date: memory.localDate!.toISOString().slice(0, 10),
          content: memory.content,
        })),
      )
    : 'No saved memories for this period.';
  if (!content.trim()) throw new Error('Recap generation returned empty text');
  const current = await db.memory.findMany({
    where,
    select: { id: true, version: true },
    orderBy: { id: 'asc' },
    take: 101,
  });
  if (JSON.stringify(current) !== JSON.stringify(versions))
    throw new Error('Recap sources changed during generation');
  await db.memorySummary.updateMany({
    where: {
      id: summary.id,
      userId: job.userId,
      status: 'PENDING',
      updatedAt: summary.updatedAt,
    },
    data: { status: 'READY', content },
  });
}
