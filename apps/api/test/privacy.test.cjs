const test = require('node:test');
const assert = require('node:assert/strict');
const {
  MemoriesService,
} = require('../dist/modules/memories/memories.service.js');

test('deleting a memory scrubs source text and owner-scoped cited replies', async () => {
  const owner = '11111111-1111-4111-8111-111111111111';
  const id = '22222222-2222-4222-8222-222222222222';
  let sourceCleared = false,
    replyCleared = false;
  const events = [];
  const tx = {
    memory: {
      findFirst: async ({ where }) => {
        assert.equal(where.userId, owner);
        return { id, userId: owner, deletedAt: null };
      },
      updateMany: async ({ where, data }) => {
        assert.equal(where.userId, owner);
        sourceCleared = data.content === '' && Boolean(data.deletedAt);
        return { count: 1 };
      },
      findFirstOrThrow: async () => ({ id, version: 2, localDate: null }),
    },
    message: {
      findMany: async ({ where }) => {
        assert.equal(where.userId, owner);
        assert.equal(where.sourceRefs.array_contains[0].memoryId, id);
        return [{ id: 'reply' }];
      },
      updateMany: async ({ where, data }) => {
        assert.equal(where.userId, owner);
        replyCleared =
          data.sourceRefs.length === 0 && !data.content.includes('chai');
        return { count: 1 };
      },
    },
    attachment: { findFirst: async () => null },
    outboxEvent: {
      create: async ({ data }) => {
        events.push(data.type);
      },
    },
  };
  await new MemoriesService({ $transaction: (work) => work(tx) }).remove(
    owner,
    id,
  );
  assert.equal(sourceCleared, true);
  assert.equal(replyCleared, true);
  assert.deepEqual(events, ['memory.delete.requested']);
});
