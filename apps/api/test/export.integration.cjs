const test = require('node:test');
const assert = require('node:assert/strict');
const { randomUUID } = require('node:crypto');
const { NestFactory } = require('@nestjs/core');
const { DatabaseModule } = require('../dist/modules/database/database.module');
const {
  DatabaseService,
} = require('../dist/modules/database/database.service');
const { ExportService } = require('../dist/modules/auth/export.service');

test('account export reads only owner records and excludes integration credentials', async () => {
  const app = await NestFactory.createApplicationContext(DatabaseModule, {
    logger: false,
  });
  const db = app.get(DatabaseService);
  const rollback = new Error('rollback synthetic export');
  try {
    await assert.rejects(
      db.$transaction(async (tx) => {
        const owner = await tx.user.create({
          data: { email: `${randomUUID()}@example.test` },
        });
        const other = await tx.user.create({
          data: { email: `${randomUUID()}@example.test` },
        });
        await tx.memory.create({
          data: { userId: owner.id, content: 'Synthetic personal note' },
        });
        await tx.memory.create({
          data: { userId: other.id, content: 'Foreign private note' },
        });
        await tx.integrationAccount.create({
          data: {
            userId: owner.id,
            provider: 'google-calendar',
            scopes: 'calendar.events',
            encryptedTokens: 'synthetic-secret',
          },
        });
        const service = new ExportService({ $transaction: (work) => work(tx) });
        const result = await service.export(owner.id);
        assert.equal(result.memories.length, 1);
        assert.equal(result.memories[0].content, 'Synthetic personal note');
        assert.equal(
          JSON.stringify(result).includes('Foreign private note'),
          false,
        );
        assert.equal(
          JSON.stringify(result).includes('synthetic-secret'),
          false,
        );
        throw rollback;
      }),
      (error) => error === rollback,
    );
  } finally {
    await app.close();
  }
});
