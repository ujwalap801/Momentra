const test = require('node:test');
const assert = require('node:assert/strict');
const { ExportService } = require('../dist/modules/auth/export.service.js');

test('account export scopes every collection and omits secrets', async () => {
  const owner = '11111111-1111-4111-8111-111111111111';
  const seen = [];
  const tx = new Proxy(
    {},
    {
      get(_target, key) {
        if (key === 'user')
          return {
            findUnique: async ({ where, select }) => {
              assert.equal(where.id, owner);
              assert.equal(select.email, true);
              assert.equal(select.authSessions, undefined);
              return { id: owner, email: 'synthetic@example.test' };
            },
          };
        return {
          findMany: async ({ where }) => {
            assert.equal(where.userId, owner);
            seen.push(key);
            return [];
          },
        };
      },
    },
  );
  const service = new ExportService({ $transaction: (work) => work(tx) });
  const result = await service.export(owner);
  assert.equal(result.format, 'momentra-export-v1');
  assert.equal(seen.length, 11);
  assert.equal(JSON.stringify(result).includes('encryptedTokens'), false);
});
