import { useEffect, useState } from 'react';

const apiBase =
  import.meta.env.VITE_API_BASE_URL || 'http://localhost:3000/api/v1';
type Memory = { id: string; content: string; kind?: string; createdAt: string };
type Person = { id: string; name: string; notes: string };

export function SearchWorkspace() {
  const query =
    new URLSearchParams(window.location.search).get('q')?.trim() || '';
  const [memories, setMemories] = useState<Memory[]>([]);
  const [people, setPeople] = useState<Person[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    let active = true;
    async function search() {
      if (!query) {
        setLoading(false);
        return;
      }
      try {
        const url = `${apiBase}/search?q=${encodeURIComponent(query)}`;
        let response = await fetch(url, { credentials: 'include' });
        if (response.status === 401) {
          const refreshed = await fetch(`${apiBase}/auth/refresh`, {
            method: 'POST',
            credentials: 'include',
          });
          if (refreshed.ok)
            response = await fetch(url, { credentials: 'include' });
        }
        if (response.status === 401) {
          window.location.assign('/login');
          return;
        }
        if (!response.ok)
          throw new Error('Search is unavailable. Please try again.');
        const result = (await response.json()) as {
          memories: Memory[];
          people: Person[];
        };
        if (active) {
          setMemories(result.memories);
          setPeople(result.people);
        }
      } catch (cause) {
        if (active)
          setError(cause instanceof Error ? cause.message : 'Search failed.');
      } finally {
        if (active) setLoading(false);
      }
    }
    void search();
    return () => {
      active = false;
    };
  }, [query]);

  return (
    <main className="mx-auto w-full max-w-5xl px-4 pb-24 pt-8 sm:px-8 lg:pb-12">
      <h1 className="font-heading text-3xl font-bold">Search results</h1>
      <p className="mt-2 text-secondary">
        {query
          ? `Matches for “${query}” in your memories and people.`
          : 'Enter a search term in the top bar.'}
      </p>
      {error && (
        <p
          role="alert"
          className="mt-6 rounded-xl border border-error/30 bg-surface p-4 text-error"
        >
          {error}
        </p>
      )}
      {loading ? (
        <p className="mt-8 text-secondary">Searching…</p>
      ) : query && !error && memories.length + people.length === 0 ? (
        <p className="mt-8 rounded-2xl border border-border bg-surface p-6 text-secondary">
          No matching memories or people found.
        </p>
      ) : (
        <div className="mt-8 grid gap-6 md:grid-cols-2">
          <section>
            <h2 className="font-heading text-xl font-semibold">
              Memories ({memories.length})
            </h2>
            <ul className="mt-4 space-y-3">
              {memories.map((memory) => (
                <li
                  key={memory.id}
                  className="rounded-2xl border border-border bg-surface p-4"
                >
                  <a
                    href={`/app/memories#${memory.id}`}
                    className="font-semibold hover:text-primary"
                  >
                    {memory.kind === 'VOICE' ? 'Voice note' : 'Memory'} ·{' '}
                    {new Date(memory.createdAt).toLocaleDateString()}
                  </a>
                  <p className="mt-2 line-clamp-3 whitespace-pre-wrap text-sm text-secondary">
                    {memory.content}
                  </p>
                </li>
              ))}
            </ul>
          </section>
          <section>
            <h2 className="font-heading text-xl font-semibold">
              People ({people.length})
            </h2>
            <ul className="mt-4 space-y-3">
              {people.map((person) => (
                <li
                  key={person.id}
                  className="rounded-2xl border border-border bg-surface p-4"
                >
                  <a
                    href={`/app/people?person=${person.id}`}
                    className="font-semibold hover:text-primary"
                  >
                    {person.name}
                  </a>
                  {person.notes && (
                    <p className="mt-2 line-clamp-3 text-sm text-secondary">
                      {person.notes}
                    </p>
                  )}
                </li>
              ))}
            </ul>
          </section>
        </div>
      )}
    </main>
  );
}
