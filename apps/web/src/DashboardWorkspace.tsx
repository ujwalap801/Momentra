import { useEffect, useState, type FormEvent } from 'react';
import { VoiceCapture } from './VoiceCapture';

const apiBase =
  import.meta.env.VITE_API_BASE_URL || 'http://localhost:3000/api/v1';
const api = (path: string, init?: RequestInit) =>
  fetch(`${apiBase}${path}`, { credentials: 'include', ...init });

type Memory = {
  id: string;
  content: string;
  kind?: string;
  createdAt: string;
  indexStatus: string;
  attachment?: { status: string } | null;
};
type Reminder = { id: string; title: string; dueAt: string; status: string };
type Person = { id: string; name: string; notes: string };
type Summary = {
  id: string;
  period: string;
  status: string;
  content: string;
  periodStart: string;
};

function localDate() {
  const date = new Date();
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
}

export function DashboardWorkspace() {
  const [memories, setMemories] = useState<Memory[]>([]);
  const [reminders, setReminders] = useState<Reminder[]>([]);
  const [people, setPeople] = useState<Person[]>([]);
  const [summaries, setSummaries] = useState<Summary[]>([]);
  const [content, setContent] = useState('');
  const [mode, setMode] = useState<'text' | 'voice'>('text');
  const [filter, setFilter] = useState<'all' | 'text' | 'voice' | 'document'>(
    'all',
  );
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  async function load() {
    const paths = ['/memories', '/reminders', '/people', '/summaries'];
    let responses = await Promise.all(paths.map((path) => api(path)));
    if (responses.some((response) => response.status === 401)) {
      const refreshed = await api('/auth/refresh', { method: 'POST' });
      if (refreshed.ok)
        responses = await Promise.all(paths.map((path) => api(path)));
    }
    if (responses.some((response) => response.status === 401)) {
      window.location.assign('/login');
      return;
    }
    if (responses.some((response) => !response.ok))
      throw new Error('Could not load your dashboard. Please refresh.');
    const [memoryData, reminderData, peopleData, summaryData] =
      await Promise.all(responses.map((response) => response.json()));
    setMemories(memoryData as Memory[]);
    setReminders(reminderData as Reminder[]);
    setPeople(peopleData as Person[]);
    setSummaries(summaryData as Summary[]);
  }

  useEffect(() => {
    let active = true;
    async function initialize() {
      try {
        await load();
      } catch (cause) {
        if (active)
          setError(
            cause instanceof Error
              ? cause.message
              : 'Could not load your dashboard.',
          );
      } finally {
        if (active) setLoading(false);
      }
    }
    void initialize();
    return () => {
      active = false;
    };
  }, []);

  async function capture(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!content.trim() || saving) return;
    setSaving(true);
    setError('');
    try {
      const response = await api('/memories', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          content: content.trim(),
          localDate: localDate(),
        }),
      });
      if (!response.ok)
        throw new Error('Could not save this memory. Please try again.');
      setContent('');
      await load();
    } catch (cause) {
      setError(
        cause instanceof Error ? cause.message : 'Could not save this memory.',
      );
    } finally {
      setSaving(false);
    }
  }

  const visibleMemories = memories
    .filter(
      (memory) => filter === 'all' || memory.kind?.toLowerCase() === filter,
    )
    .slice(0, 3);
  const upcoming = reminders
    .filter(
      (reminder) =>
        reminder.status === 'DUE' ||
        (reminder.status === 'SCHEDULED' &&
          new Date(reminder.dueAt).getTime() >= Date.now()),
    )
    .sort((a, b) => a.dueAt.localeCompare(b.dueAt))
    .slice(0, 3);
  const monday = new Date();
  monday.setDate(monday.getDate() - ((monday.getDay() + 6) % 7));
  const weekStart = `${monday.getFullYear()}-${String(monday.getMonth() + 1).padStart(2, '0')}-${String(monday.getDate()).padStart(2, '0')}`;
  const weekly = summaries.find(
    (summary) =>
      summary.period === 'WEEK' &&
      summary.status === 'READY' &&
      summary.periodStart.slice(0, 10) === weekStart,
  );
  const hour = new Date().getHours();
  const greeting =
    hour < 12 ? 'Good morning' : hour < 17 ? 'Good afternoon' : 'Good evening';

  return (
    <main className="mx-auto w-full max-w-7xl px-4 pb-24 pt-8 sm:px-6 lg:px-8 lg:pb-12">
      <div className="mb-8">
        <h1 className="font-heading text-3xl font-bold tracking-tight sm:text-4xl">
          {greeting}
        </h1>
        <p className="mt-2 text-secondary">
          Your memories are ready when you are.
        </p>
      </div>
      {error && (
        <p
          role="alert"
          className="mb-6 rounded-xl border border-error/30 bg-surface p-4 text-error"
        >
          {error}
        </p>
      )}
      <div className="grid gap-8 xl:grid-cols-[minmax(0,1.8fr)_minmax(300px,0.85fr)]">
        <div className="min-w-0 space-y-8">
          <section
            id="capture"
            aria-label="Capture memory"
            className="scroll-mt-28 rounded-2xl border border-border bg-surface p-5 shadow-sm sm:p-6"
          >
            <div
              role="tablist"
              aria-label="Capture type"
              className="flex gap-6 border-b border-border text-sm font-semibold"
            >
              <button
                type="button"
                role="tab"
                aria-selected={mode === 'text'}
                onClick={() => setMode('text')}
                className={`border-b-2 pb-3 ${mode === 'text' ? 'border-primary text-primary' : 'border-transparent text-secondary'}`}
              >
                Text
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={mode === 'voice'}
                onClick={() => setMode('voice')}
                className={`border-b-2 pb-3 ${mode === 'voice' ? 'border-primary text-primary' : 'border-transparent text-secondary'}`}
              >
                Voice
              </button>
            </div>
            {mode === 'text' ? (
              <form onSubmit={(event) => void capture(event)} className="pt-5">
                <label htmlFor="dashboard-memory" className="sr-only">
                  Memory text
                </label>
                <textarea
                  id="dashboard-memory"
                  value={content}
                  onChange={(event) => setContent(event.target.value)}
                  maxLength={20000}
                  rows={4}
                  placeholder="What would you like to remember?"
                  className="w-full resize-y rounded-xl border border-border bg-background p-4 outline-none focus:border-primary"
                />
                <div className="mt-4 flex justify-end">
                  <button
                    disabled={!content.trim() || saving}
                    className="min-h-11 rounded-xl bg-primary px-6 font-semibold text-white hover:bg-primary-hover disabled:opacity-50"
                  >
                    {saving ? 'Saving…' : 'Save memory'}
                  </button>
                </div>
              </form>
            ) : (
              <VoiceCapture
                onSaved={() =>
                  void load().catch(() =>
                    setError('Could not refresh your dashboard.'),
                  )
                }
              />
            )}
          </section>
          <section aria-labelledby="recent-title">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <h2
                id="recent-title"
                className="font-heading text-2xl font-semibold"
              >
                Recent memories
              </h2>
              <div className="flex gap-2 text-sm">
                <label className="sr-only" htmlFor="dashboard-filter">
                  Filter memories
                </label>
                <select
                  id="dashboard-filter"
                  value={filter}
                  onChange={(event) =>
                    setFilter(event.target.value as typeof filter)
                  }
                  className="min-h-10 rounded-xl border border-border bg-surface px-3"
                >
                  <option value="all">All types</option>
                  <option value="text">Text</option>
                  <option value="voice">Voice</option>
                  <option value="document">Files</option>
                </select>
                <a
                  href="/app/memories"
                  className="inline-flex min-h-10 items-center rounded-xl border border-border bg-surface px-3 font-semibold"
                >
                  View all
                </a>
              </div>
            </div>
            {loading ? (
              <p className="mt-5 text-secondary">Loading memories…</p>
            ) : visibleMemories.length === 0 ? (
              <p className="mt-5 rounded-2xl border border-border bg-surface p-6 text-secondary">
                No memories in this view yet.
              </p>
            ) : (
              <ul className="mt-5 space-y-4">
                {visibleMemories.map((memory) => (
                  <li
                    key={memory.id}
                    className="rounded-2xl border border-border bg-surface p-5 shadow-sm"
                  >
                    <div className="flex items-start gap-3">
                      <span
                        aria-hidden="true"
                        className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-primary-light text-primary"
                      >
                        {memory.kind === 'VOICE' ? '◉' : '▤'}
                      </span>
                      <div className="min-w-0">
                        <a
                          href={`/app/memories#${memory.id}`}
                          className="font-heading text-lg font-semibold hover:text-primary"
                        >
                          {memory.kind === 'VOICE' ? 'Voice note' : 'Memory'} ·{' '}
                          {memory.content.trim().slice(0, 55) ||
                            'Awaiting transcription'}
                        </a>
                        <p className="mt-1 text-xs text-secondary">
                          <time dateTime={memory.createdAt}>
                            {new Date(memory.createdAt).toLocaleDateString()}
                          </time>{' '}
                          ·{' '}
                          {memory.attachment?.status === 'PENDING'
                            ? 'Transcribing'
                            : memory.indexStatus === 'PENDING'
                              ? 'Indexing'
                              : memory.indexStatus === 'FAILED'
                                ? 'Needs attention'
                                : 'Indexed'}
                        </p>
                      </div>
                    </div>
                    <p className="mt-4 line-clamp-3 whitespace-pre-wrap leading-6 text-secondary">
                      {memory.content ||
                        'This voice note is still being transcribed.'}
                    </p>
                  </li>
                ))}
              </ul>
            )}
          </section>
        </div>
        <div className="space-y-6">
          <section className="rounded-2xl border border-border bg-surface p-5 shadow-sm">
            <div className="flex items-center justify-between gap-2">
              <h2 className="font-heading text-xl font-semibold">
                ✦ This week
              </h2>
              <span className="text-xs text-secondary">AI recap</span>
            </div>
            <p className="mt-5 leading-7 text-secondary">
              {weekly?.content ||
                'Your weekly recap will appear here after you create one from your saved memories.'}
            </p>
            <a
              href="/app/recaps"
              className="mt-5 inline-block font-semibold text-primary hover:underline"
            >
              View weekly recaps →
            </a>
          </section>
          <section className="rounded-2xl border border-border bg-surface p-5 shadow-sm">
            <div className="flex items-center justify-between gap-2">
              <h2 className="font-heading text-xl font-semibold">Coming up</h2>
              <a
                href="/app/reminders"
                className="text-sm font-semibold text-primary"
              >
                View all
              </a>
            </div>
            {upcoming.length ? (
              <ul className="mt-4 divide-y divide-border">
                {upcoming.map((reminder) => (
                  <li key={reminder.id} className="py-3">
                    <p className="font-semibold">{reminder.title}</p>
                    <time
                      dateTime={reminder.dueAt}
                      className="text-sm text-secondary"
                    >
                      {new Date(reminder.dueAt).toLocaleString()}
                    </time>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="mt-4 text-sm text-secondary">
                No upcoming reminders.
              </p>
            )}
          </section>
          <section className="rounded-2xl border border-border bg-surface p-5 shadow-sm">
            <h2 className="font-heading text-xl font-semibold">
              People in your circle
            </h2>
            {people.length ? (
              <ul className="mt-4 space-y-3">
                {people.slice(0, 3).map((person) => (
                  <li key={person.id} className="flex items-center gap-3">
                    <span
                      aria-hidden="true"
                      className="flex size-10 shrink-0 items-center justify-center rounded-full bg-primary-light font-semibold text-primary"
                    >
                      {person.name.charAt(0).toUpperCase()}
                    </span>
                    <span className="min-w-0 flex-1 truncate font-medium">
                      {person.name}
                    </span>
                    <a
                      href={`/app/people?person=${person.id}`}
                      className="text-sm font-semibold text-primary"
                    >
                      View
                    </a>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="mt-4 text-sm text-secondary">
                People you add will appear here.
              </p>
            )}
          </section>
        </div>
      </div>
    </main>
  );
}
