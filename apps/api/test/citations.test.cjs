const assert = require('node:assert/strict');
const test = require('node:test');
const { citedSources } = require('../dist/modules/rag/citations');

test('citations must refer only to retrieved evidence', () => {
  const evidence = [
    {
      memoryId: 'synthetic-id',
      version: 2,
      content: 'Lunch on Sunday',
      score: 0.9,
    },
  ];
  assert.deepEqual(citedSources('We planned lunch [1].', evidence), [
    { memoryId: 'synthetic-id', version: 2 },
  ]);
  assert.equal(citedSources('We planned lunch.', evidence), null);
  assert.equal(citedSources('We planned lunch [2].', evidence), null);
});
