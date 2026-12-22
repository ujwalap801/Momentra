const test = require('node:test');
const assert = require('node:assert/strict');
const { Buffer } = require('node:buffer');
const { URLSearchParams } = require('node:url');
const {
  DocumentService,
  extractDocumentText,
} = require('../dist/modules/memories/document.service.js');
const { processVoiceJob } = require('../dist/worker/voice.processor.js');
const {
  CloudinaryDocumentStorage,
} = require('../dist/modules/media/cloudinary-document-storage.js');

function samplePdf() {
  const stream = 'BT /F1 12 Tf 40 100 Td (Hello Momentra) Tj ET';
  const objects = [
    '<< /Type /Catalog /Pages 2 0 R >>',
    '<< /Type /Pages /Kids [3 0 R] /Count 1 >>',
    '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 200 200] /Resources << /Font << /F1 4 0 R >> >> /Contents 5 0 R >>',
    '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>',
    `<< /Length ${Buffer.byteLength(stream)} >>\nstream\n${stream}\nendstream`,
  ];
  let pdf = '%PDF-1.4\n';
  const offsets = [0];
  objects.forEach((object, index) => {
    offsets.push(Buffer.byteLength(pdf));
    pdf += `${index + 1} 0 obj\n${object}\nendobj\n`;
  });
  const xref = Buffer.byteLength(pdf);
  pdf += `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n`;
  for (const offset of offsets.slice(1))
    pdf += `${String(offset).padStart(10, '0')} 00000 n \n`;
  pdf += `trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF`;
  return Buffer.from(pdf);
}

test('document extraction accepts UTF-8 text and extracts PDF text', async () => {
  assert.equal(
    await extractDocumentText(
      Buffer.from('Dad shared a chai recipe'),
      'text/plain',
    ),
    'Dad shared a chai recipe',
  );
  assert.match(
    await extractDocumentText(samplePdf(), 'application/pdf'),
    /Hello Momentra/,
  );
  await assert.rejects(
    extractDocumentText(Buffer.from('not a pdf'), 'application/pdf'),
    { name: 'BadRequestException' },
  );
});

test('document upload reuses an owner-scoped request only for the same file', async () => {
  const calls = [];
  const buffer = Buffer.from('A private note');
  const digest = require('node:crypto')
    .createHash('sha256')
    .update(buffer)
    .digest('hex');
  const db = {
    attachment: {
      findUnique: async (query) => {
        calls.push(query);
        return {
          sha256: digest,
          filename: 'note.txt',
          memory: { id: 'memory-a', deletedAt: null },
        };
      },
    },
  };
  const service = new DocumentService(db);
  const input = service.parseRequest({
    requestId: '00000000-0000-4000-8000-000000000001',
    filename: 'note.txt',
  });
  const result = await service.create('owner-a', input, {
    buffer,
    size: buffer.length,
    mimetype: 'text/plain',
  });
  assert.equal(result.id, 'memory-a');
  assert.equal(calls[0].where.userId_requestId.userId, 'owner-a');
  await assert.rejects(
    service.create(
      'owner-a',
      { ...input, filename: 'other.txt' },
      { buffer, size: buffer.length, mimetype: 'text/plain' },
    ),
    { name: 'ConflictException' },
  );
});

test('deleted document uses raw storage cleanup and marks only the owner attachment', async () => {
  const calls = [];
  const db = {
    attachment: {
      findFirst: async ({ where }) => {
        assert.equal(where.userId, 'owner-a');
        return {
          id: 'attachment-a',
          publicId: 'momentra/documents/owner-a/file.pdf',
          status: 'READY',
          memory: { kind: 'DOCUMENT', deletedAt: new Date() },
        };
      },
      updateMany: async ({ where, data }) => {
        calls.push(['mark', where.userId, data.status]);
      },
    },
  };
  await processVoiceJob(
    db,
    {
      remove: async () => {
        throw new Error('audio storage should not be used');
      },
    },
    null,
    { attachmentId: 'attachment-a', userId: 'owner-a', action: 'delete' },
    {
      remove: async (id) => {
        calls.push(['raw', id]);
      },
    },
  );
  assert.deepEqual(calls, [
    ['raw', 'momentra/documents/owner-a/file.pdf'],
    ['mark', 'owner-a', 'DELETED'],
  ]);
});

test('document storage uses authenticated raw Cloudinary operations', async () => {
  const originalFetch = globalThis.fetch;
  const calls = [];
  globalThis.fetch = async (url, options) => {
    calls.push({ url: String(url), options });
    return {
      ok: true,
      json: async () =>
        String(url).endsWith('/raw/upload')
          ? {
              asset_id: 'synthetic-asset',
              public_id: options.body.get('public_id'),
            }
          : { result: 'ok' },
    };
  };
  try {
    const storage = new CloudinaryDocumentStorage({
      CLOUDINARY_CLOUD_NAME: 'demo',
      CLOUDINARY_API_KEY: 'key',
      CLOUDINARY_API_SECRET: 'secret',
    });
    const publicId = 'momentra/documents/owner/file.txt';
    assert.deepEqual(
      await storage.upload(
        Buffer.from('Synthetic note'),
        'text/plain',
        publicId,
      ),
      { assetId: 'synthetic-asset', publicId },
    );
    await storage.remove(publicId);
    assert.match(calls[0].url, /\/raw\/upload$/);
    assert.equal(calls[0].options.body.get('type'), 'authenticated');
    assert.match(calls[1].url, /\/raw\/destroy$/);
    assert.equal(
      new URLSearchParams(calls[1].options.body).get('type'),
      'authenticated',
    );
  } finally {
    globalThis.fetch = originalFetch;
  }
});
