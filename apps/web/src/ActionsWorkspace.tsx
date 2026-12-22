import { useEffect, useState, type FormEvent } from 'react';

const base =
  import.meta.env.VITE_API_BASE_URL || 'http://localhost:3000/api/v1';
const api = (path: string, init?: RequestInit) =>
  fetch(`${base}${path}`, { credentials: 'include', ...init });
type Reminder = {
  id: string;
  title: string;
  dueAt: string;
  timezone: string;
  recurrence: string;
  status: string;
};
type Event = {
  id: string;
  status: string;
  error?: string | null;
  proposal: { payload: { title: string; startAt: string; endAt: string } };
};
type Proposal = {
  id: string;
  payload: { title: string; startAt: string; endAt: string; timezone: string };
};

export function ActionsWorkspace({ mode }: { mode: 'reminders' | 'calendar' }) {
  const [reminders, setReminders] = useState<Reminder[]>([]);
  const [events, setEvents] = useState<Event[]>([]);
  const [connected, setConnected] = useState(false);
  const [title, setTitle] = useState('');
  const [start, setStart] = useState('');
  const [end, setEnd] = useState('');
  const [recurrence, setRecurrence] = useState('NONE');
  const [proposal, setProposal] = useState<Proposal | null>(null);
  const [review, setReview] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [requestId, setRequestId] = useState(() => crypto.randomUUID());
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [busy, setBusy] = useState(false);
  const [reminderFilter, setReminderFilter] = useState<
    'UPCOMING' | 'COMPLETED' | 'ALL'
  >('UPCOMING');
  const [timezone, setTimezone] = useState(
    () => Intl.DateTimeFormat().resolvedOptions().timeZone,
  );

  async function request(path: string, method = 'GET', body?: object) {
    let response = await api(path, {
      method,
      ...(body
        ? {
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(body),
          }
        : {}),
    });
    if (response.status === 401) {
      const refreshed = await api('/auth/refresh', { method: 'POST' });
      if (refreshed.ok)
        response = await api(path, {
          method,
          ...(body
            ? {
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify(body),
              }
            : {}),
        });
    }
    if (response.status === 401) {
      window.location.assign('/login');
      throw new Error('Please sign in.');
    }
    if (!response.ok) {
      const detail = (await response.json().catch(() => ({}))) as {
        message?: string;
      };
      throw new Error(detail.message || 'Request failed.');
    }
    return response.status === 204 ? null : response.json();
  }
  async function load() {
    if (mode === 'reminders')
      setReminders((await request('/reminders')) as Reminder[]);
    else {
      const status = (await request('/integrations/google-calendar')) as {
        connected: boolean;
      };
      setConnected(status.connected);
      setEvents((await request('/calendar/events')) as Event[]);
    }
  }
  useEffect(() => {
    void load().catch((cause: unknown) =>
      setError(
        cause instanceof Error ? cause.message : 'Could not load workspace.',
      ),
    );
  }, [mode]);
  async function run(work: () => Promise<void>) {
    if (busy) return;
    setBusy(true);
    setError('');
    setNotice('');
    try {
      await work();
      await load();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Action failed.');
    } finally {
      setBusy(false);
    }
  }
  function details() {
    const startDate = new Date(start),
      endDate = new Date(end);
    if (
      !title.trim() ||
      !start ||
      !Number.isFinite(startDate.getTime()) ||
      startDate <= new Date() ||
      (mode === 'calendar' && (!end || endDate <= startDate))
    )
      throw new Error('Enter a title and future valid time range.');
    return { startAt: startDate.toISOString(), endAt: endDate.toISOString() };
  }
  function begin(event: FormEvent) {
    event.preventDefault();
    setError('');
    try {
      details();
      setReview(true);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Invalid details.');
    }
  }
  async function save() {
    await run(async () => {
      const times = details();
      if (mode === 'reminders') {
        if (editingId) {
          await request(`/reminders/${editingId}`, 'PATCH', {
            title: title.trim(),
            dueAt: times.startAt,
            timezone,
            recurrence,
            confirmed: true,
          });
          setEditingId(null);
          setNotice('Reminder updated.');
        } else {
          await request('/reminders', 'POST', {
            requestId,
            title: title.trim(),
            dueAt: times.startAt,
            timezone,
            recurrence,
            confirmed: true,
          });
          setNotice('Reminder scheduled.');
        }
        setTitle('');
        setStart('');
        setRecurrence('NONE');
        setTimezone(Intl.DateTimeFormat().resolvedOptions().timeZone);
      } else {
        const created = (await request('/calendar/events/proposals', 'POST', {
          requestId,
          title: title.trim(),
          description: '',
          ...times,
          timezone,
        })) as Proposal;
        setProposal(created);
        setNotice('Review the Calendar event before confirming.');
      }
      setReview(false);
      setRequestId(crypto.randomUUID());
    });
  }
  async function confirm() {
    if (!proposal) return;
    await run(async () => {
      await request(`/actions/${proposal.id}/confirm`, 'POST');
      setProposal(null);
      setNotice('Calendar event queued for sync.');
    });
  }
  function editReminder(item: Reminder) {
    setEditingId(item.id);
    setTitle(item.title);
    const due = new Date(item.dueAt);
    const local = new Date(due.getTime() - due.getTimezoneOffset() * 60_000);
    setStart(local.toISOString().slice(0, 16));
    setRecurrence(item.recurrence);
    setTimezone(item.timezone);
    setReview(false);
    document
      .getElementById('action-form')
      ?.scrollIntoView({ behavior: 'smooth' });
  }
  return (
    <>
      <main className="mx-auto max-w-7xl px-4 pb-24 py-8 sm:px-8 lg:pb-12">
        <h1 className="font-heading text-3xl font-bold">
          {mode === 'reminders' ? 'Reminders' : 'Calendar'}
        </h1>
        <p className="mt-2 text-secondary">
          {mode === 'reminders'
            ? 'Stay on top of what matters.'
            : 'Manage your confirmed events and Google Calendar connection.'}
        </p>
        {error && (
          <p
            role="alert"
            className="mt-5 rounded-xl border border-error p-4 text-error"
          >
            {error}
          </p>
        )}
        {notice && (
          <p
            role="status"
            className="mt-5 rounded-xl border border-success p-4 text-success"
          >
            {notice}
          </p>
        )}
        {mode === 'calendar' && (
          <section className="mt-6 rounded-2xl border border-border bg-surface p-5">
            <h2 className="font-heading text-xl font-semibold">
              Google Calendar connection
            </h2>
            <p className="mt-2 text-secondary">
              {connected
                ? 'Connected'
                : 'Connect to create events after confirmation.'}
            </p>
            {connected ? (
              <button
                disabled={busy}
                onClick={() => {
                  if (
                    !window.confirm(
                      'Disconnect Google Calendar? Pending event proposals will no longer sync.',
                    )
                  )
                    return;
                  void run(async () => {
                    await request('/integrations/google-calendar', 'DELETE');
                    setNotice('Calendar disconnected.');
                  });
                }}
                className="mt-3 rounded-xl border border-border px-4 py-2"
              >
                Disconnect
              </button>
            ) : (
              <a
                className="mt-3 inline-block rounded-xl bg-primary px-4 py-2 font-semibold text-white"
                href={`${base}/integrations/google-calendar/connect`}
              >
                Connect Google Calendar
              </a>
            )}
          </section>
        )}
        {(mode === 'reminders' || connected) && (
          <form
            id="action-form"
            onSubmit={begin}
            className="mt-6 grid gap-4 rounded-2xl border border-border bg-surface p-5 sm:grid-cols-2"
          >
            <h2 className="font-heading text-xl font-semibold sm:col-span-2">
              {mode === 'reminders'
                ? editingId
                  ? 'Edit reminder'
                  : 'New reminder'
                : 'New event'}
            </h2>
            <label className="sm:col-span-2">
              Title
              <input
                className="mt-1 block min-h-11 w-full rounded-xl border border-border px-3"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                maxLength={200}
                required
              />
            </label>
            <label>
              {mode === 'reminders' ? 'Due at' : 'Starts at'}
              <input
                type="datetime-local"
                className="mt-1 block min-h-11 w-full rounded-xl border border-border px-3"
                value={start}
                onChange={(e) => setStart(e.target.value)}
                required
              />
            </label>
            {mode === 'calendar' ? (
              <label>
                Ends at
                <input
                  type="datetime-local"
                  className="mt-1 block min-h-11 w-full rounded-xl border border-border px-3"
                  value={end}
                  onChange={(e) => setEnd(e.target.value)}
                  required
                />
              </label>
            ) : (
              <label>
                Repeat
                <select
                  className="mt-1 block min-h-11 w-full rounded-xl border border-border px-3"
                  value={recurrence}
                  onChange={(e) => setRecurrence(e.target.value)}
                >
                  <option value="NONE">One time</option>
                  <option value="DAILY">Daily</option>
                  <option value="WEEKLY">Weekly</option>
                </select>
              </label>
            )}
            <p className="text-sm text-secondary sm:col-span-2">
              Time shown in your device timezone (
              {Intl.DateTimeFormat().resolvedOptions().timeZone}). Reminder
              recurrence timezone: {timezone}.
            </p>
            <button
              disabled={busy}
              className="min-h-11 rounded-xl bg-primary px-5 font-semibold text-white disabled:opacity-50"
            >
              Review details
            </button>
            {editingId && (
              <button
                type="button"
                onClick={() => {
                  setEditingId(null);
                  setTitle('');
                  setStart('');
                  setRecurrence('NONE');
                  setReview(false);
                  setTimezone(Intl.DateTimeFormat().resolvedOptions().timeZone);
                }}
                className="min-h-11 rounded-xl border border-border px-5 font-semibold"
              >
                Cancel editing
              </button>
            )}
          </form>
        )}
        {review && (
          <section
            aria-label="Confirm action"
            className="mt-6 rounded-2xl border border-primary bg-primary-light p-5"
          >
            <h2 className="font-heading text-xl font-semibold">
              Review details
            </h2>
            <p className="mt-2">
              {title} · {new Date(start).toLocaleString()}{' '}
              {mode === 'calendar'
                ? `– ${new Date(end).toLocaleString()}`
                : `· ${recurrence.toLowerCase()}`}{' '}
              · {timezone}
            </p>
            <div className="mt-4 flex gap-3">
              <button
                disabled={busy}
                onClick={() => void save()}
                className="rounded-xl bg-primary px-5 py-2 font-semibold text-white"
              >
                {mode === 'calendar'
                  ? 'Create proposal'
                  : editingId
                    ? 'Confirm changes'
                    : 'Confirm reminder'}
              </button>
              <button
                onClick={() => setReview(false)}
                className="rounded-xl border border-border bg-surface px-5 py-2"
              >
                Edit
              </button>
            </div>
          </section>
        )}
        {proposal && (
          <section className="mt-6 rounded-2xl border border-primary bg-primary-light p-5">
            <h2 className="font-heading text-xl font-semibold">
              Confirm Google Calendar event
            </h2>
            <p className="mt-2">
              {proposal.payload.title} ·{' '}
              {new Date(proposal.payload.startAt).toLocaleString()} –{' '}
              {new Date(proposal.payload.endAt).toLocaleString()} ·{' '}
              {proposal.payload.timezone}
            </p>
            <button
              disabled={busy}
              onClick={() => void confirm()}
              className="mt-4 rounded-xl bg-primary px-5 py-2 font-semibold text-white"
            >
              Confirm and add to Calendar
            </button>
            <button
              type="button"
              disabled={busy}
              onClick={() => {
                setProposal(null);
                setNotice(
                  'Review closed. The unconfirmed proposal will expire automatically.',
                );
              }}
              className="mt-4 ml-3 rounded-xl border border-border bg-surface px-5 py-2 font-semibold"
            >
              Dismiss
            </button>
          </section>
        )}
        <section className="mt-8">
          <h2 className="font-heading text-2xl font-semibold">
            {mode === 'reminders' ? 'Your reminders' : 'Your events'}
          </h2>
          {mode === 'reminders' && (
            <div
              role="group"
              aria-label="Filter reminders"
              className="mt-4 flex flex-wrap gap-2"
            >
              {(['UPCOMING', 'COMPLETED', 'ALL'] as const).map((value) => (
                <button
                  key={value}
                  type="button"
                  aria-pressed={reminderFilter === value}
                  onClick={() => setReminderFilter(value)}
                  className={`min-h-10 rounded-full px-4 text-sm font-semibold ${reminderFilter === value ? 'bg-primary-light text-primary' : 'border border-border bg-surface text-secondary'}`}
                >
                  {value.charAt(0) + value.slice(1).toLowerCase()}
                </button>
              ))}
            </div>
          )}
          {mode === 'reminders' ? (
            <ul className="mt-4 space-y-3">
              {reminders.filter(
                (item) =>
                  reminderFilter === 'ALL' ||
                  (reminderFilter === 'COMPLETED'
                    ? item.status === 'COMPLETED'
                    : item.status === 'SCHEDULED' || item.status === 'DUE'),
              ).length === 0 && (
                <li className="rounded-2xl border border-border bg-surface p-6 text-secondary">
                  No reminders in this view.
                </li>
              )}
              {reminders
                .filter(
                  (item) =>
                    reminderFilter === 'ALL' ||
                    (reminderFilter === 'COMPLETED'
                      ? item.status === 'COMPLETED'
                      : item.status === 'SCHEDULED' || item.status === 'DUE'),
                )
                .map((item) => (
                  <li
                    key={item.id}
                    className="rounded-2xl border border-border bg-surface p-5 shadow-sm"
                  >
                    <div className="flex flex-wrap justify-between gap-3">
                      <div>
                        <p className="font-semibold">{item.title}</p>
                        <p className="mt-2 text-sm text-secondary">
                          {new Date(item.dueAt).toLocaleString()} ·{' '}
                          {item.recurrence.toLowerCase()} ·{' '}
                          {item.status.toLowerCase()}
                        </p>
                      </div>
                      {!['CANCELLED', 'COMPLETED'].includes(item.status) && (
                        <div className="flex gap-3 text-sm font-semibold">
                          <button
                            type="button"
                            disabled={busy}
                            onClick={() => editReminder(item)}
                            className="text-primary"
                          >
                            Edit
                          </button>
                          <button
                            disabled={busy}
                            onClick={() =>
                              void run(async () => {
                                await request(
                                  `/reminders/${item.id}/complete`,
                                  'POST',
                                );
                                setNotice('Reminder completed.');
                              })
                            }
                            className="text-primary"
                          >
                            Complete
                          </button>
                          <button
                            disabled={busy}
                            onClick={() => {
                              if (
                                !window.confirm(
                                  `Cancel reminder “${item.title}”?`,
                                )
                              )
                                return;
                              void run(async () => {
                                await request(
                                  `/reminders/${item.id}`,
                                  'DELETE',
                                );
                                setNotice('Reminder cancelled.');
                              });
                            }}
                            className="text-error"
                          >
                            Cancel
                          </button>
                        </div>
                      )}
                    </div>
                  </li>
                ))}
            </ul>
          ) : (
            <ul className="mt-4 space-y-3">
              {events.length === 0 && (
                <li className="rounded-2xl border border-border bg-surface p-6 text-secondary">
                  No confirmed Calendar events yet.
                </li>
              )}
              {events.map((item) => (
                <li
                  key={item.id}
                  className="rounded-2xl border border-border bg-surface p-5 shadow-sm"
                >
                  <p className="font-semibold">{item.proposal.payload.title}</p>
                  <p className="text-sm text-secondary">
                    {new Date(item.proposal.payload.startAt).toLocaleString()} ·{' '}
                    {item.status.toLowerCase()}
                  </p>
                  {item.error && (
                    <p className="mt-2 text-sm text-error">{item.error}</p>
                  )}
                </li>
              ))}
            </ul>
          )}
        </section>
      </main>
    </>
  );
}
