const assert = require('node:assert/strict');
const { randomUUID } = require('node:crypto');
const test = require('node:test');
const { NestFactory } = require('@nestjs/core');
const { DatabaseModule } = require('../dist/modules/database/database.module');
const {
  DatabaseService,
} = require('../dist/modules/database/database.service');
const { PeopleService } = require('../dist/modules/people/people.service');

test('people, relationships, and dates enforce ownership, validation, and idempotency', async () => {
  const app = await NestFactory.createApplicationContext(DatabaseModule, {
    logger: false,
  });
  const rollback = new Error('rollback synthetic fixture');
  try {
    await assert.rejects(
      app.get(DatabaseService).$transaction(async (store) => {
        const owner = await store.user.create({
          data: { email: `${randomUUID()}@example.test` },
        });
        const other = await store.user.create({
          data: { email: `${randomUUID()}@example.test` },
        });
        const service = new PeopleService({
          person: store.person,
          personRelationship: store.personRelationship,
          importantDate: store.importantDate,
        });
        const requestId = randomUUID();
        const parent = await service.create(
          owner.id,
          service.parseCreate({
            requestId,
            name: 'Anita',
            notes: 'Loves masala chai.',
          }),
        );
        const repeated = await service.create(
          owner.id,
          service.parseCreate({
            requestId,
            name: 'Anita',
            notes: 'Loves masala chai.',
          }),
        );
        assert.equal(repeated.id, parent.id);
        await assert.rejects(
          service.create(
            owner.id,
            service.parseCreate({ requestId, name: 'Different name' }),
          ),
          { status: 409 },
        );
        const child = await service.create(
          owner.id,
          service.parseCreate({ requestId: randomUUID(), name: 'Priya' }),
        );
        const foreign = await service.create(
          other.id,
          service.parseCreate({
            requestId: randomUUID(),
            name: 'Foreign person',
          }),
        );
        assert.equal((await service.list(other.id)).length, 1);
        await assert.rejects(service.get(other.id, parent.id), { status: 404 });
        await assert.rejects(
          service.update(
            other.id,
            parent.id,
            service.parseUpdate({ notes: 'Changed' }),
          ),
          { status: 404 },
        );
        await assert.rejects(
          service.addRelationship(
            owner.id,
            parent.id,
            service.parseRelationship({
              toPersonId: foreign.id,
              type: 'PARENT',
            }),
          ),
          { status: 404 },
        );
        await assert.rejects(
          service.addRelationship(
            owner.id,
            parent.id,
            service.parseRelationship({
              toPersonId: parent.id,
              type: 'PARENT',
            }),
          ),
          { status: 400 },
        );
        const relationship = await service.addRelationship(
          owner.id,
          parent.id,
          service.parseRelationship({ toPersonId: child.id, type: 'PARENT' }),
        );
        const repeatedRelationship = await service.addRelationship(
          owner.id,
          parent.id,
          service.parseRelationship({ toPersonId: child.id, type: 'PARENT' }),
        );
        assert.equal(repeatedRelationship.id, relationship.id);
        assert.equal(
          (await service.get(owner.id, child.id)).incomingRelationships[0]
            .fromPerson.id,
          parent.id,
        );
        assert.throws(
          () =>
            service.parseDate({
              kind: 'BIRTHDAY',
              month: 2,
              day: 29,
              year: 2027,
            }),
          { status: 400 },
        );
        const leapBirthday = service.parseDate({
          kind: 'BIRTHDAY',
          month: 2,
          day: 29,
        });
        const date = await service.addDate(owner.id, parent.id, leapBirthday);
        assert.equal(
          (await service.addDate(owner.id, parent.id, leapBirthday)).id,
          date.id,
        );
        await assert.rejects(
          service.addDate(other.id, parent.id, leapBirthday),
          { status: 404 },
        );
        const edited = await service.updateDate(
          owner.id,
          parent.id,
          date.id,
          service.parseDate({ kind: 'BIRTHDAY', month: 3, day: 1, year: 1980 }),
        );
        assert.equal(edited.day, 1);
        await service.remove(other.id, parent.id);
        assert.equal((await service.get(owner.id, parent.id)).id, parent.id);
        await service.remove(owner.id, parent.id);
        await service.remove(owner.id, parent.id);
        assert.equal(
          (
            await store.personRelationship.findMany({
              where: { userId: owner.id },
            })
          ).length,
          0,
        );
        assert.equal(
          (await store.importantDate.findMany({ where: { userId: owner.id } }))
            .length,
          0,
        );
        assert.equal((await service.list(other.id)).length, 1);
        throw rollback;
      }),
      (error) => error === rollback,
    );
  } finally {
    await app.close();
  }
});
