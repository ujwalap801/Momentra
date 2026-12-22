const assert = require('node:assert/strict');
const { Buffer } = require('node:buffer');
const test = require('node:test');
const {
  parseDateRange,
  parseLocalDate,
} = require('../dist/modules/memories/local-date');
const { summaryRange } = require('../dist/modules/summaries/summaries.service');
const { processVoiceJob } = require('../dist/worker/voice.processor');
const { processSummaryJob } = require('../dist/worker/summary.processor');

test('local dates reject invalid calendar days and oversized ranges', () => {
  assert.equal(
    parseLocalDate('2028-02-29').toISOString().slice(0, 10),
    '2028-02-29',
  );
  assert.throws(() => parseLocalDate('2027-02-29'), { status: 400 });
  assert.throws(() => parseDateRange('2026-12-20', '2026-12-01'), {
    status: 400,
  });
  assert.throws(() => parseDateRange('2025-01-01', '2026-12-31'), {
    status: 400,
  });
  assert.equal(
    summaryRange('WEEK', '2026-12-14').end.toISOString().slice(0, 10),
    '2026-12-20',
  );
  assert.equal(
    summaryRange('MONTH', '2028-02-01').end.toISOString().slice(0, 10),
    '2028-02-29',
  );
  assert.throws(() => summaryRange('WEEK', '2026-12-15'), { status: 400 });
});

test('voice transcription checks owner, persists the transcript, and requests indexing once', async () => {
  const owner = '11111111-1111-4111-8111-111111111111';
  const memoryId = '22222222-2222-4222-8222-222222222222';
  const attachmentId = '33333333-3333-4333-8333-333333333333';
  const calls = [];
  const attachment = {
    id: attachmentId,
    userId: owner,
    memoryId,
    assetId: 'synthetic-asset',
    mime: 'audio/webm',
    status: 'PENDING',
    memory: { id: memoryId, version: 1, deletedAt: null },
  };
  const db = {
    attachment: {
      findFirst: async ({ where }) => {
        assert.equal(where.userId, owner);
        return attachment;
      },
    },
    $transaction: async (fn) =>
      fn({
        memory: {
          updateMany: async ({ where, data }) => {
            assert.equal(where.userId, owner);
            assert.equal(data.content, 'Called Mum about Sunday lunch.');
            calls.push('memory');
            return { count: 1 };
          },
        },
        attachment: {
          updateMany: async () => {
            calls.push('attachment');
          },
        },
        outboxEvent: {
          create: async ({ data }) => {
            assert.deepEqual(data.payload, { memoryId, version: 2 });
            calls.push('index');
          },
        },
      }),
  };
  await processVoiceJob(
    db,
    { download: async () => Buffer.from('synthetic audio') },
    { transcribe: async () => 'Called Mum about Sunday lunch.' },
    { attachmentId, userId: owner, action: 'transcribe' },
  );
  assert.deepEqual(calls, ['memory', 'attachment', 'index']);
});

test('recap worker reads bounded dated records and writes only a matching pending job', async () => {
  const owner = '11111111-1111-4111-8111-111111111111';
  const id = '22222222-2222-4222-8222-222222222222';
  const updatedAt = new Date('2026-12-16T00:00:00.000Z');
  const source = {
    id: '33333333-3333-4333-8333-333333333333',
    version: 1,
    content: 'Had lunch with Priya.',
    localDate: new Date('2026-12-15T00:00:00.000Z'),
  };
  let write;
  const db = {
    memorySummary: {
      findFirst: async ({ where }) => {
        assert.equal(where.userId, owner);
        return {
          id,
          userId: owner,
          status: 'PENDING',
          updatedAt,
          periodStart: new Date('2026-12-14T00:00:00.000Z'),
          periodEnd: new Date('2026-12-20T00:00:00.000Z'),
          sourceVersions: [{ id: source.id, version: 1 }],
        };
      },
      updateMany: async (args) => {
        write = args;
      },
    },
    memory: {
      findMany: async ({ where, select }) => {
        assert.equal(where.userId, owner);
        return select ? [{ id: source.id, version: source.version }] : [source];
      },
    },
  };
  await processSummaryJob(
    db,
    {
      summarize: async (_period, sources) => {
        assert.equal(sources[0].date, '2026-12-15');
        return 'Lunch with Priya.';
      },
    },
    { summaryId: id, userId: owner, updatedAt: updatedAt.toISOString() },
  );
  assert.equal(write.data.status, 'READY');
  assert.equal(write.data.content, 'Lunch with Priya.');
});
