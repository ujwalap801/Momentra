import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { z } from 'zod';
import { DatabaseService } from '../database/database.service';
import { parseLocalDate } from '../memories/local-date';

const contentSchema = z
  .object({ content: z.string().trim().min(1).max(20000) })
  .strict();

function parseDate(value: string): Date {
  return parseLocalDate(value);
}

@Injectable()
export class JournalsService {
  constructor(private readonly db: DatabaseService) {}

  parseContent(body: unknown) {
    const result = contentSchema.safeParse(body);
    if (!result.success)
      throw new BadRequestException('Invalid journal content');
    return result.data.content;
  }

  list(userId: string) {
    return this.db.journalEntry.findMany({
      where: { userId, memory: { deletedAt: null } },
      include: { memory: true },
      orderBy: { journalDate: 'desc' },
      take: 50,
    });
  }

  async get(userId: string, dateValue: string) {
    const journalDate = parseDate(dateValue);
    const entry = await this.db.journalEntry.findUnique({
      where: { userId_journalDate: { userId, journalDate } },
      include: { memory: true },
    });
    if (!entry || entry.memory.deletedAt)
      throw new NotFoundException('Journal entry not found');
    return entry;
  }

  async save(userId: string, dateValue: string, content: string) {
    const journalDate = parseDate(dateValue);
    return this.db.$transaction(async (tx) => {
      const existing = await tx.journalEntry.findUnique({
        where: { userId_journalDate: { userId, journalDate } },
        include: { memory: true },
      });
      if (existing) {
        if (existing.memory.deletedAt)
          throw new ConflictException('Journal entry was deleted');
        if (existing.memory.content === content) return existing;
        const claimed = await tx.memory.updateMany({
          where: {
            id: existing.memoryId,
            userId,
            version: existing.memory.version,
            deletedAt: null,
          },
          data: { content, version: { increment: 1 }, indexStatus: 'PENDING' },
        });
        if (claimed.count !== 1)
          throw new ConflictException(
            'Journal entry changed; reload and try again',
          );
        const memory = await tx.memory.findFirstOrThrow({
          where: { id: existing.memoryId, userId },
        });
        await tx.memorySummary.updateMany({
          where: {
            userId,
            periodStart: { lte: journalDate },
            periodEnd: { gte: journalDate },
          },
          data: { status: 'FAILED', content: '', sourceVersions: [] },
        });
        await tx.outboxEvent.create({
          data: {
            userId,
            type: 'memory.index.requested',
            payload: { memoryId: memory.id, version: memory.version },
          },
        });
        return { ...existing, memory };
      }
      const memory = await tx.memory.create({
        data: { userId, content, localDate: journalDate },
      });
      const entry = await tx.journalEntry.create({
        data: { userId, memoryId: memory.id, journalDate },
      });
      await tx.memorySummary.updateMany({
        where: {
          userId,
          periodStart: { lte: journalDate },
          periodEnd: { gte: journalDate },
        },
        data: { status: 'FAILED', content: '', sourceVersions: [] },
      });
      await tx.outboxEvent.create({
        data: {
          userId,
          type: 'memory.index.requested',
          payload: { memoryId: memory.id, version: memory.version },
        },
      });
      return { ...entry, memory };
    });
  }
}
