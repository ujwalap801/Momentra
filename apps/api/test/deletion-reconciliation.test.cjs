const test = require('node:test');
const assert = require('node:assert/strict');
const {
  reconcileDeletedArtifacts,
} = require('../dist/worker/deletion.reconciler.js');

test('reconciliation retries owner-scoped vector and audio deletion', async () => {
  const owner = '11111111-1111-4111-8111-111111111111';
  const memoryId = '22222222-2222-4222-8222-222222222222';
  const attachmentId = '33333333-3333-4333-8333-333333333333';
  const calls = [];
  const db = {
    memory: {
      findMany: async ({ where }) => {
        assert.deepEqual(where, {
          deletedAt: { not: null },
          indexStatus: { not: 'DELETED' },
        });
        return [{ id: memoryId, userId: owner, version: 3 }];
      },
      findFirst: async ({ where }) => {
        assert.equal(where.userId, owner);
        return {
          id: memoryId,
          userId: owner,
          version: 3,
          deletedAt: new Date(),
          indexStatus: 'PENDING',
        };
      },
      updateMany: async ({ where, data }) => {
        assert.equal(where.userId, owner);
        assert.equal(data.indexStatus, 'DELETED');
        calls.push('vector-marked');
        return { count: 1 };
      },
    },
    attachment: {
      findMany: async ({ where }) => {
        assert.deepEqual(where, {
          memory: { deletedAt: { not: null } },
          status: { not: 'DELETED' },
        });
        return [{ id: attachmentId, userId: owner }];
      },
      findFirst: async ({ where }) => {
        assert.equal(where.userId, owner);
        return {
          id: attachmentId,
          userId: owner,
          publicId: 'synthetic/audio',
          status: 'READY',
          memory: { deletedAt: new Date() },
        };
      },
      updateMany: async ({ where, data }) => {
        assert.equal(where.userId, owner);
        assert.equal(data.status, 'DELETED');
        calls.push('audio-marked');
        return { count: 1 };
      },
    },
  };
  const store = {
    deleteMemory: async (userId, id) => {
      assert.equal(userId, owner);
      assert.equal(id, memoryId);
      calls.push('vector-deleted');
    },
  };
  const storage = {
    remove: async (publicId) => {
      assert.equal(publicId, 'synthetic/audio');
      calls.push('audio-deleted');
    },
  };
  await reconcileDeletedArtifacts(db, store, storage);
  assert.deepEqual(calls, [
    'vector-deleted',
    'vector-marked',
    'audio-deleted',
    'audio-marked',
  ]);
});
