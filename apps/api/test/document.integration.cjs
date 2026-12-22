const test = require('node:test');
const assert = require('node:assert/strict');
const { Buffer } = require('node:buffer');
const { randomUUID } = require('node:crypto');
const { NestFactory } = require('@nestjs/core');
const { DatabaseModule } = require('../dist/modules/database/database.module');
const {
  DatabaseService,
} = require('../dist/modules/database/database.service');
const {
  DocumentService,
} = require('../dist/modules/memories/document.service');
const {
  MemoriesService,
} = require('../dist/modules/memories/memories.service');

test('private text document creates an owner-scoped memory and deletion queues artifact cleanup', async () => {
  const app = await NestFactory.createApplicationContext(DatabaseModule, {
    logger: false,
  });
  const originalFetch = globalThis.fetch;
  const previous = {
    CLOUDINARY_CLOUD_NAME: process.env.CLOUDINARY_CLOUD_NAME,
    CLOUDINARY_API_KEY: process.env.CLOUDINARY_API_KEY,
    CLOUDINARY_API_SECRET: process.env.CLOUDINARY_API_SECRET,
  };
  process.env.CLOUDINARY_CLOUD_NAME = 'synthetic';
  process.env.CLOUDINARY_API_KEY = 'synthetic-key';
  process.env.CLOUDINARY_API_SECRET = 'synthetic-secret';
  globalThis.fetch = async (_url, options) => ({
    ok: true,
    json: async () => ({
      asset_id: `asset-${randomUUID()}`,
      public_id: options.body.get('public_id'),
    }),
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
        const db = {
          attachment: store.attachment,
          $transaction: (fn) => fn(store),
        };
        const documents = new DocumentService(db);
        const memories = new MemoriesService({ ...db, memory: store.memory });
        const input = documents.parseRequest({
          requestId: randomUUID(),
          filename: 'trip.txt',
        });
        const buffer = Buffer.from('Priya suggested coffee in Indiranagar.');
        const created = await documents.create(owner.id, input, {
          buffer,
          size: buffer.length,
          mimetype: 'text/plain',
        });
        assert.equal(created.kind, 'DOCUMENT');
        assert.equal(
          (await memories.list(owner.id)).some(
            (memory) => memory.id === created.id,
          ),
          true,
        );
        assert.equal(
          (await memories.list(other.id)).some(
            (memory) => memory.id === created.id,
          ),
          false,
        );
        await assert.rejects(documents.download(other.id, created.id), {
          name: 'NotFoundException',
        });
        await memories.remove(owner.id, created.id);
        assert.equal(
          await store.outboxEvent.count({
            where: { userId: owner.id, type: 'voice.delete.requested' },
          }),
          1,
        );
        throw rollback;
      }),
      (error) => error === rollback,
    );
  } finally {
    globalThis.fetch = originalFetch;
    for (const [key, value] of Object.entries(previous)) {
      if (value === undefined) delete process.env[key];
      else process.env[key] = value;
    }
    await app.close();
  }
});
