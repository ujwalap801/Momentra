import { LoginPage, MemoryWorkspace } from './MemoryWorkspace';
import { AskWorkspace } from './AskWorkspace';
import { JournalWorkspace } from './JournalWorkspace';
import { RecapsWorkspace } from './RecapsWorkspace';
import { PeopleWorkspace } from './PeopleWorkspace';
import { ActionsWorkspace } from './ActionsWorkspace';
import { SettingsWorkspace } from './SettingsWorkspace';
import { AppShell } from './AppShell';
import { DashboardWorkspace } from './DashboardWorkspace';
import { SearchWorkspace } from './SearchWorkspace';

function Arrow() {
  return <span aria-hidden="true">→</span>;
}

function ButtonLink({
  children,
  href,
  secondary = false,
}: {
  children: React.ReactNode;
  href: string;
  secondary?: boolean;
}) {
  return (
    <a
      className={`inline-flex min-h-11 items-center justify-center gap-2 rounded-xl px-5 text-sm font-semibold transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary ${secondary ? 'border border-border bg-surface text-foreground hover:bg-primary-light' : 'bg-primary text-white shadow-sm hover:bg-primary-hover'}`}
      href={href}
    >
      {children}
    </a>
  );
}

function Check() {
  return (
    <span aria-hidden="true" className="text-primary">
      ✓
    </span>
  );
}

function FeatureCard({
  icon,
  title,
  children,
}: {
  icon: string;
  title: string;
  children: React.ReactNode;
}) {
  return (
    <article className="rounded-2xl border border-border bg-surface p-6 shadow-[0_2px_8px_rgb(24_24_27/0.04)] sm:p-8">
      <span
        className="inline-flex rounded-xl bg-primary-light px-3 py-2 text-xl text-primary"
        aria-hidden="true"
      >
        {icon}
      </span>
      <h3 className="mt-6 font-heading text-xl font-semibold tracking-tight">
        {title}
      </h3>
      <p className="mt-3 text-[15px] leading-6 text-secondary">{children}</p>
    </article>
  );
}

function ProductPreview() {
  return (
    <section
      aria-label="Momentra product preview"
      className="rounded-2xl border border-border bg-surface p-4 shadow-[0_12px_30px_rgb(24_24_27/0.06)] sm:p-6"
    >
      <div className="rounded-xl border border-border bg-background p-4">
        <div className="flex items-center justify-between gap-3 text-sm">
          <span className="min-w-0 truncate font-semibold text-foreground">
            🎙 Voice note: Dad&apos;s masala chai recipe
          </span>
          <span className="shrink-0 text-secondary">0:42</span>
        </div>
        <div
          className="mt-4 flex h-10 items-center gap-4 rounded-lg bg-surface px-3"
          aria-hidden="true"
        >
          {[16, 28, 12, 32, 16, 26, 14, 22].map((height, index) => (
            <span
              key={index}
              className="w-1 rounded-full bg-primary"
              style={{ height }}
            />
          ))}
        </div>
      </div>
      <div className="mt-4 rounded-xl border border-border p-4 sm:p-5">
        <p className="font-heading text-lg font-semibold">
          What did Priya say about the Bengaluru trip?
        </p>
        <p className="mt-3 text-sm leading-6 text-secondary">
          Priya prefers staying in Indiranagar and would like to visit the
          botanical gardens on Saturday morning.
        </p>
        <div className="mt-4 flex flex-wrap gap-2">
          <span className="rounded-md bg-primary-light px-2.5 py-1 text-xs font-medium text-primary">
            ▱ Trip notes
          </span>
          <span className="rounded-md bg-primary-light px-2.5 py-1 text-xs font-medium text-primary">
            🎙 Voice log, 18 May
          </span>
        </div>
      </div>
      <div className="mt-4 grid gap-4 sm:grid-cols-2">
        <div className="rounded-xl border border-border p-4">
          <p className="font-heading font-semibold">▣ Reminder proposal</p>
          <p className="mt-3 text-sm leading-5 text-secondary">
            Buy cardamom and fresh ginger for chai tomorrow at 5 PM.
          </p>
          <div className="mt-4 flex gap-3 text-sm font-semibold">
            <span className="rounded-lg bg-primary px-3 py-2 text-white">
              Confirm
            </span>
            <span className="px-2 py-2 text-secondary">Dismiss</span>
          </div>
        </div>
        <div className="rounded-xl border border-border p-4">
          <p className="font-heading font-semibold">✦ Weekly recap</p>
          <p className="mt-3 text-sm leading-5 text-secondary">
            You made progress on your portfolio and called Mom twice.
          </p>
          <span className="mt-5 inline-block text-sm font-semibold text-primary">
            View recap <Arrow />
          </span>
        </div>
      </div>
    </section>
  );
}

