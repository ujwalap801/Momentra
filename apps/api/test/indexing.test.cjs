const assert = require('node:assert/strict');
const test = require('node:test');
const { processIndexingJob } = require('../dist/worker/indexing.processor');

test('indexing skips stale versions and uses owner-scoped updates', async () => {
  const owner = '11111111-1111-4111-8111-111111111111';
  const memoryId = '22222222-2222-4222-8222-222222222222';
  const memory = {
    id: memoryId,
    userId: owner,
    content: 'Called Mom about Sunday lunch.',
    version: 2,
    deletedAt: null,
    indexStatus: 'PENDING',
  };
  const updates = [];
  const db = {
    memory: {
      findFirst: async ({ where }) => {
        assert.equal(where.userId, owner);
        return memory;
      },
      updateMany: async (args) => {
        updates.push(args);
        return { count: 1 };
      },
    },
  };
  const calls = [];
  const store = {
    ensureCollection: async (dimension) => calls.push(['ensure', dimension]),
    upsert: async (points) => calls.push(['upsert', points]),
    deleteMemory: async () => calls.push(['delete']),
  };
  const ai = {
    dimension: 768,
    embedDocument: async () => Array(768).fill(0.01),
  };
  await processIndexingJob(db, store, ai, {
    memoryId,
    userId: owner,
    version: 1,
    action: 'index',
  });
  assert.equal(calls.length, 0);
  await processIndexingJob(db, store, ai, {
    memoryId,
    userId: owner,
    version: 2,
    action: 'index',
  });
  assert.equal(calls[0][0], 'ensure');
  assert.equal(calls[1][1][0].payload.owner_id, owner);
  assert.deepEqual(updates[0].where, {
    id: memoryId,
    userId: owner,
    deletedAt: null,
    version: 2,
  });
});
