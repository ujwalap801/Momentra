const test = require('node:test');
const assert = require('node:assert/strict');
const {
  SearchController,
} = require('../dist/modules/search/search.controller.js');

test('search scopes both queries to the authenticated owner and excludes deleted memories', async () => {
  const calls = [];
  const db = {
    memory: {
      findMany: async (args) => {
        calls.push(['memory', args]);
        return [];
      },
    },
    person: {
      findMany: async (args) => {
        calls.push(['person', args]);
        return [];
      },
    },
  };
  const controller = new SearchController(db);
  assert.deepEqual(await controller.search({ userId: 'owner-a' }, '  chai  '), {
    memories: [],
    people: [],
  });
  assert.equal(calls[0][1].where.userId, 'owner-a');
  assert.equal(calls[0][1].where.deletedAt, null);
  assert.equal(calls[0][1].where.content.contains, 'chai');
  assert.equal(calls[1][1].where.userId, 'owner-a');
  assert.equal(calls[1][1].where.OR[0].name.contains, 'chai');
  await assert.rejects(controller.search({ userId: 'owner-a' }, 'a'), {
    name: 'BadRequestException',
  });
});
