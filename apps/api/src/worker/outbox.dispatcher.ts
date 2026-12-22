import { Injectable } from '@nestjs/common';
import { z } from 'zod';
import {
  createIndexingQueue,
  indexingJobId,
  type IndexingJob,
} from './indexing.queue';
import { DatabaseService } from '../modules/database/database.service';
import { createSummaryQueue } from './summary.queue';
import { createVoiceQueue } from './voice.queue';

@Injectable()
export class OutboxDispatcher {
  constructor(private readonly database: DatabaseService) {}
  async dispatchPending(limit = 100) {
    const queue = createIndexingQueue();
    const summaryQueue = createSummaryQueue();
    const voiceQueue = createVoiceQueue();
    try {
      const events = await this.database.outboxEvent.findMany({
        where: { status: 'PENDING' },
        orderBy: { createdAt: 'asc' },
        take: limit,
      });
      for (const event of events) {
        if (
          event.type === 'voice.transcribe.requested' ||
          event.type === 'voice.delete.requested'
        ) {
          const payload = z
            .object({ attachmentId: z.string().uuid() })
            .safeParse(event.payload);
          if (!payload.success) {
            await this.database.outboxEvent.update({
              where: { id: event.id },
              data: { status: 'FAILED', attempts: { increment: 1 } },
            });
            continue;
          }
          const action =
            event.type === 'voice.delete.requested' ? 'delete' : 'transcribe';
          await voiceQueue.add(
            action,
            { ...payload.data, userId: event.userId, action },
            {
              jobId: `voice-${event.id}`,
              attempts: 5,
              backoff: { type: 'exponential', delay: 1000 },
              removeOnComplete: false,
            },
          );
          await this.database.outboxEvent.update({
            where: { id: event.id },
            data: { status: 'COMPLETED', attempts: { increment: 1 } },
          });
          continue;
        }
        if (event.type === 'summary.generate.requested') {
          const payload = z
            .object({
              summaryId: z.string().uuid(),
              updatedAt: z.string().datetime(),
            })
            .safeParse(event.payload);
          if (!payload.success) {
            await this.database.outboxEvent.update({
              where: { id: event.id },
              data: { status: 'FAILED', attempts: { increment: 1 } },
            });
            continue;
          }
          await summaryQueue.add(
            'generate',
            { ...payload.data, userId: event.userId },
            {
              jobId: `summary-${payload.data.summaryId}-${Date.parse(payload.data.updatedAt)}`,
              attempts: 5,
              backoff: { type: 'exponential', delay: 1000 },
              removeOnComplete: false,
            },
          );
          await this.database.outboxEvent.update({
            where: { id: event.id },
            data: { status: 'COMPLETED', attempts: { increment: 1 } },
          });
          continue;
        }
        if (
          event.type !== 'memory.index.requested' &&
          event.type !== 'memory.delete.requested'
        )
          continue;
        const payload = z
          .object({
            memoryId: z.string().uuid(),
            version: z.number().int().positive(),
          })
          .safeParse(event.payload);
        if (!payload.success) {
          await this.database.outboxEvent.update({
            where: { id: event.id },
            data: { status: 'FAILED', attempts: { increment: 1 } },
          });
          continue;
        }
        const job: IndexingJob = {
          ...payload.data,
          userId: event.userId,
          action: event.type === 'memory.delete.requested' ? 'delete' : 'index',
        };
        await queue.add(job.action, job, {
          jobId: indexingJobId(job),
          attempts: 5,
          backoff: { type: 'exponential', delay: 1000 },
          removeOnComplete: false,
        });
        await this.database.outboxEvent.update({
          where: { id: event.id },
          data: { status: 'COMPLETED', attempts: { increment: 1 } },
        });
      }
    } finally {
      await queue.close();
      await summaryQueue.close();
      await voiceQueue.close();
    }
  }
}
