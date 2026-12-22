const test = require('node:test');
const assert = require('node:assert/strict');
const {
  RemindersService,
  nextOccurrence,
} = require('../dist/modules/reminders/reminders.service.js');

test('daily recurrence preserves local wall time across daylight saving change', () => {
  const next = nextOccurrence(
    new Date('2026-03-07T14:00:00Z'),
    'America/New_York',
    'DAILY',
    new Date('2026-03-07T15:00:00Z'),
  );
  assert.equal(next.toISOString(), '2026-03-08T13:00:00.000Z');
});

test('reminder creation validates owner link and rejects reused request ID with changed details', async () => {
  const db = {
    memory: { findFirst: async () => null },
    reminder: {
      findUnique: async () => ({
        title: 'Call Dad',
        dueAt: new Date('2027-01-01T12:00:00Z'),
        timezone: 'UTC',
        recurrence: 'NONE',
        memoryId: null,
      }),
    },
  };
  const service = new RemindersService(db);
  const input = {
    requestId: '00000000-0000-4000-8000-000000000001',
    title: 'Call Dad',
    dueAt: '2027-01-01T12:00:00Z',
    timezone: 'UTC',
    recurrence: 'NONE',
    confirmed: true,
  };
  await assert.rejects(
    service.create('owner', {
      ...input,
      memoryId: '00000000-0000-4000-8000-000000000002',
    }),
    { name: 'NotFoundException' },
  );
  await assert.rejects(
    service.create('owner', { ...input, title: 'Call Mom' }),
    { name: 'ConflictException' },
  );
});
