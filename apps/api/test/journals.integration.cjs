const assert = require('node:assert/strict');
const { randomUUID } = require('node:crypto');
const test = require('node:test');
const { NestFactory } = require('@nestjs/core');
const { DatabaseModule } = require('../dist/modules/database/database.module');
const {
  DatabaseService,
} = require('../dist/modules/database/database.service');
const {
  JournalsService,
} = require('../dist/modules/journals/journals.service');

test('journal dates are validated, owner-scoped and unchanged saves are idempotent', async () => {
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
        const service = new JournalsService({
          $transaction: (fn) => fn(store),
          journalEntry: store.journalEntry,
        });
        assert.throws(() => service.parseContent({ content: '' }), {
          status: 400,
        });
        await assert.rejects(service.get(owner.id, '2026-02-30'), {
          status: 400,
        });
        const content = service.parseContent({
          content: '  Had lunch with Priya.  ',
        });
        const created = await service.save(owner.id, '2026-02-28', content);
        assert.equal(created.memory.content, 'Had lunch with Priya.');
        assert.equal(created.memory.version, 1);
        assert.equal((await service.list(other.id)).length, 0);
        await assert.rejects(service.get(other.id, '2026-02-28'), {
          status: 404,
        });
        const repeated = await service.save(owner.id, '2026-02-28', content);
        assert.equal(repeated.id, created.id);
        assert.equal(repeated.memory.version, 1);
        const edited = await service.save(
          owner.id,
          '2026-02-28',
          'Lunch moved to Saturday.',
        );
        assert.equal(edited.id, created.id);
        assert.equal(edited.memory.version, 2);
        const events = await store.outboxEvent.findMany({
          where: { userId: owner.id },
        });
        assert.deepEqual(
          events.map((event) => event.payload.version),
          [1, 2],
        );
        throw rollback;
      }),
      (error) => error === rollback,
    );
  } finally {
    await app.close();
  }
});
