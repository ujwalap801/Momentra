import { useEffect, useState, type FormEvent } from 'react';

const apiBase =
  import.meta.env.VITE_API_BASE_URL || 'http://localhost:3000/api/v1';
const api = (path: string, init?: RequestInit) =>
  fetch(`${apiBase}${path}`, { credentials: 'include', ...init });
type Recap = {
  id: string;
  period: 'WEEK' | 'MONTH';
  periodStart: string;
  periodEnd: string;
  content: string;
  status: 'PENDING' | 'READY' | 'FAILED';
};
function currentStart(period: 'WEEK' | 'MONTH') {
  const now = new Date();
  const local = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  if (period === 'MONTH') local.setDate(1);
  else local.setDate(local.getDate() - ((local.getDay() + 6) % 7));
  return `${local.getFullYear()}-${String(local.getMonth() + 1).padStart(2, '0')}-${String(local.getDate()).padStart(2, '0')}`;
}

export function RecapsWorkspace() {
  const [period, setPeriod] = useState<'WEEK' | 'MONTH'>('WEEK');
  const [startDate, setStartDate] = useState(() => currentStart('WEEK'));
  const [recaps, setRecaps] = useState<Recap[]>([]);
  const [loading, setLoading] = useState(true);
  const [requesting, setRequesting] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    let active = true;
    async function load() {
      try {
        let response = await api('/summaries');
        if (response.status === 401) {
          const refreshed = await api('/auth/refresh', { method: 'POST' });
          if (refreshed.ok) response = await api('/summaries');
        }
        if (response.status === 401) {
          window.location.assign('/login');
          return;
        }
        if (!response.ok) throw new Error('Could not load recaps.');
        if (active) setRecaps((await response.json()) as Recap[]);
      } catch (cause) {
        if (active)
          setError(
            cause instanceof Error ? cause.message : 'Could not load recaps.',
          );
      } finally {
        if (active) setLoading(false);
      }
    }
    void load();
    const interval = setInterval(() => {
      if (active) void load();
    }, 5000);
    return () => {
      active = false;
      clearInterval(interval);
    };
  }, []);

  async function requestRecap(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (requesting) return;
    setRequesting(true);
    setError('');
    try {
      const response = await api('/summaries', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ period, startDate }),
      });
      if (response.status === 401) {
        window.location.assign('/login');
        return;
      }
      if (!response.ok)
        throw new Error(
          response.status === 503
            ? 'AI generation is not configured.'
            : 'Could not request recap. Check the start date and try again.',
        );
      const recap = (await response.json()) as Recap;
      setRecaps((current) => [
        recap,
        ...current.filter((item) => item.id !== recap.id),
      ]);
    } catch (cause) {
      setError(
        cause instanceof Error ? cause.message : 'Could not request recap.',
      );
    } finally {
      setRequesting(false);
    }
  }

  return (
    <>
      <main className="mx-auto w-full max-w-4xl px-4 py-8 sm:px-8">
        <header className="flex items-center justify-between gap-4">
          <div>
            <p className="text-sm font-semibold text-primary">Your workspace</p>
            <h1 className="mt-1 font-heading text-3xl font-bold">
              Memory recaps
            </h1>
          </div>
        </header>
        <form
          onSubmit={(event) => void requestRecap(event)}
          className="mt-8 rounded-2xl border border-border bg-surface p-5 shadow-sm"
        >
          <p className="font-heading text-lg font-semibold">
            Summarize a time period
          </p>
          <div className="mt-4 flex flex-wrap items-end gap-3">
            <label className="text-sm font-medium">
              Period
              <select
                value={period}
                onChange={(event) => {
                  const next = event.target.value as 'WEEK' | 'MONTH';
                  setPeriod(next);
                  setStartDate(currentStart(next));
                }}
                className="mt-1 block min-h-11 rounded-xl border border-border bg-background px-3"
              >
                <option value="WEEK">Week</option>
                <option value="MONTH">Month</option>
              </select>
            </label>
            <label className="text-sm font-medium">
              Start date
              <input
                type="date"
                value={startDate}
                onChange={(event) => setStartDate(event.target.value)}
                required
                className="mt-1 block min-h-11 rounded-xl border border-border bg-background px-3"
              />
            </label>
            <button
              disabled={requesting}
              className="min-h-11 rounded-xl bg-primary px-5 font-semibold text-white disabled:opacity-50"
            >
              {requesting ? 'Requesting…' : 'Create recap'}
            </button>
          </div>
          <p className="mt-3 text-sm text-secondary">
            Weeks begin on Monday; months begin on the first day. Creating a
            recap sends the memories in that date range to your configured AI
            provider.
          </p>
        </form>
        {error && (
          <p
            role="alert"
            className="mt-5 rounded-xl border border-error/20 bg-surface p-4 text-error"
          >
            {error}
          </p>
        )}
        <section aria-label="Saved recaps" className="mt-9">
          <h2 className="font-heading text-xl font-semibold">Recent recaps</h2>
          {loading ? (
            <p className="mt-5 text-secondary">Loading recaps…</p>
          ) : recaps.length === 0 ? (
            <p className="mt-5 rounded-2xl border border-border bg-surface p-8 text-secondary">
              Create your first weekly or monthly recap.
            </p>
          ) : (
            <ul className="mt-5 space-y-4">
              {recaps.map((recap) => (
                <li
                  key={recap.id}
                  className="rounded-2xl border border-border bg-surface p-5 shadow-sm"
                >
                  <h3 className="font-heading font-semibold">
                    {recap.period === 'WEEK' ? 'Weekly' : 'Monthly'} recap ·{' '}
                    {recap.periodStart.slice(0, 10)} to{' '}
                    {recap.periodEnd.slice(0, 10)}
                  </h3>
                  {recap.status === 'READY' ? (
                    <p className="mt-3 whitespace-pre-wrap leading-7">
                      {recap.content}
                    </p>
                  ) : (
                    <p role="status" className="mt-3 text-secondary">
                      {recap.status === 'PENDING'
                        ? 'Generating recap…'
                        : 'Recap is unavailable or outdated. Request it again.'}
                    </p>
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
