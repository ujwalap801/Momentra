const assert = require('node:assert/strict');
const test = require('node:test');
process.env.DATABASE_URL =
  'postgresql://momentra:momentra@127.0.0.1:65432/momentra';
process.env.JWT_SECRET = 'test-secret-that-is-at-least-thirty-two-characters';
process.env.GOOGLE_CLIENT_ID = 'test-client-id';
process.env.GOOGLE_CLIENT_SECRET = 'test-client-secret';
process.env.GOOGLE_LOGIN_CALLBACK_URL =
  'http://localhost:3000/api/v1/auth/google/callback';
const { createApi } = require('../dist/main.js');

test('serves health endpoints under /api/v1 and closes cleanly', async () => {
  const app = await createApi();
  let url;

  try {
    await app.listen(0, '127.0.0.1');
    url = await app.getUrl();
    const live = await fetch(`${url}/api/v1/health/live`);
    assert.equal(live.status, 200);
    assert.deepEqual(await live.json(), { status: 'ok' });

    const ready = await fetch(`${url}/api/v1/health/ready`);
    assert.equal(ready.status, 503);

    const unknown = await fetch(`${url}/health/live`);
    assert.equal(unknown.status, 404);
    await unknown.body.cancel();

    const privateMemories = await fetch(`${url}/api/v1/memories`);
    assert.equal(privateMemories.status, 401);
    await privateMemories.body.cancel();

    const mutation = await fetch(`${url}/api/v1/health/ready`, {
      method: 'POST',
    });
    assert.equal(mutation.status, 404);
    await mutation.body.cancel();

    const forbiddenOrigin = await fetch(`${url}/api/v1/memories`, {
      method: 'POST',
      headers: { Origin: 'https://other.example.test' },
    });
    assert.equal(forbiddenOrigin.status, 403);
    await forbiddenOrigin.body.cancel();

    const missingOrigin = await fetch(`${url}/api/v1/memories`, {
      method: 'POST',
      headers: { Cookie: 'mc_access=synthetic-cookie' },
    });
    assert.equal(missingOrigin.status, 403);
    await missingOrigin.body.cancel();

    const sameOriginReferer = await fetch(`${url}/api/v1/memories`, {
      method: 'POST',
      headers: {
        Cookie: 'mc_access=synthetic-cookie',
        Referer: 'http://localhost:5173/app/memories',
      },
    });
    assert.equal(sameOriginReferer.status, 401);
    await sameOriginReferer.body.cancel();

    const crossSite = await fetch(`${url}/api/v1/memories`, {
      method: 'POST',
      headers: {
        Origin: 'http://localhost:5173',
        'Sec-Fetch-Site': 'cross-site',
      },
    });
    assert.equal(crossSite.status, 403);
    await crossSite.body.cancel();
  } finally {
    await app.close();
  }

  assert.equal(app.getHttpServer().listening, false);
});