export function App() {
  if (window.location.pathname === '/login') return <LoginPage />;
  if (window.location.pathname.startsWith('/app/')) {
    const path = window.location.pathname.split('/')[2];
    const page =
      path === 'dashboard' ? (
        <DashboardWorkspace />
      ) : path === 'ask' ? (
        <AskWorkspace />
      ) : path === 'journal' ? (
        <JournalWorkspace />
      ) : path === 'recaps' ? (
        <RecapsWorkspace />
      ) : path === 'people' ? (
        <PeopleWorkspace />
      ) : path === 'reminders' ? (
        <ActionsWorkspace mode="reminders" />
      ) : path === 'calendar' ? (
        <ActionsWorkspace mode="calendar" />
      ) : path === 'settings' ? (
        <SettingsWorkspace />
      ) : path === 'search' ? (
        <SearchWorkspace />
      ) : (
        <MemoryWorkspace />
      );
    return <AppShell>{page}</AppShell>;
  }
  return (
    <div className="min-h-screen overflow-x-hidden bg-background">
      <header className="mx-auto flex max-w-7xl items-center justify-between gap-4 px-4 py-5 sm:px-6 lg:px-8">
        <a
          className="font-heading text-2xl font-bold tracking-tight"
          href="#top"
          aria-label="Momentra home"
        >
          Momentra
        </a>
        <nav
          aria-label="Primary navigation"
          className="hidden items-center gap-8 text-sm font-medium text-secondary md:flex"
        >
          <a href="#how-it-works">How it works</a>
          <a href="#features">Features</a>
          <a href="#privacy">Privacy</a>
        </nav>
        <div className="flex items-center gap-2 sm:gap-3">
          <ButtonLink href="/login" secondary>
            Log in
          </ButtonLink>
          <ButtonLink href="/login">Get started</ButtonLink>
        </div>
      </header>
      <main id="top">
        <section className="mx-auto grid max-w-7xl gap-12 px-4 pb-20 pt-14 sm:px-6 sm:pt-20 lg:grid-cols-[minmax(0,0.92fr)_minmax(0,1.08fr)] lg:items-center lg:gap-16 lg:px-8 lg:pb-28">
          <div>
            <span className="inline-flex items-center gap-2 rounded-full bg-primary-light px-3 py-2 text-sm font-semibold text-primary">
              ▣ Your private memory companion
            </span>
            <h1 className="mt-7 max-w-xl font-heading text-4xl font-bold leading-[1.12] tracking-tight sm:text-5xl lg:text-6xl">
              Capture anything. Remember everything. Act at the right time.
            </h1>
            <p className="mt-6 max-w-xl text-lg leading-8 text-secondary">
              Capture thoughts by text or voice, ask grounded questions of saved
              memories, and turn intent into reminders and calendar events you
              explicitly confirm.
            </p>
            <div className="mt-8 flex flex-wrap gap-3">
              <ButtonLink href="/login">
                Get started <Arrow />
              </ButtonLink>
              <ButtonLink href="#how-it-works" secondary>
                See how it works
              </ButtonLink>
            </div>
            <p className="mt-8 text-sm text-secondary">
              ▧ Private by design. You stay in control.
            </p>
          </div>
          <ProductPreview />
        </section>
        <section
          id="how-it-works"
          className="border-y border-border bg-surface/60 py-20 sm:py-24"
        >
          <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
            <div className="mx-auto max-w-2xl text-center">
              <p className="text-sm font-semibold uppercase tracking-[0.16em] text-primary">
                Designed for clarity and focus
              </p>
              <h2 className="mt-3 font-heading text-3xl font-bold tracking-tight sm:text-4xl">
                Your memories, useful when they matter.
              </h2>
              <p className="mt-4 text-lg leading-7 text-secondary">
                A calm place to capture life as it happens, revisit meaningful
                details, and follow through with intention.
              </p>
            </div>
            <div id="features" className="mt-12 grid gap-5 md:grid-cols-3">
              <FeatureCard icon="✦" title="Capture naturally">
                Write a quick thought or record a voice note. Your original
                words remain the source of truth.
              </FeatureCard>
              <FeatureCard icon="⌕" title="Find what matters">
                Ask a question and receive a response grounded in the memories
                you saved, with source links.
              </FeatureCard>
              <FeatureCard icon="✓" title="Act with confidence">
                Turn a thought into a reminder or calendar proposal, then review
                the exact details before anything happens.
              </FeatureCard>
            </div>
          </div>
        </section>
        <section
          id="privacy"
          className="mx-auto grid max-w-7xl gap-10 px-4 py-20 sm:px-6 sm:py-24 lg:grid-cols-2 lg:items-center lg:gap-16 lg:px-8"
        >
          <div>
            <span className="inline-flex items-center gap-2 rounded-full bg-primary-light px-3 py-2 text-sm font-semibold text-primary">
              ▧ Privacy first
            </span>
            <h2 className="mt-6 font-heading text-3xl font-bold leading-tight tracking-tight sm:text-4xl">
              Source-linked answers and explicit user control.
            </h2>
            <p className="mt-5 max-w-xl text-lg leading-8 text-secondary">
              Momentra does not create reminders or calendar events on its own.
              Every proposed action stays yours to review and confirm.
            </p>
            <ul className="mt-7 space-y-4 text-base font-medium">
              {[
                'Source-linked answers',
                'Explicit action confirmation',
                'Private workspace',
              ].map((item) => (
                <li key={item} className="flex items-center gap-3">
                  <Check />
                  {item}
                </li>
              ))}
            </ul>
          </div>
          <aside className="rounded-2xl border border-border bg-surface p-6 shadow-[0_6px_20px_rgb(24_24_27/0.05)] sm:p-8">
            <div className="flex items-center justify-between gap-4 border-b border-border pb-5">
              <h3 className="font-heading text-xl font-semibold">
                You stay in control
              </h3>
              <span className="text-sm font-semibold text-primary">
                Private
              </span>
            </div>
            <p className="mt-6 text-lg leading-8 text-secondary">
              Answers link back to saved sources. Momentra asks for your
              confirmation before creating reminders or calendar events.
            </p>
            <div className="mt-7 rounded-xl border border-border bg-background p-4">
              <p className="font-semibold">▧ Private workspace</p>
              <p className="mt-2 text-sm leading-6 text-secondary">
                Your personal memories are separated from everyone else&apos;s
                workspace.
              </p>
            </div>
          </aside>
        </section>
        <section className="border-t border-border bg-surface py-20 text-center sm:py-24">
          <div className="mx-auto max-w-2xl px-4 sm:px-6">
            <h2 className="font-heading text-3xl font-bold tracking-tight sm:text-4xl">
              Start remembering better.
            </h2>
            <p className="mt-5 text-lg leading-8 text-secondary">
              Start with a thought, a voice note, or a journal entry—then find
              it when it matters.
            </p>
            <div className="mt-8 flex flex-wrap justify-center gap-3">
              <ButtonLink href="/login">Get started</ButtonLink>
              <ButtonLink href="/login" secondary>
                Log in
              </ButtonLink>
            </div>
          </div>
        </section>
      </main>
      <footer className="mx-auto flex max-w-7xl flex-col gap-5 px-4 py-8 text-sm text-secondary sm:px-6 md:flex-row md:items-center md:justify-between lg:px-8">
        <p>
          <span className="font-heading text-base font-bold text-foreground">
            Momentra
          </span>
          <span className="mx-3 hidden sm:inline">·</span>
          <span className="block sm:inline">
            A private place for what matters.
          </span>
        </p>
        <nav
          aria-label="Footer navigation"
          className="flex flex-wrap gap-x-6 gap-y-3"
        >
          <a href="#privacy">Privacy</a>
          <a href="#privacy">Security</a>
          <a href="mailto:hello@momentra.example">Contact</a>
        </nav>
      </footer>
    </div>
  );
}
