import { useEffect, useState, type FormEvent } from 'react';

const apiBase =
  import.meta.env.VITE_API_BASE_URL || 'http://localhost:3000/api/v1';
const api = (path: string, init?: RequestInit) =>
  fetch(`${apiBase}${path}`, { credentials: 'include', ...init });
type RelationshipType =
  'PARENT' | 'CHILD' | 'PARTNER' | 'SIBLING' | 'FRIEND' | 'OTHER';
type ImportantDate = {
  id: string;
  kind: 'BIRTHDAY' | 'ANNIVERSARY';
  month: number;
  day: number;
  year: number | null;
};
type Relationship = {
  id: string;
  type: RelationshipType;
  toPerson: { id: string; name: string };
};
type IncomingRelationship = {
  id: string;
  type: RelationshipType;
  fromPerson: { id: string; name: string };
};
type Person = {
  id: string;
  name: string;
  notes: string;
  importantDates: ImportantDate[];
  outgoingRelationships: Relationship[];
  incomingRelationships: IncomingRelationship[];
};

export function PeopleWorkspace() {
  const [people, setPeople] = useState<Person[]>([]);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [name, setName] = useState('');
  const [notes, setNotes] = useState('');
  const [createRequestId, setCreateRequestId] = useState(() =>
    crypto.randomUUID(),
  );
  const [editing, setEditing] = useState(false);
  const [editName, setEditName] = useState('');
  const [editNotes, setEditNotes] = useState('');
  const [relatedId, setRelatedId] = useState('');
  const [relationshipType, setRelationshipType] =
    useState<RelationshipType>('FRIEND');
  const [dateKind, setDateKind] = useState<'BIRTHDAY' | 'ANNIVERSARY'>(
    'BIRTHDAY',
  );
  const [dateMonth, setDateMonth] = useState('');
  const [dateDay, setDateDay] = useState('');
  const [dateYear, setDateYear] = useState('');
  const [editingDateId, setEditingDateId] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const selected = people.find((person) => person.id === selectedId) ?? null;

  async function load() {
    let response = await api('/people');
    if (response.status === 401) {
      const refreshed = await api('/auth/refresh', { method: 'POST' });
      if (refreshed.ok) response = await api('/people');
    }
    if (response.status === 401) {
      window.location.assign('/login');
      return;
    }
    if (!response.ok) throw new Error('Could not load people.');
    const loaded = (await response.json()) as Person[];
    setPeople(loaded);
    const requestedId = new URLSearchParams(window.location.search).get(
      'person',
    );
    if (requestedId && loaded.some((person) => person.id === requestedId))
      setSelectedId(requestedId);
  }

  useEffect(() => {
    void load()
      .catch((cause: unknown) =>
        setError(
          cause instanceof Error ? cause.message : 'Could not load people.',
        ),
      )
      .finally(() => setLoading(false));
  }, []);

  async function submit(
    path: string,
    method: 'POST' | 'PATCH' | 'DELETE',
    body?: object,
  ) {
    const response = await api(path, {
      method,
      ...(body
        ? {
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(body),
          }
        : {}),
    });
    if (response.status === 401) {
      window.location.assign('/login');
      throw new Error('Please sign in again.');
    }
    if (!response.ok)
      throw new Error(
        response.status === 409
          ? 'This item already exists or conflicts with an existing value.'
          : 'Could not save your changes.',
      );
    return response.status === 204 ? null : response.json();
  }

  async function perform(work: () => Promise<void>, success: string) {
    if (busy) return;
    setBusy(true);
    setError('');
    setNotice('');
    try {
      await work();
      await load();
      setNotice(success);
    } catch (cause) {
      setError(
        cause instanceof Error ? cause.message : 'Could not save your changes.',
      );
    } finally {
      setBusy(false);
    }
  }

  function createPerson(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    void perform(async () => {
      const person = (await submit('/people', 'POST', {
        requestId: createRequestId,
        name: name.trim(),
        notes: notes.trim(),
      })) as Person;
      setSelectedId(person.id);
      setName('');
      setNotes('');
      setCreateRequestId(crypto.randomUUID());
    }, 'Person saved.');
  }

  function updatePerson(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!selected) return;
    void perform(async () => {
      await submit(`/people/${selected.id}`, 'PATCH', {
        name: editName.trim(),
        notes: editNotes.trim(),
      });
      setEditing(false);
    }, 'Profile updated.');
  }

  function addRelationship(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!selected || !relatedId) return;
    void perform(async () => {
      await submit(`/people/${selected.id}/relationships`, 'POST', {
        toPersonId: relatedId,
        type: relationshipType,
      });
      setRelatedId('');
    }, 'Relationship saved.');
  }

  function saveDate(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!selected) return;
    const body = {
      kind: dateKind,
      month: Number(dateMonth),
      day: Number(dateDay),
      year: dateYear ? Number(dateYear) : null,
    };
    void perform(async () => {
      await submit(
        `/people/${selected.id}/important-dates${editingDateId ? `/${editingDateId}` : ''}`,
        editingDateId ? 'PATCH' : 'POST',
        body,
      );
      setEditingDateId(null);
      setDateMonth('');
      setDateDay('');
      setDateYear('');
    }, 'Important date saved.');
  }

  return (
    <>
      <main className="mx-auto w-full max-w-7xl px-4 pb-24 py-8 sm:px-8 lg:pb-12">
        <header className="flex items-center justify-between gap-4">
          <div>
            <h1 className="mt-1 font-heading text-3xl font-bold">
              People & relationships
            </h1>
          </div>
        </header>
        <p className="mt-3 text-secondary">
          Manage your circle, key dates, and contextual memories.
        </p>
        {error && (
          <p
            role="alert"
            className="mt-6 rounded-xl border border-error/20 bg-surface p-4 text-error"
          >
            {error}
          </p>
        )}
        {notice && (
          <p
            role="status"
            className="mt-6 rounded-xl border border-border bg-surface p-4 text-success"
          >
            {notice}
          </p>
        )}
        <div className="mt-8 grid gap-6 lg:grid-cols-[280px_minmax(0,1fr)]">
          <div>
            <form
              onSubmit={createPerson}
              className="rounded-2xl border border-border bg-surface p-5 shadow-sm"
            >
              <h2 className="font-heading text-lg font-semibold">
                Add a person
              </h2>
              <label
                htmlFor="person-name"
                className="mt-4 block text-sm font-medium"
              >
                Name
              </label>
              <input
                id="person-name"
                value={name}
                onChange={(event) => setName(event.target.value)}
                maxLength={120}
                required
                className="mt-2 min-h-11 w-full rounded-xl border border-border bg-background px-3"
              />
              <label
                htmlFor="person-notes"
                className="mt-4 block text-sm font-medium"
              >
                Notes
              </label>
              <textarea
                id="person-notes"
                value={notes}
                onChange={(event) => setNotes(event.target.value)}
                maxLength={5000}
                rows={3}
                className="mt-2 w-full rounded-xl border border-border bg-background p-3"
              />
              <button
                disabled={busy || !name.trim()}
                className="mt-4 min-h-11 rounded-xl bg-primary px-5 font-semibold text-white disabled:opacity-50"
              >
                Save person
              </button>
            </form>
            <section aria-label="People list" className="mt-6">
              <h2 className="font-heading text-lg font-semibold">
                Your circle ({people.length})
              </h2>
              {loading ? (
                <p className="mt-4 text-secondary">Loading people…</p>
              ) : people.length === 0 ? (
                <p className="mt-4 rounded-xl border border-border bg-surface p-5 text-secondary">
                  Add the first person to begin.
                </p>
              ) : (
                <ul className="mt-4 space-y-2">
                  {people.map((person) => (
                    <li key={person.id}>
                      <button
                        type="button"
                        onClick={() => {
                          setSelectedId(person.id);
                          setEditing(false);
                          setEditingDateId(null);
                          setRelatedId('');
                          setNotice('');
                        }}
                        aria-pressed={selectedId === person.id}
                        className={`flex w-full items-center gap-3 rounded-xl border p-4 text-left font-semibold ${selectedId === person.id ? 'border-primary bg-primary-light text-primary' : 'border-border bg-surface hover:bg-primary-light'}`}
                      >
                        <span
                          aria-hidden="true"
                          className="flex size-10 shrink-0 items-center justify-center rounded-full bg-primary-light text-primary"
                        >
                          {person.name.charAt(0).toUpperCase()}
                        </span>
                        <span>{person.name}</span>
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </section>
          </div>
          <section
            aria-label="Person details"
            className="rounded-2xl border border-border bg-surface p-5 shadow-sm sm:p-6"
          >
            {!selected ? (
              <p className="text-secondary">
                Select a person to view their profile, relationships, and dates.
              </p>
            ) : (
              <>
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <h2 className="font-heading text-2xl font-bold">
                      {selected.name}
                    </h2>
                    <p className="mt-2 whitespace-pre-wrap text-secondary">
                      {selected.notes || 'No notes yet.'}
                    </p>
                  </div>
                  <div className="flex gap-3 text-sm font-semibold">
                    <button
                      type="button"
                      onClick={() => {
                        setEditing(true);
                        setEditName(selected.name);
                        setEditNotes(selected.notes);
                      }}
                      className="text-primary hover:underline"
                    >
                      Edit
                    </button>
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => {
                        if (
                          window.confirm(
                            `Delete ${selected.name} and their dates and relationships?`,
                          )
                        )
                          void perform(async () => {
                            await submit(`/people/${selected.id}`, 'DELETE');
                            setSelectedId(null);
                          }, 'Person deleted.');
                      }}
                      className="text-error hover:underline"
                    >
                      Delete
                    </button>
                  </div>
                </div>
                {editing && (
                  <form
                    onSubmit={updatePerson}
                    className="mt-6 rounded-xl border border-border bg-background p-4"
                  >
                    <label
                      htmlFor="edit-person-name"
                      className="block text-sm font-medium"
                    >
                      Name
                    </label>
                    <input
                      id="edit-person-name"
                      value={editName}
                      onChange={(event) => setEditName(event.target.value)}
                      maxLength={120}
                      required
                      className="mt-2 min-h-11 w-full rounded-xl border border-border px-3"
                    />
                    <label
                      htmlFor="edit-person-notes"
                      className="mt-4 block text-sm font-medium"
                    >
                      Notes
                    </label>
                    <textarea
                      id="edit-person-notes"
                      value={editNotes}
                      onChange={(event) => setEditNotes(event.target.value)}
                      maxLength={5000}
                      rows={4}
                      className="mt-2 w-full rounded-xl border border-border p-3"
                    />
                    <div className="mt-3 flex gap-3">
                      <button
                        disabled={busy || !editName.trim()}
                        className="rounded-xl bg-primary px-4 py-2 font-semibold text-white disabled:opacity-50"
                      >
                        Save changes
                      </button>
                      <button
                        type="button"
                        onClick={() => setEditing(false)}
                        className="rounded-xl border border-border px-4 py-2"
                      >
                        Cancel
                      </button>
                    </div>
                  </form>
                )}
                <section className="mt-8 border-t border-border pt-6">
                  <h3 className="font-heading text-lg font-semibold">
                    Important dates
                  </h3>
                  {selected.importantDates.length === 0 ? (
                    <p className="mt-3 text-sm text-secondary">
                      No dates saved yet.
                    </p>
                  ) : (
                    <ul className="mt-3 space-y-2">
                      {selected.importantDates.map((date) => (
                        <li
                          key={date.id}
                          className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-border p-3"
                        >
                          <span>
                            {date.kind === 'BIRTHDAY'
                              ? 'Birthday'
                              : 'Anniversary'}{' '}
                            · {String(date.month).padStart(2, '0')}/
                            {String(date.day).padStart(2, '0')}
                            {date.year ? `/${date.year}` : ''}
                          </span>
                          <span className="flex gap-3 text-sm font-semibold">
                            <button
                              type="button"
                              onClick={() => {
                                setEditingDateId(date.id);
                                setDateKind(date.kind);
                                setDateMonth(String(date.month));
                                setDateDay(String(date.day));
                                setDateYear(date.year ? String(date.year) : '');
                              }}
                              className="text-primary hover:underline"
                            >
                              Edit
                            </button>
                            <button
                              type="button"
                              disabled={busy}
                              onClick={() =>
                                void perform(async () => {
                                  await submit(
                                    `/people/${selected.id}/important-dates/${date.id}`,
                                    'DELETE',
                                  );
                                }, 'Date deleted.')
                              }
                              className="text-error hover:underline"
                            >
                              Delete
                            </button>
                          </span>
                        </li>
                      ))}
                    </ul>
                  )}
                  <form
                    onSubmit={saveDate}
                    className="mt-4 grid gap-3 rounded-xl bg-background p-4 sm:grid-cols-2"
                  >
                    <label className="text-sm font-medium">
                      Kind
                      <select
                        value={dateKind}
                        onChange={(event) =>
                          setDateKind(
                            event.target.value as 'BIRTHDAY' | 'ANNIVERSARY',
                          )
                        }
                        className="mt-1 block min-h-11 w-full rounded-xl border border-border px-3"
                      >
                        <option value="BIRTHDAY">Birthday</option>
                        <option value="ANNIVERSARY">Anniversary</option>
                      </select>
                    </label>
                    <label className="text-sm font-medium">
                      Month
                      <input
                        type="number"
                        min="1"
                        max="12"
                        value={dateMonth}
                        onChange={(event) => setDateMonth(event.target.value)}
                        required
                        className="mt-1 block min-h-11 w-full rounded-xl border border-border px-3"
                      />
                    </label>
                    <label className="text-sm font-medium">
                      Day
                      <input
                        type="number"
                        min="1"
                        max="31"
                        value={dateDay}
                        onChange={(event) => setDateDay(event.target.value)}
                        required
                        className="mt-1 block min-h-11 w-full rounded-xl border border-border px-3"
                      />
                    </label>
                    <label className="text-sm font-medium">
                      Year (optional)
                      <input
                        type="number"
                        min="1"
                        max="9999"
                        value={dateYear}
                        onChange={(event) => setDateYear(event.target.value)}
                        className="mt-1 block min-h-11 w-full rounded-xl border border-border px-3"
                      />
                    </label>
                    <div className="flex gap-3 sm:col-span-2">
                      <button
                        disabled={busy}
                        className="min-h-11 rounded-xl bg-primary px-5 font-semibold text-white disabled:opacity-50"
                      >
                        {editingDateId ? 'Update date' : 'Add date'}
                      </button>
                      {editingDateId && (
                        <button
                          type="button"
                          onClick={() => {
                            setEditingDateId(null);
                            setDateMonth('');
                            setDateDay('');
                            setDateYear('');
                          }}
                          className="rounded-xl border border-border px-4"
                        >
                          Cancel
                        </button>
                      )}
                    </div>
                  </form>
                </section>
                <section className="mt-8 border-t border-border pt-6">
                  <h3 className="font-heading text-lg font-semibold">
                    Relationships
                  </h3>
                  <p className="mt-2 text-sm text-secondary">
                    A relationship describes how this person relates to another
                    saved person.
                  </p>
                  {selected.outgoingRelationships.length === 0 &&
                  selected.incomingRelationships.length === 0 ? (
                    <p className="mt-3 text-sm text-secondary">
                      No relationships saved yet.
                    </p>
                  ) : (
                    <ul className="mt-3 space-y-2">
                      {selected.outgoingRelationships.map((relationship) => (
                        <li
                          key={relationship.id}
                          className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-border p-3"
                        >
                          <span>
                            {relationship.type.toLowerCase()} ·{' '}
                            {relationship.toPerson.name}
                          </span>
                          <button
                            type="button"
                            disabled={busy}
                            onClick={() =>
                              void perform(async () => {
                                await submit(
                                  `/people/${selected.id}/relationships/${relationship.id}`,
                                  'DELETE',
                                );
                              }, 'Relationship removed.')
                            }
                            className="text-sm font-semibold text-error hover:underline"
                          >
                            Remove
                          </button>
                        </li>
                      ))}
                    </ul>
                  )}
                  {selected.incomingRelationships.length > 0 && (
                    <ul className="mt-3 space-y-2">
                      {selected.incomingRelationships.map((relationship) => (
                        <li
                          key={relationship.id}
                          className="rounded-xl border border-border p-3 text-sm text-secondary"
                        >
                          {relationship.fromPerson.name} is{' '}
                          {relationship.type.toLowerCase()} of {selected.name}
                        </li>
                      ))}
                    </ul>
                  )}
                  {people.length > 1 && (
                    <form
                      onSubmit={addRelationship}
                      className="mt-4 flex flex-wrap items-end gap-3 rounded-xl bg-background p-4"
                    >
                      <label className="text-sm font-medium">
                        Relationship
                        <select
                          value={relationshipType}
                          onChange={(event) =>
                            setRelationshipType(
                              event.target.value as RelationshipType,
                            )
                          }
                          className="mt-1 block min-h-11 rounded-xl border border-border px-3"
                        >
                          {(
                            [
                              'PARENT',
                              'CHILD',
                              'PARTNER',
                              'SIBLING',
                              'FRIEND',
                              'OTHER',
                            ] as const
                          ).map((type) => (
                            <option key={type} value={type}>
                              {type.toLowerCase()}
                            </option>
                          ))}
                        </select>
                      </label>
                      <label className="text-sm font-medium">
                        To person
                        <select
                          value={relatedId}
                          onChange={(event) => setRelatedId(event.target.value)}
                          required
                          className="mt-1 block min-h-11 rounded-xl border border-border px-3"
                        >
                          <option value="">Select person</option>
                          {people
                            .filter((person) => person.id !== selected.id)
                            .map((person) => (
                              <option key={person.id} value={person.id}>
                                {person.name}
                              </option>
                            ))}
                        </select>
                      </label>
                      <button
                        disabled={busy || !relatedId}
                        className="min-h-11 rounded-xl bg-primary px-5 font-semibold text-white disabled:opacity-50"
                      >
                        Add relationship
                      </button>
                    </form>
                  )}
                </section>
              </>
            )}
          </section>
        </div>
      </main>
    </>
  );
}
