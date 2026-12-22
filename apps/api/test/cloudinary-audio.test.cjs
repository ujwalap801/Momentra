const assert = require('node:assert/strict');
const { Buffer } = require('node:buffer');
const { createHash } = require('node:crypto');
const test = require('node:test');
const {
  CloudinaryAudioStorage,
} = require('../dist/modules/media/cloudinary-storage');

test('audio storage signs authenticated operations without exposing the secret', async () => {
  const originalFetch = globalThis.fetch;
  const requests = [];
  globalThis.fetch = async (input, init) => {
    const url = String(input);
    requests.push({ url, init });
    if (url.endsWith('/video/upload')) {
      const form = init.body;
      assert.equal(form.get('type'), 'authenticated');
      assert.equal(form.get('overwrite'), 'false');
      assert.equal(form.get('api_key'), 'synthetic-key');
      assert.equal(
        form.get('signature'),
        createHash('sha1')
          .update(
            `overwrite=false&public_id=synthetic/voice&timestamp=${form.get('timestamp')}&type=authenticatedsynthetic-secret`,
          )
          .digest('hex'),
      );
      return globalThis.Response.json({
        asset_id: 'synthetic-asset',
        public_id: 'synthetic/voice',
      });
    }
    if (url.includes('/asset/download'))
      return new globalThis.Response(Buffer.from('synthetic audio'));
    return globalThis.Response.json({ result: 'ok' });
  };
  try {
    const storage = new CloudinaryAudioStorage({
      CLOUDINARY_CLOUD_NAME: 'synthetic-cloud',
      CLOUDINARY_API_KEY: 'synthetic-key',
      CLOUDINARY_API_SECRET: 'synthetic-secret',
    });
    assert.deepEqual(
      await storage.upload(
        Buffer.from('synthetic audio'),
        'audio/webm',
        'synthetic/voice',
      ),
      { assetId: 'synthetic-asset', publicId: 'synthetic/voice' },
    );
    assert.equal(
      (await storage.download('synthetic-asset')).toString(),
      'synthetic audio',
    );
    await storage.remove('synthetic/voice');
    assert.equal(requests.length, 3);
    assert.ok(requests.every(({ url }) => !url.includes('synthetic-secret')));
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test('audio storage upload errors include HTTP status and redacted detail', async () => {
  const originalFetch = globalThis.fetch;
  globalThis.fetch = async () =>
    globalThis.Response.json(
      {
        error: {
          message: 'Invalid signature for synthetic-key / synthetic-secret',
        },
      },
      { status: 401 },
    );
  try {
    const storage = new CloudinaryAudioStorage({
      CLOUDINARY_CLOUD_NAME: 'synthetic-cloud',
      CLOUDINARY_API_KEY: 'synthetic-key',
      CLOUDINARY_API_SECRET: 'synthetic-secret',
    });
    await assert.rejects(
      storage.upload(
        Buffer.from('synthetic audio'),
        'audio/webm',
        'synthetic/voice',
      ),
      (error) => {
        assert.match(error.message, /401: Invalid signature/);
        assert.ok(!error.message.includes('synthetic-key'));
        assert.ok(!error.message.includes('synthetic-secret'));
        return true;
      },
    );
  } finally {
    globalThis.fetch = originalFetch;
  }
});
