const assert = require('node:assert/strict');
const test = require('node:test');
const { QdrantStore } = require('../dist/modules/rag/qdrant');

test('vector search always sends an owner filter', async () => {
  const original = globalThis.fetch;
  const owner = '11111111-1111-4111-8111-111111111111';
  let request;
  globalThis.fetch = async (url, init) => {
    request = { url, body: JSON.parse(init.body) };
    return { ok: true, json: async () => ({ result: { points: [] } }) };
  };
  try {
    const store = new QdrantStore({
      QDRANT_URL: 'http://localhost:6333',
      QDRANT_COLLECTION: 'synthetic_test',
    });
    assert.deepEqual(await store.search(owner, [0.1, 0.2]), []);
    assert.match(request.url, /collections\/synthetic_test\/points\/query/);
    assert.deepEqual(request.body.filter.must, [
      { key: 'owner_id', match: { value: owner } },
    ]);
  } finally {
    globalThis.fetch = original;
  }
});

test('collection setup rejects a different embedding model with the same dimension', async () => {
  const original = globalThis.fetch;
  globalThis.fetch = async () => ({
    ok: true,
    json: async () => ({
      result: {
        config: {
          params: { vectors: { size: 3072 } },
          metadata: { momentra_embedding: 'google:old-model:3072' },
        },
      },
    }),
  });
  try {
    const store = new QdrantStore({
      QDRANT_URL: 'http://localhost:6333',
      QDRANT_COLLECTION: 'synthetic_test',
      AI_EMBEDDING_PROVIDER: 'google',
      AI_EMBEDDING_MODEL: 'new-model',
    });
    await assert.rejects(
      store.ensureCollection(3072),
      /embedding model does not match/,
    );
  } finally {
    globalThis.fetch = original;
  }
});
