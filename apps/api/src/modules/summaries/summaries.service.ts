import {
  BadRequestException,
  Injectable,
  NotFoundException,
  ServiceUnavailableException,
} from '@nestjs/common';
import { z } from 'zod';
import { DatabaseService } from '../database/database.service';
import { parseLocalDate } from '../memories/local-date';
import { generationConfigured } from '../ai/ai-adapter';

const requestSchema = z
  .object({ period: z.enum(['WEEK', 'MONTH']), startDate: z.string() })
  .strict();

export function summaryRange(period: 'WEEK' | 'MONTH', startDate: string) {
  const start = parseLocalDate(startDate);
  if (period === 'WEEK' && start.getUTCDay() !== 1)
    throw new BadRequestException('Weekly recaps must start on Monday');
  if (period === 'MONTH' && start.getUTCDate() !== 1)
    throw new BadRequestException('Monthly recaps must start on the first day');
  const end = new Date(start);
  if (period === 'WEEK') end.setUTCDate(end.getUTCDate() + 6);
  else end.setUTCMonth(end.getUTCMonth() + 1, 0);
  return { start, end };
}

@Injectable()
export class SummariesService {
  constructor(private readonly db: DatabaseService) {}

  parseRequest(value: unknown) {
    const parsed = requestSchema.safeParse(value);
    if (!parsed.success) throw new BadRequestException('Invalid recap request');
    summaryRange(parsed.data.period, parsed.data.startDate);
    return parsed.data;
  }

  list(userId: string) {
    return this.db.memorySummary.findMany({
      where: { userId },
      orderBy: { periodStart: 'desc' },
      take: 50,
    });
  }

  async get(userId: string, id: string) {
    if (!z.string().uuid().safeParse(id).success)
      throw new BadRequestException('Invalid recap ID');
    const summary = await this.db.memorySummary.findFirst({
      where: { id, userId },
    });
    if (!summary) throw new NotFoundException('Recap not found');
    return summary;
  }

  async request(userId: string, input: z.infer<typeof requestSchema>) {
    const { start, end } = summaryRange(input.period, input.startDate);
    const sources = await this.db.memory.findMany({
      where: {
        userId,
        deletedAt: null,
        content: { not: '' },
        localDate: { gte: start, lte: end },
      },
      select: { id: true, version: true },
      orderBy: { id: 'asc' },
      take: 101,
    });
    if (sources.length > 100)
      throw new BadRequestException('Recap range has more than 100 memories');
    if (sources.length && !generationConfigured())
      throw new ServiceUnavailableException(
        'Recap generation is not configured',
      );
    const sourceVersions = sources.map(({ id, version }) => ({ id, version }));
    return this.db.$transaction(async (tx) => {
      const existing = await tx.memorySummary.findUnique({
        where: {
          userId_period_periodStart: {
            userId,
            period: input.period,
            periodStart: start,
          },
        },
      });
      if (
        existing?.status === 'PENDING' ||
        (existing?.status === 'READY' &&
          JSON.stringify(existing.sourceVersions) ===
            JSON.stringify(sourceVersions))
      )
        return existing;
      const summary = existing
        ? await tx.memorySummary.update({
            where: { id: existing.id },
            data: { status: 'PENDING', content: '', sourceVersions },
          })
        : await tx.memorySummary.create({
            data: {
              userId,
              period: input.period,
              periodStart: start,
              periodEnd: end,
              sourceVersions,
            },
          });
      await tx.outboxEvent.create({
        data: {
          userId,
          type: 'summary.generate.requested',
          payload: {
            summaryId: summary.id,
            updatedAt: summary.updatedAt.toISOString(),
          },
        },
      });
      return summary;
    });
  }
}
