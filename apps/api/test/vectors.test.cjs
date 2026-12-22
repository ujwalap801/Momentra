const assert = require('node:assert/strict');
const test = require('node:test');
const { normalizeEmbedding } = require('../dist/modules/ai/vectors');

test('embeddings are normalized and invalid dimensions fail before indexing', () => {
  assert.deepEqual(normalizeEmbedding([3, 4], 2), [0.6, 0.8]);
  assert.throws(() => normalizeEmbedding([1], 2), /dimension/);
  assert.throws(() => normalizeEmbedding([0, 0], 2), /magnitude/);
});
