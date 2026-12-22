const assert = require('node:assert/strict');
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

test('memory writes are owner-scoped, versioned, and emit one event per change', async () => {
  const app = await NestFactory.createApplicationContext(DatabaseModule, {
    logger: false,
  });
  const rollback = new Error('rollback synthetic fixture');
  try {
    await assert.rejects(
      app.get(DatabaseService).$transaction(async (store) => {
        const first = await store.user.create({
          data: { email: `${randomUUID()}@example.test` },
        });
        const second = await store.user.create({
          data: { email: `${randomUUID()}@example.test` },
        });
        const service = new MemoriesService({
          $transaction: (fn) => fn(store),
          memory: store.memory,
        });
        const created = await service.create(
          first.id,
          service.parseCreate({
            content: '  Called Mom about Sunday lunch.  ',
          }),
        );
        assert.equal(created.content, 'Called Mom about Sunday lunch.');
        assert.equal(created.version, 1);
        assert.equal((await service.list(second.id)).length, 0);
        await assert.rejects(service.get(second.id, created.id), {
          status: 404,
        });
        await assert.rejects(
          service.update(second.id, created.id, { content: 'Changed' }),
          { status: 404 },
        );
        const edited = await service.update(
          first.id,
          created.id,
          service.parseUpdate({ content: 'Lunch moved to Saturday.' }),
        );
        assert.equal(edited.version, 2);
        const conversation = await store.conversation.create({
          data: { userId: first.id, title: 'Synthetic lunch chat' },
        });
        const citedReply = await store.message.create({
          data: {
            userId: first.id,
            conversationId: conversation.id,
            role: 'ASSISTANT',
            content: 'Lunch moved to Saturday [1].',
            sourceRefs: [{ memoryId: created.id, version: 2 }],
          },
        });
        await service.remove(first.id, created.id);
        await service.remove(first.id, created.id);
        assert.equal((await service.list(first.id)).length, 0);
        assert.equal(
          (await store.memory.findUniqueOrThrow({ where: { id: created.id } }))
            .content,
          '',
        );
        const scrubbedReply = await store.message.findUniqueOrThrow({
          where: { id: citedReply.id },
        });
        assert.equal(
          scrubbedReply.content,
          'A source for this answer was deleted.',
        );
        assert.deepEqual(scrubbedReply.sourceRefs, []);
        const events = await store.outboxEvent.findMany({
          where: { userId: first.id },
          orderBy: { createdAt: 'asc' },
        });
        assert.deepEqual(
          events.map((event) => event.type),
          [
            'memory.index.requested',
            'memory.index.requested',
            'memory.delete.requested',
          ],
        );
        assert.deepEqual(
          events.map((event) => event.payload.version),
          [1, 2, 3],
        );
        throw rollback;
      }),
      (error) => error === rollback,
    );
  } finally {
    await app.close();
  }
});
