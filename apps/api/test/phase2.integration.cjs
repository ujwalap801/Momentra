const assert = require('node:assert/strict');
const { Buffer } = require('node:buffer');
const { randomUUID } = require('node:crypto');
const test = require('node:test');
const { NestFactory } = require('@nestjs/core');
const { DatabaseModule } = require('../dist/modules/database/database.module');
const {
  DatabaseService,
} = require('../dist/modules/database/database.service');
const {
  MemoriesService,
} = require('../dist/modules/memories/memories.service');
const { processVoiceJob } = require('../dist/worker/voice.processor');
const { processSummaryJob } = require('../dist/worker/summary.processor');

test('dated retrieval, voice transcript, and recap remain owner-scoped in PostgreSQL', async () => {
  const app = await NestFactory.createApplicationContext(DatabaseModule, {
    logger: false,
  });
  const rollback = new Error('rollback synthetic fixture');
  try {
    await assert.rejects(
      app.get(DatabaseService).$transaction(async (store) => {
        const owner = await store.user.create({
          data: { email: `${randomUUID()}@example.test` },
        });
        const other = await store.user.create({
          data: { email: `${randomUUID()}@example.test` },
        });
        const memory = await store.memory.create({
          data: {
            userId: owner.id,
            kind: 'VOICE',
            content: '',
            localDate: new Date('2026-12-15T00:00:00.000Z'),
          },
        });
        const attachment = await store.attachment.create({
          data: {
            userId: owner.id,
            memoryId: memory.id,
            requestId: randomUUID(),
            assetId: randomUUID(),
            publicId: `synthetic/${randomUUID()}`,
            mime: 'audio/webm',
          },
        });
        const db = {
          attachment: store.attachment,
          memory: store.memory,
          memorySummary: store.memorySummary,
          $transaction: (fn) => fn(store),
        };
        await processVoiceJob(
          db,
          { download: async () => Buffer.from('synthetic audio') },
          { transcribe: async () => 'Visited Priya on Tuesday.' },
          {
            attachmentId: attachment.id,
            userId: owner.id,
            action: 'transcribe',
          },
        );
        const memories = new MemoriesService({ memory: store.memory });
        assert.equal(
          (await memories.list(owner.id, '2026-12-15', '2026-12-15')).length,
          1,
        );
        assert.equal(
          (await memories.list(other.id, '2026-12-15', '2026-12-15')).length,
          0,
        );
        assert.equal(
          (await memories.list(owner.id, '2026-12-16', '2026-12-16')).length,
          0,
        );
        assert.equal(
          (await store.attachment.findUnique({ where: { id: attachment.id } }))
            .status,
          'READY',
        );
        const summary = await store.memorySummary.create({
          data: {
            userId: owner.id,
            period: 'WEEK',
            periodStart: new Date('2026-12-14T00:00:00.000Z'),
            periodEnd: new Date('2026-12-20T00:00:00.000Z'),
            sourceVersions: [{ id: memory.id, version: 2 }],
          },
        });
        await processSummaryJob(
          db,
          { summarize: async () => 'Visited Priya on Tuesday.' },
          {
            summaryId: summary.id,
            userId: owner.id,
            updatedAt: summary.updatedAt.toISOString(),
          },
        );
        const saved = await store.memorySummary.findUnique({
          where: { id: summary.id },
        });
        assert.equal(saved.status, 'READY');
        assert.equal(
          (await store.memorySummary.findMany({ where: { userId: other.id } }))
            .length,
          0,
        );
        await new MemoriesService({ $transaction: (fn) => fn(store) }).remove(
          owner.id,
          memory.id,
        );
        const invalidated = await store.memorySummary.findUnique({
          where: { id: summary.id },
        });
        assert.equal(invalidated.status, 'FAILED');
        assert.equal(invalidated.content, '');
        let removedPublicId;
        await processVoiceJob(
          db,
          {
            remove: async (publicId) => {
              removedPublicId = publicId;
            },
          },
          null,
          { attachmentId: attachment.id, userId: owner.id, action: 'delete' },
        );
        assert.equal(removedPublicId, attachment.publicId);
        assert.equal(
          (await store.attachment.findUnique({ where: { id: attachment.id } }))
            .status,
          'DELETED',
        );
        throw rollback;
      }),
      (error) => error === rollback,
    );
  } finally {
    await app.close();
  }
});
