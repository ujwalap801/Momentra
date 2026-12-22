import { useEffect, useState, type FormEvent } from 'react';

const apiBase =
  import.meta.env.VITE_API_BASE_URL || 'http://localhost:3000/api/v1';
type Entry = {
  id: string;
  journalDate: string;
  memory: { content: string; indexStatus: string };
};
const api = (path: string, init?: RequestInit) =>
  fetch(`${apiBase}${path}`, { credentials: 'include', ...init });
function todayLocal() {
  const date = new Date();
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
}

export function JournalWorkspace() {
  const [date, setDate] = useState(todayLocal);
  const [content, setContent] = useState('');
  const [entries, setEntries] = useState<Entry[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [calendarMonth, setCalendarMonth] = useState(() =>
    todayLocal().slice(0, 7),
  );
  const monthStart = new Date(`${calendarMonth}-01T12:00:00`);
  const firstWeekday = (monthStart.getDay() + 6) % 7;
  const daysInMonth = new Date(
    monthStart.getFullYear(),
    monthStart.getMonth() + 1,
    0,
  ).getDate();
  const calendarDays = Array.from(
    { length: firstWeekday + daysInMonth },
    (_, index) => (index < firstWeekday ? null : index - firstWeekday + 1),
  );

  function changeMonth(offset: number) {
    const next = new Date(
      monthStart.getFullYear(),
      monthStart.getMonth() + offset,
      1,
    );
    setCalendarMonth(
      `${next.getFullYear()}-${String(next.getMonth() + 1).padStart(2, '0')}`,
    );
  }

  useEffect(() => {
    let active = true;
    async function load() {
      try {
        let response = await api('/journals');
        if (response.status === 401) {
          const refreshed = await api('/auth/refresh', { method: 'POST' });
          if (refreshed.ok) response = await api('/journals');
        }
        if (response.status === 401) {
          window.location.assign('/login');
          return;
        }
        if (!response.ok) throw new Error('Could not load your journal.');
        const list = (await response.json()) as Entry[];
        if (active) {
          setEntries(list);
          setContent(
            list.find((entry) => entry.journalDate.slice(0, 10) === date)
              ?.memory.content ?? '',
          );
        }
      } catch (cause) {
        if (active)
          setError(
            cause instanceof Error
              ? cause.message
              : 'Could not load your journal.',
          );
      } finally {
        if (active) setLoading(false);
      }
    }
    void load();
    return () => {
      active = false;
    };
  }, []);

  function selectDate(next: string) {
    setDate(next);
    setContent(
      entries.find((entry) => entry.journalDate.slice(0, 10) === next)?.memory
        .content ?? '',
    );
    setNotice('');
  }

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!content.trim() || saving) return;
    setSaving(true);
    setError('');
    setNotice('');
    try {
      const response = await api(`/journals/${date}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ content: content.trim() }),
      });
      if (response.status === 401) {
        window.location.assign('/login');
        return;
      }
      if (!response.ok)
        throw new Error(
          response.status === 409
            ? 'This entry changed. Reload before saving again.'
            : 'Could not save this journal entry.',
        );
      const saved = (await response.json()) as Entry;
      setEntries((current) =>
        [saved, ...current.filter((entry) => entry.id !== saved.id)].sort(
          (a, b) => b.journalDate.localeCompare(a.journalDate),
        ),
      );
      setContent(saved.memory.content);
      setNotice('Journal entry saved.');
    } catch (cause) {
      setError(
        cause instanceof Error
          ? cause.message
          : 'Could not save this journal entry.',
      );
    } finally {
      setSaving(false);
    }
  }

  return (
    <>
      <main className="mx-auto w-full max-w-7xl px-4 pb-24 py-8 sm:px-8 lg:pb-12">
        <header className="flex items-center justify-between gap-4">
          <div>
            <h1 className="mt-1 font-heading text-3xl font-bold">Journal</h1>
            <p className="mt-2 text-secondary">
              Daily reflections and the moments that matter.
            </p>
          </div>
        </header>
        <div className="mt-8 grid gap-6 lg:grid-cols-[280px_minmax(0,1fr)]">
          <aside className="space-y-5">
            <section
              aria-label="Journal calendar"
              className="rounded-2xl border border-border bg-surface p-4 shadow-sm"
            >
              <div className="flex items-center justify-between">
                <button
                  type="button"
                  onClick={() => changeMonth(-1)}
                  aria-label="Previous month"
                  className="rounded-lg px-2 py-1 hover:bg-background"
                >
                  ‹
                </button>
                <h2 className="font-heading font-semibold">
                  {monthStart.toLocaleDateString(undefined, {
                    month: 'long',
                    year: 'numeric',
                  })}
                </h2>
                <button
                  type="button"
                  onClick={() => changeMonth(1)}
                  aria-label="Next month"
                  className="rounded-lg px-2 py-1 hover:bg-background"
                >
                  ›
                </button>
              </div>
              <div className="mt-4 grid grid-cols-7 gap-1 text-center text-xs text-secondary">
                {['M', 'T', 'W', 'T', 'F', 'S', 'S'].map((day, index) => (
                  <span key={index}>{day}</span>
                ))}
              </div>
              <div className="mt-2 grid grid-cols-7 gap-1">
                {calendarDays.map((day, index) =>
                  day ? (
                    <button
                      key={index}
                      type="button"
                      onClick={() =>
                        selectDate(
                          `${calendarMonth}-${String(day).padStart(2, '0')}`,
                        )
                      }
                      aria-label={`Select ${day} ${monthStart.toLocaleDateString(undefined, { month: 'long', year: 'numeric' })}`}
                      aria-pressed={
                        date ===
                        `${calendarMonth}-${String(day).padStart(2, '0')}`
                      }
                      className={`aspect-square rounded-lg text-xs ${date === `${calendarMonth}-${String(day).padStart(2, '0')}` ? 'bg-primary text-white' : entries.some((entry) => entry.journalDate.startsWith(`${calendarMonth}-${String(day).padStart(2, '0')}`)) ? 'bg-primary-light text-primary' : 'hover:bg-background'}`}
                    >
                      {day}
                    </button>
                  ) : (
                    <span key={index} />
                  ),
                )}
              </div>
            </section>
            <section className="rounded-2xl border border-border bg-surface p-4">
              <h2 className="font-heading font-semibold">Recent entries</h2>
              <div className="mt-3 space-y-1">
                {entries.slice(0, 5).map((entry) => (
                  <button
                    key={entry.id}
                    type="button"
                    onClick={() => selectDate(entry.journalDate.slice(0, 10))}
                    className="block w-full rounded-lg p-2 text-left text-sm hover:bg-background"
                  >
                    <span className="font-semibold text-primary">
                      {entry.journalDate.slice(0, 10)}
                    </span>
                    <span className="mt-1 block truncate text-secondary">
                      {entry.memory.content}
                    </span>
                  </button>
                ))}
              </div>
            </section>
          </aside>
          <div className="min-w-0">
            <form
              onSubmit={(event) => void save(event)}
              className="rounded-2xl border border-border bg-surface p-5 shadow-sm"
            >
              <label htmlFor="journal-date" className="block font-semibold">
                Entry date
              </label>
              <input
                id="journal-date"
                type="date"
                value={date}
                onChange={(event) => selectDate(event.target.value)}
                className="mt-2 min-h-11 rounded-xl border border-border bg-background px-3"
                required
              />
              <label
                htmlFor="journal-content"
                className="mt-6 block font-heading text-lg font-semibold"
              >
                What happened today?
              </label>
              <textarea
                id="journal-content"
                value={content}
                onChange={(event) => {
                  setContent(event.target.value);
                  setNotice('');
                }}
                rows={9}
                maxLength={20000}
                disabled={loading}
                placeholder="Write about a moment you want to remember…"
                className="mt-3 w-full resize-y rounded-xl border border-border bg-background p-4 outline-none focus:border-primary"
              />
              <div className="mt-4 flex justify-end">
                <button
                  disabled={loading || saving || !content.trim()}
                  className="min-h-11 rounded-xl bg-primary px-5 font-semibold text-white hover:bg-primary-hover disabled:opacity-50"
                >
                  {saving ? 'Saving…' : 'Save entry'}
                </button>
              </div>
            </form>
            {error && (
              <p
                role="alert"
                className="mt-5 rounded-xl border border-error/20 bg-surface p-4 text-error"
              >
                {error}
              </p>
            )}
            {notice && (
              <p
                role="status"
                className="mt-5 rounded-xl border border-border bg-surface p-4 text-success"
              >
                {notice}
              </p>
            )}
            <section aria-label="Journal entries" className="mt-9">
              <h2 className="font-heading text-xl font-semibold">
                Recent entries
              </h2>
              {loading ? (
                <p className="mt-5 text-secondary">Loading journal…</p>
              ) : entries.length === 0 ? (
                <p className="mt-5 rounded-2xl border border-border bg-surface p-8 text-secondary">
                  Your first journal entry starts here.
                </p>
              ) : (
                <ul className="mt-5 space-y-4">
                  {entries.map((entry) => (
                    <li key={entry.id}>
                      <button
                        type="button"
                        onClick={() =>
                          selectDate(entry.journalDate.slice(0, 10))
                        }
                        className="w-full rounded-2xl border border-border bg-surface p-5 text-left shadow-sm hover:border-primary focus-visible:outline-2 focus-visible:outline-primary"
                      >
                        <time
                          dateTime={entry.journalDate.slice(0, 10)}
                          className="font-semibold text-primary"
                        >
                          {entry.journalDate.slice(0, 10)}
                        </time>
                        <p className="mt-2 line-clamp-3 whitespace-pre-wrap text-secondary">
                          {entry.memory.content}
                        </p>
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </section>
          </div>
        </div>
      </main>
    </>
  );
}
