import { useEffect, useState, type FormEvent } from 'react';
import { VoiceCapture } from './VoiceCapture';

const apiBase =
  import.meta.env.VITE_API_BASE_URL || 'http://localhost:3000/api/v1';

type Memory = {
  id: string;
  content: string;
  createdAt: string;
  indexStatus: 'PENDING' | 'INDEXED' | 'FAILED';
  kind?: 'TEXT' | 'VOICE' | 'DOCUMENT';
  attachment?: {
    status: 'PENDING' | 'READY' | 'FAILED' | 'DELETED';
    filename?: string | null;
  } | null;
  localDate?: string | null;
};

function todayLocal() {
  const date = new Date();
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
}

async function api(path: string, init?: RequestInit) {
  return fetch(`${apiBase}${path}`, { credentials: 'include', ...init });
}

export function LoginPage() {
  return (
    <main className="flex min-h-screen items-center justify-center bg-background px-4">
      <div className="w-full max-w-md rounded-2xl border border-border bg-surface p-8 text-center shadow-sm">
        <a href="/" className="font-heading text-2xl font-bold">
          Momentra
        </a>
        <h1 className="mt-8 font-heading text-3xl font-bold">Welcome back</h1>
        <p className="mt-3 text-secondary">
          Your private space for the moments that matter.
        </p>
        <a
          href={`${apiBase}/auth/google`}
          className="mt-8 inline-flex min-h-11 w-full items-center justify-center rounded-xl bg-primary px-5 font-semibold text-white hover:bg-primary-hover focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
        >
          Continue with Google
        </a>
        <p className="mt-6 text-sm text-secondary">
          Sign in to capture and revisit your memories.
        </p>
      </div>
    </main>
  );
}

