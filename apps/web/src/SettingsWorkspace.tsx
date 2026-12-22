import { useEffect, useState } from 'react';

const apiBase =
  import.meta.env.VITE_API_BASE_URL || 'http://localhost:3000/api/v1';
const api = (path: string, init?: RequestInit) =>
  fetch(`${apiBase}${path}`, { credentials: 'include', ...init });

export function SettingsWorkspace() {
  const [profile, setProfile] = useState<{
    email: string;
    displayName: string | null;
    timezone: string;
  } | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  useEffect(() => {
    void (async () => {
      let response = await api('/me');
      if (response.status === 401) {
        const refreshed = await api('/auth/refresh', { method: 'POST' });
        if (refreshed.ok) response = await api('/me');
      }
      if (response.status === 401) {
        window.location.assign('/login');
        return;
      }
      if (!response.ok) throw new Error('Could not load settings.');
      setProfile(await response.json());
    })().catch((cause: unknown) =>
      setError(
        cause instanceof Error ? cause.message : 'Could not load settings.',
      ),
    );
  }, []);
  async function download() {
    setBusy(true);
    setError('');
    try {
      const response = await api('/me/export');
      if (response.status === 401) {
        window.location.assign('/login');
        return;
      }
      if (!response.ok) throw new Error('Could not export account data.');
      const blob = await response.blob();
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = 'momentra-export.json';
      link.click();
      URL.revokeObjectURL(url);
    } catch (cause) {
      setError(
        cause instanceof Error
          ? cause.message
          : 'Could not export account data.',
      );
    } finally {
      setBusy(false);
    }
  }
  return (
    <>
      <main className="mx-auto max-w-3xl px-4 py-8 sm:px-8">
        <h1 className="font-heading text-3xl font-bold">Settings</h1>
        {error && (
          <p
            role="alert"
            className="mt-6 rounded-xl border border-error p-4 text-error"
          >
            {error}
          </p>
        )}
        <section className="mt-6 rounded-2xl border border-border bg-surface p-6">
          <h2 className="font-heading text-xl font-semibold">Your account</h2>
          {profile ? (
            <dl className="mt-4 space-y-2 text-sm">
              <div>
                <dt className="font-semibold">Email</dt>
                <dd>{profile.email}</dd>
              </div>
              <div>
                <dt className="font-semibold">Name</dt>
                <dd>{profile.displayName || 'Not set'}</dd>
              </div>
              <div>
                <dt className="font-semibold">Timezone</dt>
                <dd>{profile.timezone}</dd>
              </div>
            </dl>
          ) : (
            <p className="mt-3 text-secondary">Loading profile…</p>
          )}
        </section>
        <section className="mt-6 rounded-2xl border border-border bg-surface p-6">
          <h2 className="font-heading text-xl font-semibold">
            Export your data
          </h2>
          <p className="mt-2 text-sm leading-6 text-secondary">
            Download your saved memories, journal entries, people, reminders,
            conversations, recaps, and calendar event details as JSON. Private
            audio files are not included in this export.
          </p>
          <button
            disabled={busy}
            onClick={() => void download()}
            className="mt-4 min-h-11 rounded-xl bg-primary px-5 font-semibold text-white disabled:opacity-50"
          >
            {busy ? 'Preparing export…' : 'Download JSON export'}
          </button>
        </section>
      </main>
    </>
  );
}
