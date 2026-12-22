import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { z } from 'zod';
import { DatabaseService } from '../database/database.service';
import { parseDateRange, parseLocalDate } from './local-date';
const createSchema = z
  .object({
    content: z.string().trim().min(1).max(20000),
    localDate: z.string().optional(),
  })
  .strict();
const updateSchema = z
  .object({ content: z.string().trim().min(1).max(20000) })
  .strict();
const memoryIdSchema = z.string().uuid();
@Injectable()
export class MemoriesService {
  constructor(private readonly db: DatabaseService) {}
  parseCreate(value: unknown) {
    const result = createSchema.safeParse(value);
    if (!result.success)
      throw new BadRequestException('Invalid memory content');
    if (result.data.localDate) parseLocalDate(result.data.localDate);
    return result.data;
  }
  parseUpdate(value: unknown) {
    const result = updateSchema.safeParse(value);
    if (!result.success) throw new BadRequestException('Invalid memory update');
    return result.data;
  }
  parseId(value: string) {
    if (!memoryIdSchema.safeParse(value).success)
      throw new BadRequestException('Invalid memory ID');
    return value;
  }
  list(userId: string, from?: unknown, to?: unknown) {
    const range =
      from !== undefined || to !== undefined ? parseDateRange(from, to) : null;
    return this.db.memory.findMany({
      where: {
        userId,
        deletedAt: null,
        ...(range ? { localDate: { gte: range.start, lte: range.end } } : {}),
      },
      orderBy: range ? { localDate: 'desc' } : { createdAt: 'desc' },
      take: 50,
      include: { attachment: { select: { status: true, filename: true } } },
    });
  }
  async get(userId: string, id: string) {
    const memory = await this.db.memory.findFirst({
      where: { id, userId, deletedAt: null },
      include: { attachment: { select: { status: true, filename: true } } },
    });
    if (!memory) throw new NotFoundException('Memory not found');
    return memory;
  }
  async create(userId: string, input: z.infer<typeof createSchema>) {
    return this.db.$transaction(async (tx) => {
      const memory = await tx.memory.create({
        data: {
          userId,
          content: input.content,
          ...(input.localDate
            ? { localDate: parseLocalDate(input.localDate) }
            : {}),
        },
      });
      if (memory.localDate) {
        await tx.memorySummary.updateMany({
          where: {
            userId,
            periodStart: { lte: memory.localDate },
            periodEnd: { gte: memory.localDate },
          },
          data: { status: 'FAILED', content: '', sourceVersions: [] },
        });
      }
      await tx.outboxEvent.create({
        data: {
          userId,
          type: 'memory.index.requested',
          payload: { memoryId: memory.id, version: memory.version },
        },
      });
      return memory;
    });
  }
  async update(
    userId: string,
    id: string,
    input: z.infer<typeof updateSchema>,
  ) {
    return this.db.$transaction(async (tx) => {
      const original = await tx.memory.findFirst({
        where: { id, userId, deletedAt: null },
        include: { attachment: true },
      });
      if (!original) throw new NotFoundException('Memory not found');
      if (original.kind === 'VOICE' && original.attachment?.status !== 'READY')
        throw new ConflictException('Wait for transcription before editing');
      const claimed = await tx.memory.updateMany({
        where: { id, userId, deletedAt: null },
        data: {
          content: input.content,
          version: { increment: 1 },
          indexStatus: 'PENDING',
        },
      });
      if (claimed.count !== 1) throw new NotFoundException('Memory not found');
      const memory = await tx.memory.findFirstOrThrow({
        where: { id, userId, deletedAt: null },
        include: { attachment: { select: { status: true } } },
      });
      if (memory.localDate) {
        await tx.memorySummary.updateMany({
          where: {
            userId,
            periodStart: { lte: memory.localDate },
            periodEnd: { gte: memory.localDate },
          },
          data: { status: 'FAILED', content: '', sourceVersions: [] },
        });
      }
      await tx.outboxEvent.create({
        data: {
          userId,
          type: 'memory.index.requested',
          payload: { memoryId: id, version: memory.version },
        },
      });
      return memory;
    });
  }
  async remove(userId: string, id: string) {
    await this.db.$transaction(async (tx) => {
      const existing = await tx.memory.findFirst({ where: { id, userId } });
      if (!existing) throw new NotFoundException('Memory not found');
      if (existing.deletedAt) return;
      const claimed = await tx.memory.updateMany({
        where: { id, userId, deletedAt: null },
        data: {
          deletedAt: new Date(),
          content: '',
          version: { increment: 1 },
          indexStatus: 'PENDING',
        },
      });
      if (claimed.count !== 1) return;
      const memory = await tx.memory.findFirstOrThrow({
        where: { id, userId },
      });
      if (memory.localDate) {
        await tx.memorySummary.updateMany({
          where: {
            userId,
            periodStart: { lte: memory.localDate },
            periodEnd: { gte: memory.localDate },
          },
          data: { status: 'FAILED', content: '', sourceVersions: [] },
        });
      }
      const citedReplies = await tx.message.findMany({
        where: {
          userId,
          role: 'ASSISTANT',
          sourceRefs: { array_contains: [{ memoryId: id }] },
        },
        select: { id: true },
      });
      if (citedReplies.length) {
        await tx.message.updateMany({
          where: { userId, id: { in: citedReplies.map((reply) => reply.id) } },
          data: {
            content: 'A source for this answer was deleted.',
            sourceRefs: [],
          },
        });
      }
      const attachment = await tx.attachment.findFirst({
        where: { userId, memoryId: id },
      });
      if (attachment && attachment.status !== 'DELETED') {
        await tx.outboxEvent.create({
          data: {
            userId,
            type: 'voice.delete.requested',
            payload: { attachmentId: attachment.id },
          },
        });
      }
      await tx.outboxEvent.create({
        data: {
          userId,
          type: 'memory.delete.requested',
          payload: { memoryId: id, version: memory.version },
        },
      });
    });
  }
}
