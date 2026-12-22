import 'reflect-metadata';
import { NestFactory } from '@nestjs/core';
import { AppModule } from '../app.module';
import { OutboxDispatcher } from './outbox.dispatcher';
import { Worker } from 'bullmq';
import { embeddingConfigured } from '../modules/ai/ai-adapter';
import { createEmbeddingAdapter } from '../modules/ai/adapter-registry';
import { QdrantStore } from '../modules/rag/qdrant';
import { DatabaseService } from '../modules/database/database.service';
import { INDEXING_QUEUE, type IndexingJob } from './indexing.queue';
import { readRedisUrl } from '@momentra/config';
import { processIndexingJob } from './indexing.processor';
import { generationConfigured } from '../modules/ai/ai-adapter';
import { createSummaryAdapter } from '../modules/ai/adapter-registry';
import { SUMMARY_QUEUE, type SummaryJob } from './summary.queue';
import { processSummaryJob } from './summary.processor';
import { audioStorageConfigured } from '../modules/media/audio-storage';
import { CloudinaryAudioStorage } from '../modules/media/cloudinary-storage';
import { CloudinaryDocumentStorage } from '../modules/media/cloudinary-document-storage';
import { transcriptionConfigured } from '../modules/ai/ai-adapter';
import { createTranscriptionAdapter } from '../modules/ai/adapter-registry';
import { VOICE_QUEUE, type VoiceJob } from './voice.queue';
import { processVoiceJob } from './voice.processor';
import { CalendarService } from '../modules/calendar/calendar.service';
import { reconcileDeletedArtifacts } from './deletion.reconciler';

async function bootstrap() {
  const app = await NestFactory.createApplicationContext(AppModule);
  const dispatcher = app.get(OutboxDispatcher);
  const db = app.get(DatabaseService);
  const calendar = app.get(CalendarService);
  const store = process.env.QDRANT_COLLECTION ? new QdrantStore() : null;
  const ai = embeddingConfigured() ? createEmbeddingAdapter() : null;
  const consumer = store
    ? new Worker<IndexingJob>(
        INDEXING_QUEUE,
        async (job) => processIndexingJob(db, store, ai, job.data),
        { connection: { url: readRedisUrl(process.env) }, concurrency: 1 },
      )
    : null;
  const summaryAi = generationConfigured() ? createSummaryAdapter() : null;
  const summaryConsumer = new Worker<SummaryJob>(
    SUMMARY_QUEUE,
    async (job) => {
      const adapter = summaryAi ?? {
        summarize: async () => {
          throw new Error('Recap generation is not configured');
        },
      };
      return processSummaryJob(db, adapter, job.data);
    },
    { connection: { url: readRedisUrl(process.env) }, concurrency: 1 },
  );
  const audioStorage = audioStorageConfigured()
    ? new CloudinaryAudioStorage()
    : null;
  const documentStorage = audioStorageConfigured()
    ? new CloudinaryDocumentStorage()
    : null;
  const transcriptionAi = transcriptionConfigured()
    ? createTranscriptionAdapter()
    : null;
  const voiceConsumer = new Worker<VoiceJob>(
    VOICE_QUEUE,
    async (job) =>
      processVoiceJob(
        db,
        audioStorage,
        transcriptionAi,
        job.data,
        documentStorage,
      ),
    { connection: { url: readRedisUrl(process.env) }, concurrency: 1 },
  );
  voiceConsumer.on('failed', (job) => {
    console.error('Voice job failed');
    if (!job || job.attemptsMade < (job.opts.attempts ?? 1)) return;
    if (job.data.action === 'transcribe') {
      void db.attachment
        .updateMany({
          where: {
            id: job.data.attachmentId,
            userId: job.data.userId,
            status: 'PENDING',
          },
          data: { status: 'FAILED' },
        })
        .catch(() => console.error('Could not record transcription failure'));
    }
  });
  summaryConsumer?.on('failed', (job) => {
    console.error('Recap job failed');
    if (!job || job.attemptsMade < (job.opts.attempts ?? 1)) return;
    void db.memorySummary
      .updateMany({
        where: {
          id: job.data.summaryId,
          userId: job.data.userId,
          status: 'PENDING',
          updatedAt: new Date(job.data.updatedAt),
        },
        data: { status: 'FAILED' },
      })
      .catch(() => console.error('Could not record recap failure'));
  });
  consumer?.on('failed', (job) => {
    console.error('Indexing job failed');
    if (!job || job.attemptsMade < (job.opts.attempts ?? 1)) return;
    void db.memory
      .updateMany({
        where: {
          id: job.data.memoryId,
          userId: job.data.userId,
          version: job.data.version,
          deletedAt: null,
        },
        data: { indexStatus: 'FAILED' },
      })
      .catch(() => console.error('Could not record indexing failure'));
  });
  let dispatching = false;
  const interval = setInterval(() => {
    if (dispatching) return;
    dispatching = true;
    void dispatcher
      .dispatchPending()
      .catch((error: unknown) =>
        console.error(
          error instanceof Error ? error.message : 'Outbox dispatch failed',
        ),
      )
      .finally(() => {
        dispatching = false;
      });
  }, 5000);
  let processingActions = false;
  const actionInterval = setInterval(() => {
    if (processingActions) return;
    processingActions = true;
    void (async () => {
      await db.reminder.updateMany({
        where: { status: 'SCHEDULED', dueAt: { lte: new Date() } },
        data: { status: 'DUE' },
      });
      await calendar.syncPending();
    })()
      .catch((error: unknown) =>
        console.error(
          error instanceof Error ? error.message : 'Action processing failed',
        ),
      )
      .finally(() => {
        processingActions = false;
      });
  }, 30000);
  let reconciling = false;
  const reconciliationInterval = setInterval(() => {
    if (reconciling) return;
    reconciling = true;
    void reconcileDeletedArtifacts(db, store, audioStorage, 20, documentStorage)
      .catch(() => console.error('Deletion reconciliation failed'))
      .finally(() => {
        reconciling = false;
      });
  }, 60000);
  const shutdown = async () => {
    clearInterval(interval);
    clearInterval(actionInterval);
    clearInterval(reconciliationInterval);
    await consumer?.close();
    await summaryConsumer?.close();
    await voiceConsumer.close();
    await app.close();
  };
  process.once('SIGINT', () => void shutdown());
  process.once('SIGTERM', () => void shutdown());
  await dispatcher.dispatchPending();
  await reconcileDeletedArtifacts(db, store, audioStorage, 20, documentStorage);
}
void bootstrap().catch((error: unknown) => {
  console.error(
    error instanceof Error ? error.message : 'Worker startup failed',
  );
  process.exitCode = 1;
});
