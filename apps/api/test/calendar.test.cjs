const test = require('node:test');
const assert = require('node:assert/strict');
const {
  CalendarService,
} = require('../dist/modules/calendar/calendar.service.js');

test('calendar proposal requires connection and validates linked reminder owner', async () => {
  const db = {
    integrationAccount: { findUnique: async () => ({ id: 'connected' }) },
    reminder: { findFirst: async () => null },
  };
  const service = new CalendarService(db);
  const input = service.parseProposal({
    requestId: '00000000-0000-4000-8000-000000000003',
    title: 'Family dinner',
    startAt: '2027-01-01T18:00:00Z',
    endAt: '2027-01-01T19:00:00Z',
    timezone: 'UTC',
    reminderId: '00000000-0000-4000-8000-000000000004',
  });
  await assert.rejects(service.propose('owner', input), {
    name: 'NotFoundException',
  });
  db.integrationAccount.findUnique = async () => null;
  await assert.rejects(
    service.propose('owner', { ...input, reminderId: null }),
    { name: 'ConflictException' },
  );
});

test('confirmation uses owner-scoped proposal and stable upsert operation', async () => {
  let calls = 0;
  const stored = { id: 'event', status: 'PENDING' };
  const db = {
    integrationAccount: { findUnique: async () => ({ id: 'connected' }) },
    actionProposal: {
      findFirst: async ({ where }) =>
        where.userId === 'owner'
          ? {
              id: 'proposal',
              status: 'PENDING',
              expiresAt: new Date(Date.now() + 60_000),
              payload: { title: 'Family dinner' },
            }
          : null,
    },
    $transaction: async (work) =>
      work({
        calendarEvent: {
          upsert: async ({ where, create }) => {
            assert.equal(where.proposalId, 'proposal');
            assert.equal(create.userId, 'owner');
            calls++;
            return stored;
          },
        },
        actionProposal: { update: async () => ({}) },
      }),
  };
  const service = new CalendarService(db);
  await assert.rejects(service.confirm('foreign', 'proposal'), {
    name: 'NotFoundException',
  });
  assert.equal((await service.confirm('owner', 'proposal')).id, 'event');
  assert.equal(calls, 1);
});

test('calendar sync records safe Google error reason on lookup 403', async () => {
  const originalFetch = globalThis.fetch;
  let recordedError = null;
  const db = {
    calendarEvent: {
      findMany: async () => [
        {
          id: 'event-1',
          userId: 'owner',
          externalId: 'a'.repeat(64),
          operationId: '00000000-0000-4000-8000-000000000005',
          proposal: {
            payload: {
              title: 'Synthetic event',
              description: '',
              startAt: '2027-01-01T18:00:00Z',
              endAt: '2027-01-01T19:00:00Z',
              timezone: 'UTC',
            },
          },
        },
      ],
      update: async ({ data }) => {
        recordedError = data.error;
        return {};
      },
    },
  };
  const service = new CalendarService(db);
  service.accessToken = async () => 'synthetic-token';
  globalThis.fetch = async () =>
    globalThis.Response.json(
      {
        error: {
          code: 403,
          status: 'PERMISSION_DENIED',
          errors: [{ reason: 'accessNotConfigured' }],
        },
      },
      { status: 403 },
    );
  try {
    await service.syncPending();
    assert.equal(
      recordedError,
      'Calendar lookup failed (403: accessNotConfigured)',
    );
  } finally {
    globalThis.fetch = originalFetch;
  }
});