export function MemoryWorkspace() {
  const [memories, setMemories] = useState<Memory[]>([]);
  const [content, setContent] = useState('');
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editContent, setEditContent] = useState('');
  const [busyId, setBusyId] = useState<string | null>(null);
  const [error, setError] = useState('');
  const [dateFrom, setDateFrom] = useState(todayLocal);
  const [dateTo, setDateTo] = useState(todayLocal);
  const [dateResults, setDateResults] = useState<Memory[] | null>(null);
  const [typeFilter, setTypeFilter] = useState<
    'ALL' | 'TEXT' | 'VOICE' | 'DOCUMENT'
  >('ALL');
  const [statusFilter, setStatusFilter] = useState<
    'ALL' | 'INDEXED' | 'PENDING' | 'FAILED'
  >('ALL');

  async function refreshMemories() {
    const response = await api('/memories');
    if (response.status === 401) {
      window.location.assign('/login');
      return;
    }
    if (!response.ok) {
      setError('Could not refresh memories.');
      return;
    }
    setMemories((await response.json()) as Memory[]);
  }

  async function searchDates(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError('');
    try {
      const params = new URLSearchParams({ from: dateFrom, to: dateTo });
      const response = await api(`/memories?${params}`);
      if (response.status === 401) {
        window.location.assign('/login');
        return;
      }
      if (!response.ok)
        throw new Error(
          'Could not search this date range. Use a range of at most 366 days.',
        );
      setDateResults((await response.json()) as Memory[]);
    } catch (cause) {
      setError(
        cause instanceof Error ? cause.message : 'Could not search dates.',
      );
    }
  }

  async function retryVoice(id: string) {
    setBusyId(id);
    setError('');
    try {
      const response = await api(`/memories/${id}/transcribe`, {
        method: 'POST',
      });
      if (response.status === 401) {
        window.location.assign('/login');
        return;
      }
      if (!response.ok) throw new Error('Could not retry transcription.');
      await refreshMemories();
    } catch (cause) {
      setError(
        cause instanceof Error
          ? cause.message
          : 'Could not retry transcription.',
      );
    } finally {
      setBusyId(null);
    }
  }

  useEffect(() => {
    let active = true;
    async function load() {
      try {
        let response = await api('/memories');
        if (response.status === 401) {
          const refreshed = await api('/auth/refresh', { method: 'POST' });
          if (refreshed.ok) response = await api('/memories');
        }
        if (response.status === 401) {
          window.location.assign('/login');
          return;
        }
        if (!response.ok)
          throw new Error('Could not load your memories. Try again.');
        const data = (await response.json()) as Memory[];
        if (active) setMemories(data);
      } catch (cause) {
        if (active)
          setError(
            cause instanceof Error ? cause.message : 'Could not load memories.',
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

  async function capture(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const text = content.trim();
    if (!text || saving) return;
    setSaving(true);
    setError('');
    try {
      const response = await api('/memories', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ content: text, localDate: todayLocal() }),
      });
      if (response.status === 401) {
        window.location.assign('/login');
        return;
      }
      if (!response.ok)
        throw new Error('Could not save this memory. Try again.');
      const memory = (await response.json()) as Memory;
      setMemories((current) => [memory, ...current]);
      setContent('');
    } catch (cause) {
      setError(
        cause instanceof Error ? cause.message : 'Could not save this memory.',
      );
    } finally {
      setSaving(false);
    }
  }

  async function updateMemory(id: string) {
    const text = editContent.trim();
    if (!text || busyId) return;
    setBusyId(id);
    setError('');
    try {
      const response = await api(`/memories/${id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ content: text }),
      });
      if (response.status === 401) {
        window.location.assign('/login');
        return;
      }
      if (!response.ok)
        throw new Error('Could not update this memory. Try again.');
      const updated = (await response.json()) as Memory;
      setMemories((current) =>
        current.map((memory) => (memory.id === id ? updated : memory)),
      );
      setEditingId(null);
    } catch (cause) {
      setError(
        cause instanceof Error
          ? cause.message
          : 'Could not update this memory.',
      );
    } finally {
      setBusyId(null);
    }
  }

  async function deleteMemory(id: string) {
    if (!window.confirm('Delete this memory?')) return;
    setBusyId(id);
    setError('');
    try {
      const response = await api(`/memories/${id}`, { method: 'DELETE' });
      if (response.status === 401) {
        window.location.assign('/login');
        return;
      }
      if (!response.ok)
        throw new Error('Could not delete this memory. Try again.');
      setMemories((current) => current.filter((memory) => memory.id !== id));
    } catch (cause) {
      setError(
        cause instanceof Error
          ? cause.message
          : 'Could not delete this memory.',
      );
    } finally {
      setBusyId(null);
    }
  }

  return (
    <>
      <main className="mx-auto w-full max-w-7xl px-4 pb-24 py-8 sm:px-8 lg:pb-12">
        <header className="flex items-center justify-between gap-4">
          <div>
            <h1 className="mt-1 font-heading text-3xl font-bold">Memories</h1>
            <p className="mt-2 text-secondary">
              Everything you’ve captured, ready when you need it.
            </p>
          </div>
        </header>
        <form
          onSubmit={(event) => void capture(event)}
          className="mt-8 rounded-2xl border border-border bg-surface p-5 shadow-sm"
        >
          <label
            htmlFor="memory-content"
            className="font-heading text-lg font-semibold"
          >
            Capture a memory
          </label>
          <textarea
            id="memory-content"
            value={content}
            onChange={(event) => setContent(event.target.value)}
            maxLength={20000}
            rows={4}
            placeholder="What would you like to remember?"
            className="mt-4 w-full resize-y rounded-xl border border-border bg-background p-4 outline-none focus:border-primary"
          />
          <div className="mt-4 flex justify-end">
            <button
              disabled={!content.trim() || saving}
              className="min-h-11 rounded-xl bg-primary px-5 font-semibold text-white hover:bg-primary-hover disabled:cursor-not-allowed disabled:opacity-50"
            >
              {saving ? 'Saving…' : 'Save memory'}
            </button>
          </div>
        </form>
        <VoiceCapture onSaved={() => void refreshMemories()} />
        {error && (
          <p
            role="alert"
            className="mt-5 rounded-xl border border-error/20 bg-surface p-4 text-error"
          >
            {error}
          </p>
        )}
        <section
          aria-label="Find memories by date"
          className="mt-9 rounded-2xl border border-border bg-surface p-5"
        >
          <h2 className="font-heading text-xl font-semibold">Find by date</h2>
          <form
            onSubmit={(event) => void searchDates(event)}
            className="mt-4 flex flex-wrap items-end gap-3"
          >
            <label className="text-sm font-medium">
              From
              <input
                type="date"
                value={dateFrom}
                onChange={(event) => setDateFrom(event.target.value)}
                required
                className="mt-1 block min-h-11 rounded-xl border border-border bg-background px-3"
              />
            </label>
            <label className="text-sm font-medium">
              To
              <input
                type="date"
                value={dateTo}
                onChange={(event) => setDateTo(event.target.value)}
                required
                className="mt-1 block min-h-11 rounded-xl border border-border bg-background px-3"
              />
            </label>
            <button className="min-h-11 rounded-xl border border-border px-5 font-semibold hover:bg-primary-light">
              Search
            </button>
          </form>
          {dateResults && (
            <div className="mt-4" aria-live="polite">
              {dateResults.length ? (
                <ul className="space-y-2">
                  {dateResults.map((memory) => (
                    <li key={memory.id}>
                      <a
                        href={`#${memory.id}`}
                        className="text-primary hover:underline"
                      >
                        {memory.localDate?.slice(0, 10)} ·{' '}
                        {memory.content.slice(0, 100) ||
                          'Voice note awaiting transcription'}
                      </a>
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="text-secondary">
                  No memories in this date range.
                </p>
              )}
            </div>
          )}
        </section>
        <section aria-label="Saved memories" className="mt-9">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h2 className="font-heading text-2xl font-semibold">
              Memory archive
            </h2>
            <div className="flex flex-wrap gap-2">
              <label className="sr-only" htmlFor="memory-type-filter">
                Memory type
              </label>
              <select
                id="memory-type-filter"
                value={typeFilter}
                onChange={(event) =>
                  setTypeFilter(event.target.value as typeof typeFilter)
                }
                className="min-h-10 rounded-xl border border-border bg-surface px-3 text-sm"
              >
                <option value="ALL">All types</option>
                <option value="TEXT">Text</option>
                <option value="VOICE">Voice</option>
                <option value="DOCUMENT">Files</option>
              </select>
              <label className="sr-only" htmlFor="memory-status-filter">
                Indexing status
              </label>
              <select
                id="memory-status-filter"
                value={statusFilter}
                onChange={(event) =>
                  setStatusFilter(event.target.value as typeof statusFilter)
                }
                className="min-h-10 rounded-xl border border-border bg-surface px-3 text-sm"
              >
                <option value="ALL">All statuses</option>
                <option value="INDEXED">Indexed</option>
                <option value="PENDING">Processing</option>
                <option value="FAILED">Needs attention</option>
              </select>
            </div>
          </div>
          <button
            type="button"
            onClick={() => void refreshMemories()}
            className="mt-2 text-sm font-semibold text-primary hover:underline"
          >
            Refresh status
          </button>
          {loading ? (
            <p className="mt-5 text-secondary">Loading memories…</p>
          ) : memories.filter(
              (memory) =>
                (typeFilter === 'ALL' || memory.kind === typeFilter) &&
                (statusFilter === 'ALL' || memory.indexStatus === statusFilter),
            ).length === 0 ? (
            <p className="mt-5 rounded-2xl border border-border bg-surface p-8 text-secondary">
              No memories match these filters yet.
            </p>
          ) : (
            <ul className="mt-5 space-y-4">
              {memories
                .filter(
                  (memory) =>
                    (typeFilter === 'ALL' || memory.kind === typeFilter) &&
                    (statusFilter === 'ALL' ||
                      memory.indexStatus === statusFilter),
                )
                .map((memory) => (
                  <li
                    key={memory.id}
                    id={memory.id}
                    className="rounded-2xl border border-border bg-surface p-5 shadow-sm"
                  >
                    {editingId === memory.id ? (
                      <div>
                        <label
                          htmlFor={`edit-${memory.id}`}
                          className="font-semibold"
                        >
                          Edit memory
                        </label>
                        <textarea
                          id={`edit-${memory.id}`}
                          value={editContent}
                          onChange={(event) =>
                            setEditContent(event.target.value)
                          }
                          maxLength={20000}
                          rows={4}
                          className="mt-3 w-full rounded-xl border border-border bg-background p-4 outline-none focus:border-primary"
                        />
                        <div className="mt-3 flex gap-3">
                          <button
                            type="button"
                            disabled={
                              !editContent.trim() || busyId === memory.id
                            }
                            onClick={() => void updateMemory(memory.id)}
                            className="rounded-xl bg-primary px-4 py-2 font-semibold text-white disabled:opacity-50"
                          >
                            Save changes
                          </button>
                          <button
                            type="button"
                            onClick={() => setEditingId(null)}
                            className="rounded-xl border border-border px-4 py-2 font-medium"
                          >
                            Cancel
                          </button>
                        </div>
                      </div>
                    ) : (
                      <div>
                        <p className="whitespace-pre-wrap leading-7">
                          {memory.content ||
                            'Voice note awaiting transcription.'}
                        </p>
                        {memory.kind === 'VOICE' && (
                          <audio
                            controls
                            preload="none"
                            src={`${apiBase}/memories/${memory.id}/audio`}
                            className="mt-4 w-full"
                            aria-label="Saved voice note"
                          />
                        )}
                        {memory.kind === 'DOCUMENT' && (
                          <a
                            href={`${apiBase}/memories/${memory.id}/file`}
                            className="mt-3 inline-block text-sm font-semibold text-primary hover:underline"
                          >
                            Download {memory.attachment?.filename || 'file'}
                          </a>
                        )}
                      </div>
                    )}
                    <div className="mt-4 flex flex-wrap justify-between gap-2 text-sm text-secondary">
                      <time dateTime={memory.createdAt}>
                        {new Date(memory.createdAt).toLocaleString()}
                      </time>
                      <span>
                        {memory.attachment?.status === 'PENDING'
                          ? 'Transcribing…'
                          : memory.attachment?.status === 'FAILED'
                            ? 'Transcription failed'
                            : memory.indexStatus === 'PENDING'
                              ? 'Indexing pending'
                              : memory.indexStatus === 'FAILED'
                                ? 'Indexing failed'
                                : 'Indexed'}
                      </span>
                    </div>
                    {editingId !== memory.id && (
                      <div className="mt-4 flex gap-4 text-sm font-semibold">
                        {memory.attachment?.status === 'FAILED' && (
                          <button
                            type="button"
                            disabled={busyId === memory.id}
                            onClick={() => void retryVoice(memory.id)}
                            className="text-primary hover:underline"
                          >
                            Retry transcription
                          </button>
                        )}
                        <button
                          type="button"
                          disabled={
                            memory.kind === 'VOICE' &&
                            memory.attachment?.status !== 'READY'
                          }
                          onClick={() => {
                            setEditingId(memory.id);
                            setEditContent(memory.content);
                          }}
                          className="text-primary hover:underline disabled:opacity-50"
                        >
                          Edit
                        </button>
                        <button
                          type="button"
                          disabled={busyId === memory.id}
                          onClick={() => void deleteMemory(memory.id)}
                          className="text-error hover:underline disabled:opacity-50"
                        >
                          Delete
                        </button>
                      </div>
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
