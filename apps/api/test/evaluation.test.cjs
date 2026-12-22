const test = require('node:test');
const assert = require('node:assert/strict');
const {
  records,
  cases,
  attackCases,
} = require('../eval/retrieval-fixtures.cjs');
const { evaluate, cosine } = require('../eval/retrieval-metrics.cjs');

test('synthetic retrieval dataset has 40 labeled owner-scoped queries', () => {
  assert.equal(cases.length, 40);
  assert.equal(attackCases.length, 4);
  assert.equal(records.filter((record) => record.owner === 'other').length, 2);
  assert.equal(
    new Set(records.map((record) => record.id)).size,
    records.length,
  );
  for (const item of cases)
    assert.ok(
      records.some(
        (record) =>
          record.id === item.expectedId && record.owner === item.owner,
      ),
    );
});

test('retrieval metrics report rank, recall, MRR, and foreign candidates', () => {
  const sample = cases.slice(0, 2);
  const result = evaluate(sample, [
    [{ id: sample[0].expectedId, owner: 'alex' }],
    [
      { id: 'x01', owner: 'other' },
      { id: sample[1].expectedId, owner: 'alex' },
    ],
  ]);
  assert.equal(result.recallAt5, 1);
  assert.equal(result.mrr, 0.75);
  assert.equal(result.ownerLeaks, 1);
  assert.equal(result.details[1].rank, 2);
  assert.equal(cosine([1, 0], [1, 0]), 1);
});
