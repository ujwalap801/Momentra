const assert = require('node:assert/strict');
const test = require('node:test');
const {
  ChatService,
  sourcesStillCurrent,
  isCrisisMessage,
  excerptForQuestion,
} = require('../dist/modules/chat/chat.service');

test('support mode validates intent and gives a deterministic crisis response without AI', async () => {
  const userId = '11111111-1111-4111-8111-111111111111';
  const conversationId = '22222222-2222-4222-8222-222222222222';
  const requestId = '33333333-3333-4333-8333-333333333333';
  const db = {
    conversation: {
      findFirst: async ({ where }) => {
        assert.equal(where.userId, userId);
        return { id: conversationId };
      },
    },
    message: {
      findUnique: async () => null,
      upsert: async ({ create }) =>
        create.role === 'USER'
          ? { id: 'user-message', ...create }
          : { id: 'assistant-message', ...create },
    },
  };
  const service = new ChatService(db);
  assert.equal(isCrisisMessage('I want to kill myself'), true);
  assert.equal(isCrisisMessage('How is my portfolio going?'), false);
  assert.throws(
    () =>
      service.parseRequest({ question: 'Hello', requestId, mode: 'THERAPY' }),
    { status: 400 },
  );
  const result = await service.answer(
    userId,
    conversationId,
    service.parseRequest({
      question: 'I want to kill myself',
      requestId,
      mode: 'SUPPORT',
    }),
  );
  assert.match(result.answer, /emergency services/);
  assert.deepEqual(result.sources, []);
});

test('chat rejects invalid input and foreign conversations before any AI call', async () => {
  const owner = '11111111-1111-4111-8111-111111111111';
  const conversationId = '22222222-2222-4222-8222-222222222222';
  const db = {
    conversation: {
      findFirst: async ({ where }) => {
        assert.deepEqual(where, { id: conversationId, userId: owner });
        return null;
      },
    },
  };
  const service = new ChatService(db);
  assert.throws(
    () => service.parseRequest({ question: '', requestId: conversationId }),
    { status: 400 },
  );
  await assert.rejects(
    service.answer(owner, conversationId, {
      question: 'What happened on Sunday?',
      requestId: conversationId,
    }),
    { status: 404 },
  );
});

test('chat rejects citations when a source was deleted or changed', async () => {
  const source = { memoryId: 'memory', version: 2 };
  const db = {
    memory: {
      findMany: async ({ where }) => {
        assert.equal(where.userId, 'owner');
        assert.equal(where.deletedAt, null);
        return [{ id: 'memory', version: 3 }];
      },
    },
  };
  assert.equal(await sourcesStillCurrent(db, 'owner', [source]), false);
  db.memory.findMany = async () => [];
  assert.equal(await sourcesStillCurrent(db, 'owner', [source]), false);
  db.memory.findMany = async () => [{ id: 'memory', version: 2 }];
  assert.equal(await sourcesStillCurrent(db, 'owner', [source]), true);
});

test('chat accepts only an indexed document owned by the user as an attachment', async () => {
  const owner = '11111111-1111-4111-8111-111111111111';
  const conversationId = '22222222-2222-4222-8222-222222222222';
  const memoryId = '33333333-3333-4333-8333-333333333333';
  const db = {
    conversation: { findFirst: async () => ({ id: conversationId }) },
    message: { findUnique: async () => null },
    memory: {
      findFirst: async ({ where }) => {
        assert.deepEqual(where, {
          id: memoryId,
          userId: owner,
          kind: 'DOCUMENT',
          deletedAt: null,
          indexStatus: 'INDEXED',
        });
        return null;
      },
    },
  };
  const service = new ChatService(db);
  await assert.rejects(
    service.answer(
      owner,
      conversationId,
      service.parseRequest({
        question: 'Summarize this file',
        requestId: '44444444-4444-4444-8444-444444444444',
        attachedMemoryId: memoryId,
      }),
    ),
    { name: 'NotFoundException' },
  );
});

test('chat rejects request ID reuse with a different attached document', async () => {
  const owner = '11111111-1111-4111-8111-111111111111';
  const conversationId = '22222222-2222-4222-8222-222222222222';
  const requestId = '44444444-4444-4444-8444-444444444444';
  const service = new ChatService({
    conversation: { findFirst: async () => ({ id: conversationId }) },
    message: {
      findUnique: async () => ({
        id: 'message',
        userId: owner,
        content: 'Summarize this file',
        mode: 'ANSWER',
        sourceRefs: [
          { memoryId: '33333333-3333-4333-8333-333333333333', version: 1 },
        ],
      }),
    },
  });
  await assert.rejects(
    service.answer(
      owner,
      conversationId,
      service.parseRequest({
        question: 'Summarize this file',
        requestId,
        attachedMemoryId: '55555555-5555-4555-8555-555555555555',
      }),
    ),
    { name: 'BadRequestException' },
  );
});

test('attached document excerpt selects a bounded relevant section', () => {
  const content = `${'Unrelated introduction. '.repeat(260)}\nPriya recommended coffee in Indiranagar and a morning walk.`;
  const excerpt = excerptForQuestion(
    content,
    'What did Priya recommend in Indiranagar?',
    500,
  );
  assert.ok(excerpt.length <= 500);
  assert.match(excerpt, /Priya recommended coffee/);
});
