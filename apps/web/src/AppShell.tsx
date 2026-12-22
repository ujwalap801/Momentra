import { useEffect, useState, type ReactNode, type FormEvent } from 'react';

const apiBase =
  import.meta.env.VITE_API_BASE_URL || 'http://localhost:3000/api/v1';

const navigation = [
  ['dashboard', 'Dashboard', '▦'],
  ['memories', 'Memories', '▤'],
  ['journal', 'Journal', '▧'],
  ['ask', 'Ask Momentra', '✦'],
  ['people', 'People', '♧'],
  ['reminders', 'Reminders', '◷'],
  ['calendar', 'Calendar', '▣'],
  ['recaps', 'Recaps', '◈'],
] as const;

export function AppShell({ children }: { children: ReactNode }) {
  const [compact, setCompact] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const [query, setQuery] = useState('');
  const [notificationsOpen, setNotificationsOpen] = useState(false);
  const [moreOpen, setMoreOpen] = useState(false);
  const [profile, setProfile] = useState<{
    displayName?: string | null;
    email?: string;
  } | null>(null);
  const [upcoming, setUpcoming] = useState<
    { id: string; title: string; dueAt: string; status: string }[]
  >([]);
  const [notificationError, setNotificationError] = useState('');
  const active = window.location.pathname.split('/')[2] || 'dashboard';

  useEffect(() => {
    let activeRequest = true;
    void fetch(`${apiBase}/me`, { credentials: 'include' })
      .then(async (response) => {
        if (response.ok && activeRequest)
          setProfile(
            (await response.json()) as {
              displayName?: string | null;
              email?: string;
            },
          );
      })
      .catch(() => undefined);
    return () => {
      activeRequest = false;
    };
  }, []);

  useEffect(() => {
    const close = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setMenuOpen(false);
        setNotificationsOpen(false);
        setMoreOpen(false);
      }
    };
    window.addEventListener('keydown', close);
    return () => window.removeEventListener('keydown', close);
  }, []);

  useEffect(() => {
    void loadNotifications();
    const interval = window.setInterval(() => void loadNotifications(), 60_000);
    return () => window.clearInterval(interval);
  }, []);

  async function loadNotifications() {
    setNotificationError('');
    try {
      let response = await fetch(`${apiBase}/reminders`, {
        credentials: 'include',
      });
      if (response.status === 401) {
        const refreshed = await fetch(`${apiBase}/auth/refresh`, {
          method: 'POST',
          credentials: 'include',
        });
        if (refreshed.ok)
          response = await fetch(`${apiBase}/reminders`, {
            credentials: 'include',
          });
      }
      if (!response.ok) throw new Error('Could not load upcoming reminders.');
      const reminders = (await response.json()) as {
        id: string;
        title: string;
        dueAt: string;
        status: string;
      }[];
      setUpcoming(
        reminders
          .filter(
            (reminder) =>
              reminder.status === 'DUE' ||
              (reminder.status === 'SCHEDULED' &&
                new Date(reminder.dueAt).getTime() >= Date.now()),
          )
          .sort((a, b) => a.dueAt.localeCompare(b.dueAt))
          .slice(0, 5),
      );
    } catch (cause) {
      setNotificationError(
        cause instanceof Error ? cause.message : 'Could not load reminders.',
      );
    }
  }

  async function openNotifications() {
    setNotificationsOpen((open) => !open);
    if (!notificationsOpen) await loadNotifications();
  }

  async function completeReminder(id: string) {
    try {
      const response = await fetch(`${apiBase}/reminders/${id}/complete`, {
        method: 'POST',
        credentials: 'include',
      });
      if (!response.ok) throw new Error('Could not complete reminder.');
      await loadNotifications();
    } catch (cause) {
      setNotificationError(
        cause instanceof Error ? cause.message : 'Could not complete reminder.',
      );
    }
  }

  function search(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (query.trim().length >= 2)
      window.location.assign(
        `/app/search?q=${encodeURIComponent(query.trim())}`,
      );
  }

  async function signOut() {
    try {
      await fetch(`${apiBase}/auth/logout`, {
        method: 'POST',
        credentials: 'include',
      });
    } finally {
      window.location.assign('/');
    }
  }

  return (
    <div
      className={`min-h-screen bg-background lg:grid ${compact ? 'lg:grid-cols-[72px_minmax(0,1fr)]' : 'lg:grid-cols-[264px_minmax(0,1fr)]'}`}
    >
      <aside className="hidden border-r border-border bg-surface lg:sticky lg:top-0 lg:flex lg:h-screen lg:flex-col lg:p-4">
        <div className="flex min-h-16 items-center justify-between gap-2 px-2">
          <a
            href="/app/dashboard"
            className="flex min-w-0 items-center gap-3"
            aria-label="Momentra dashboard"
          >
            <span className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-primary font-heading text-xl font-bold text-white">
              M
            </span>
            {!compact && (
              <span className="truncate font-heading text-xl font-bold text-primary">
                Momentra
              </span>
            )}
          </a>
          {!compact && (
            <button
              type="button"
              onClick={() => setCompact(true)}
              aria-label="Collapse sidebar"
              className="rounded-lg px-2 py-1 text-secondary hover:bg-primary-light"
            >
              ‹
            </button>
          )}
        </div>
        {compact && (
          <button
            type="button"
            onClick={() => setCompact(false)}
            aria-label="Expand sidebar"
            className="mt-2 rounded-lg py-2 text-secondary hover:bg-primary-light"
          >
            ›
          </button>
        )}
        <nav
          aria-label="Workspace navigation"
          className="mt-8 flex flex-col gap-1"
        >
          {navigation.map(([path, label, icon]) => (
            <a
              key={path}
              href={`/app/${path}`}
              aria-current={active === path ? 'page' : undefined}
              title={compact ? label : undefined}
              className={`flex min-h-11 items-center gap-3 rounded-xl border-l-[3px] px-3 text-sm font-semibold ${active === path ? 'border-primary bg-primary-light text-primary' : 'border-transparent text-secondary hover:bg-background hover:text-foreground'}`}
            >
              <span
                aria-hidden="true"
                className="w-6 text-center text-xl font-normal"
              >
                {icon}
              </span>
              {!compact && <span>{label}</span>}
            </a>
          ))}
        </nav>
        <a
          href="/app/dashboard#capture"
          title={compact ? 'Capture memory' : undefined}
          className="mt-auto flex min-h-11 items-center justify-center gap-2 rounded-xl bg-primary px-3 font-semibold text-white hover:bg-primary-hover"
        >
          <span aria-hidden="true">＋</span>
          {!compact && 'Capture memory'}
        </a>
        <a
          href="/app/settings"
          aria-current={active === 'settings' ? 'page' : undefined}
          title={compact ? 'Settings' : undefined}
          className={`mt-4 flex min-h-11 items-center gap-3 rounded-xl px-3 text-sm font-semibold ${active === 'settings' ? 'bg-primary-light text-primary' : 'text-secondary hover:bg-background'}`}
        >
          <span aria-hidden="true" className="w-6 text-center text-xl">
            ⚙
          </span>
          {!compact && 'Settings'}
        </a>
      </aside>
      <div className="min-w-0">
        <header className="sticky top-0 z-20 border-b border-border bg-surface/95 px-4 py-3 backdrop-blur-sm sm:px-6 lg:px-8">
          <div className="mx-auto flex max-w-7xl items-center gap-3">
            <a
              href="/app/dashboard"
              className="font-heading text-lg font-bold text-primary lg:hidden"
            >
              Momentra
            </a>
            <form role="search" onSubmit={search} className="min-w-0 flex-1">
              <label htmlFor="global-search" className="sr-only">
                Search memories, people, or moments
              </label>
              <div className="flex min-h-11 items-center rounded-xl border border-border bg-background px-3 focus-within:border-primary">
                <span aria-hidden="true" className="mr-2 text-secondary">
                  ⌕
                </span>
                <input
                  id="global-search"
                  value={query}
                  onChange={(event) => setQuery(event.target.value)}
                  minLength={2}
                  maxLength={100}
                  placeholder="Search memories, people, or moments..."
                  className="w-full min-w-0 bg-transparent text-sm outline-none placeholder:text-secondary"
                />
                <button type="submit" className="sr-only">
                  Search
                </button>
              </div>
            </form>
            <a
              href="/app/dashboard#capture"
              className="hidden min-h-11 items-center rounded-xl bg-primary px-4 text-sm font-semibold text-white hover:bg-primary-hover sm:inline-flex"
            >
              ＋ Capture memory
            </a>
            <div className="relative">
              <button
                type="button"
                onClick={() => void openNotifications()}
                aria-label="Upcoming reminders"
                aria-expanded={notificationsOpen}
                className="flex size-11 items-center justify-center rounded-xl text-xl text-secondary hover:bg-primary-light"
              >
                <svg
                  aria-hidden="true"
                  width="22"
                  height="22"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="1.8"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                >
                  <path d="M18 8a6 6 0 0 0-12 0c0 7-3 7-3 9h18c0-2-3-2-3-9" />
                  <path d="M10 21h4" />
                </svg>
                {upcoming.some((reminder) => reminder.status === 'DUE') && (
                  <span
                    aria-hidden="true"
                    className="absolute right-1 top-1 size-2 rounded-full bg-primary"
                  />
                )}
              </button>
              {notificationsOpen && (
                <div className="absolute right-0 top-12 w-72 rounded-xl border border-border bg-surface p-4 text-sm shadow-lg">
                  <h2 className="font-heading font-semibold">
                    Upcoming reminders
                  </h2>
                  {notificationError ? (
                    <p role="alert" className="mt-3 text-error">
                      {notificationError}
                    </p>
                  ) : upcoming.length ? (
                    <ul className="mt-3 space-y-2">
                      {upcoming.map((reminder) => (
                        <li
                          key={reminder.id}
                          className="border-t border-border pt-2"
                        >
                          <p className="font-medium">{reminder.title}</p>
                          {reminder.status === 'DUE' && (
                            <span className="text-xs font-semibold text-warning">
                              Due now
                            </span>
                          )}
                          <time
                            dateTime={reminder.dueAt}
                            className="text-xs text-secondary"
                          >
                            {new Date(reminder.dueAt).toLocaleString()}
                          </time>
                          <button
                            type="button"
                            onClick={() => void completeReminder(reminder.id)}
                            className="mt-1 block text-xs font-semibold text-primary"
                          >
                            Complete
                          </button>
                        </li>
                      ))}
                    </ul>
                  ) : (
                    <p className="mt-3 text-secondary">
                      No upcoming reminders.
                    </p>
                  )}
                  <a
                    href="/app/reminders"
                    className="mt-3 inline-block font-semibold text-primary"
                  >
                    View all reminders
                  </a>
                </div>
              )}
            </div>
            <div className="relative">
              <button
                type="button"
                onClick={() => setMenuOpen(!menuOpen)}
                aria-label="Profile menu"
                aria-expanded={menuOpen}
                className="flex size-11 items-center justify-center rounded-full border border-border bg-primary-light font-semibold text-primary"
              >
                {(profile?.displayName || profile?.email || 'M')
                  .charAt(0)
                  .toUpperCase()}
              </button>
              {menuOpen && (
                <div className="absolute right-0 top-12 w-52 rounded-xl border border-border bg-surface p-2 text-sm shadow-lg">
                  <p className="truncate border-b border-border px-3 py-2 font-semibold">
                    {profile?.displayName || profile?.email || 'Your profile'}
                  </p>
                  <a
                    href="/app/settings"
                    className="mt-1 block rounded-lg px-3 py-2 hover:bg-background"
                  >
                    Settings
                  </a>
                  <button
                    type="button"
                    onClick={() => void signOut()}
                    className="w-full rounded-lg px-3 py-2 text-left hover:bg-background"
                  >
                    Sign out
                  </button>
                </div>
              )}
            </div>
          </div>
        </header>
        {children}
        <nav
          aria-label="Mobile workspace navigation"
          className="fixed inset-x-0 bottom-0 z-20 flex justify-around border-t border-border bg-surface px-2 pb-[env(safe-area-inset-bottom)] lg:hidden"
        >
          {navigation
            .filter(([path]) =>
              ['dashboard', 'memories', 'ask', 'journal'].includes(path),
            )
            .map(([path, label, icon]) => (
              <a
                key={path}
                href={`/app/${path}`}
                aria-current={active === path ? 'page' : undefined}
                className={`flex min-h-14 flex-col items-center justify-center px-2 text-xs ${active === path ? 'text-primary' : 'text-secondary'}`}
              >
                <span aria-hidden="true" className="text-lg">
                  {icon}
                </span>
                {label.replace(' Momentra', '')}
              </a>
            ))}
          <button
            type="button"
            onClick={() => setMoreOpen((open) => !open)}
            aria-expanded={moreOpen}
            aria-label="More navigation"
            className="flex min-h-14 flex-col items-center justify-center px-2 text-xs text-secondary"
          >
            <span aria-hidden="true" className="text-lg">
              ☰
            </span>
            More
          </button>
        </nav>
        {moreOpen && (
          <nav
            aria-label="More workspace navigation"
            className="fixed bottom-16 right-3 z-20 w-52 rounded-2xl border border-border bg-surface p-2 shadow-lg lg:hidden"
          >
            {navigation
              .filter(([path]) =>
                ['people', 'reminders', 'calendar', 'recaps'].includes(path),
              )
              .map(([path, label]) => (
                <a
                  key={path}
                  href={`/app/${path}`}
                  className="block rounded-lg px-3 py-2 text-sm font-medium hover:bg-background"
                >
                  {label}
                </a>
              ))}
            <a
              href="/app/settings"
              className="block rounded-lg px-3 py-2 text-sm font-medium hover:bg-background"
            >
              Settings
            </a>
          </nav>
        )}
      </div>
    </div>
  );
}
