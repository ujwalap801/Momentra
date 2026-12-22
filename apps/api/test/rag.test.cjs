const assert = require('node:assert/strict');
const test = require('node:test');
const { chunkText } = require('../dist/modules/rag/chunk');
const { chunkPointId } = require('../dist/modules/rag/point-id');
const { hydrateEvidence } = require('../dist/modules/rag/retrieval');

test('chunking is bounded and deterministic', () => {
  const content = 'Called Mom about lunch. '.repeat(100);
  const chunks = chunkText(content, 300, 30);
  assert.ok(chunks.length > 1);
  assert.ok(chunks.every((chunk) => chunk.text.length <= 300));
  assert.deepEqual(chunks, chunkText(content, 300, 30));
  assert.equal(chunkPointId('memory', 1, 0), chunkPointId('memory', 1, 0));
  assert.notEqual(chunkPointId('memory', 1, 0), chunkPointId('memory', 2, 0));
});

test('hydration rejects foreign, deleted, stale, and duplicate vector hits', async () => {
  const owner = '11111111-1111-4111-8111-111111111111';
  const other = '22222222-2222-4222-8222-222222222222';
  const good = '33333333-3333-4333-8333-333333333333';
  const stale = '44444444-4444-4444-8444-444444444444';
  const db = {
    memory: {
      findMany: async ({ where }) => {
        assert.equal(where.userId, owner);
        assert.equal(where.deletedAt, null);
        return [
          { id: good, version: 2, content: 'Sunday lunch', userId: owner },
          { id: stale, version: 3, content: 'New text', userId: owner },
        ];
      },
    },
  };
  const point = (id, indexedOwner, version) => ({
    id: good,
    score: 0.9,
    payload: { owner_id: indexedOwner, memory_id: id, version, ordinal: 0 },
  });
  const result = await hydrateEvidence(db, owner, [
    point(good, other, 2),
    point(stale, owner, 2),
    point(good, owner, 2),
    point(good, owner, 2),
  ]);
  assert.deepEqual(result, [
    { memoryId: good, version: 2, content: 'Sunday lunch', score: 0.9 },
  ]);
});
