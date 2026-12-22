const test = require('node:test');
const assert = require('node:assert/strict');
const {
  lexicalRank,
  reciprocalRankFusion,
} = require('../dist/modules/rag/hybrid-comparison.js');

test('lexical ranking scopes corpus before scoring and returns no foreign memory', () => {
  const records = [
    { id: 'mine', owner: 'alex', content: 'Mom enjoys jasmine tea.' },
    {
      id: 'foreign',
      owner: 'other',
      content: 'Mom enjoys jasmine tea and jasmine cake.',
    },
  ];
  const result = lexicalRank('alex', 'jasmine tea', records);
  assert.deepEqual(
    result.map((item) => item.id),
    ['mine'],
  );
  assert.equal(lexicalRank('alex', 'passport', records).length, 0);
});

test('reciprocal rank fusion combines lists and rejects foreign and duplicate hits', () => {
  const result = reciprocalRankFusion('alex', [
    [
      { id: 'a', owner: 'alex', score: 0.9 },
      { id: 'foreign', owner: 'other', score: 0.8 },
      { id: 'b', owner: 'alex', score: 0.7 },
    ],
    [
      { id: 'b', owner: 'alex', score: 10 },
      { id: 'b', owner: 'alex', score: 9 },
      { id: 'a', owner: 'alex', score: 8 },
    ],
  ]);
  assert.deepEqual(
    result.map((item) => item.id),
    ['a', 'b'],
  );
  assert.ok(result.every((item) => item.owner === 'alex'));
  assert.throws(() => reciprocalRankFusion('alex', [], 0));
});
