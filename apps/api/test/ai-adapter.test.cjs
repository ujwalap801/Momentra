const assert = require('node:assert/strict');
const test = require('node:test');
const {
  createEmbeddingAdapter,
  createGenerationAdapter,
} = require('../dist/modules/ai/adapter-registry');

test('provider selection and model IDs come from environment settings', () => {
  const embedding = createEmbeddingAdapter({
    AI_EMBEDDING_PROVIDER: 'google',
    AI_EMBEDDING_MODEL: 'synthetic-embedding-model',
    AI_EMBEDDING_API_KEY: 'synthetic-key',
    AI_EMBEDDING_DIMENSION: '768',
  });
  assert.equal(embedding.dimension, 768);
  assert.equal(typeof embedding.embedQuery, 'function');
  assert.equal(
    typeof createGenerationAdapter({
      AI_GENERATION_PROVIDER: 'google',
      AI_GENERATION_MODEL: 'synthetic-generation-model',
      AI_GENERATION_API_KEY: 'synthetic-key',
    }).answer,
    'function',
  );
  assert.throws(
    () =>
      createEmbeddingAdapter({
        AI_EMBEDDING_PROVIDER: 'unsupported',
        AI_EMBEDDING_MODEL: 'test',
        AI_EMBEDDING_API_KEY: 'synthetic-key',
        AI_EMBEDDING_DIMENSION: '768',
      }),
    /Unsupported embedding provider/,
  );
});
