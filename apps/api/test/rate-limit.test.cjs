const test = require('node:test');
const assert = require('node:assert/strict');
const {
  RateLimitService,
} = require('../dist/modules/security/rate-limit.service.js');
const {
  RateLimitGuard,
} = require('../dist/modules/security/rate-limit.guard.js');

test('rate limit uses a per-user category key and returns 429 at the boundary', async () => {
  const service = new RateLimitService();
  let count = 0;
  service.client = {
    eval: async (_script, keyCount, key, seconds) => {
      assert.equal(keyCount, 1);
      assert.equal(key, 'momentra:rate:chat:synthetic-user');
      assert.equal(seconds, 60);
      return ++count;
    },
  };
  for (let i = 0; i < 10; i++) await service.consume('synthetic-user', 'chat');
  await assert.rejects(service.consume('synthetic-user', 'chat'), {
    status: 429,
  });
});

test('rate limit fails closed when Redis is unavailable', async () => {
  const service = new RateLimitService();
  service.client = {
    eval: async () => {
      throw new Error('offline');
    },
  };
  await assert.rejects(service.consume('synthetic-user', 'calendar'), {
    status: 503,
  });
});

test('guard consumes only marked authenticated actions', async () => {
  const calls = [];
  const guard = new RateLimitGuard(
    { get: () => 'reminder' },
    { consume: async (...args) => calls.push(args) },
  );
  const context = {
    getHandler: () => () => {},
    switchToHttp: () => ({ getRequest: () => ({ userId: 'owner' }) }),
  };
  assert.equal(await guard.canActivate(context), true);
  assert.deepEqual(calls, [['owner', 'reminder']]);
});
