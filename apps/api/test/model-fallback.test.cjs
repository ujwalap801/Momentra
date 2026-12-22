const assert = require('node:assert/strict');
const test = require('node:test');
const {
  runWithModelFallback,
  GenerationUnavailableError,
} = require('../dist/modules/ai/model-fallback');

test('generation falls back on a rate limit and stops after a successful model', async () => {
  const attempted = [];
  const result = await runWithModelFallback(
    ['primary', 'secondary'],
    async (model) => {
      attempted.push(model);
      if (model === 'primary') throw { statusCode: 429 };
      return 'A cited answer [1]';
    },
  );
  assert.equal(result, 'A cited answer [1]');
  assert.deepEqual(attempted, ['primary', 'secondary']);
});

test('generation does not retry invalid credentials', async () => {
  const attempted = [];
  await assert.rejects(
    runWithModelFallback(['primary', 'secondary'], async (model) => {
      attempted.push(model);
      throw { statusCode: 401 };
    }),
    { statusCode: 401 },
  );
  assert.deepEqual(attempted, ['primary']);
});

test('generation reports controlled unavailability when every model fails', async () => {
  await assert.rejects(
    runWithModelFallback(['primary', 'secondary'], async () => {
      throw { statusCode: 503 };
    }),
    GenerationUnavailableError,
  );
});
