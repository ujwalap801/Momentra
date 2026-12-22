import { useEffect, useRef, useState, type FormEvent } from 'react';
import { VoiceCapture } from './VoiceCapture';

const apiBase =
  import.meta.env.VITE_API_BASE_URL || 'http://localhost:3000/api/v1';
type Source = { memoryId: string; version: number };
type Conversation = { id: string; title: string; updatedAt: string };
type Message = {
  id: string;
  role: 'USER' | 'ASSISTANT';
  mode?: 'ANSWER' | 'SUPPORT';
  content: string;
  sourceRefs: Source[];
};
const api = (path: string, init?: RequestInit) =>
  fetch(`${apiBase}${path}`, { credentials: 'include', ...init });

export function AskWorkspace() {
  const [conversationId, setConversationId] = useState<string | null>(null);
  const [conversations, setConversations] = useState<Conversation[]>([]);
  const [messages, setMessages] = useState<Message[]>([]);
  const [question, setQuestion] = useState('');
  const [mode, setMode] = useState<'ANSWER' | 'SUPPORT'>('ANSWER');
  const [loading, setLoading] = useState(true);
  const [sending, setSending] = useState(false);
  const [error, setError] = useState('');
  const [showVoice, setShowVoice] = useState(false);
  const [voiceStatus, setVoiceStatus] = useState('');
  const [file, setFile] = useState<File | null>(null);
  const [fileStatus, setFileStatus] = useState('');
  const [fileMemoryId, setFileMemoryId] = useState<string | null>(null);
  const [fileReady, setFileReady] = useState(false);
  const [uploadingFile, setUploadingFile] = useState(false);
  const fileRequestId = useRef<string | null>(null);
  const filePoll = useRef<AbortController | null>(null);
  const voicePoll = useRef<AbortController | null>(null);
  const pendingRequest = useRef<{
    question: string;
    mode: 'ANSWER' | 'SUPPORT';
    attachedMemoryId: string | null;
    id: string;
  } | null>(null);

  useEffect(() => {
    let active = true;
    async function load() {
      try {
        let response = await api('/conversations');
        if (response.status === 401) {
          const refreshed = await api('/auth/refresh', { method: 'POST' });
          if (refreshed.ok) response = await api('/conversations');
        }
        if (response.status === 401) {
          window.location.assign('/login');
          return;
        }
        if (!response.ok) throw new Error('Could not load conversations.');
        const conversations = (await response.json()) as Conversation[];
        if (active) setConversations(conversations);
        if (!conversations.length) return;
        const id = conversations[0].id;
        const history = await api(`/conversations/${id}/messages`);
        if (!history.ok)
          throw new Error('Could not load conversation history.');
        if (active) {
          setConversationId(id);
          setMessages((await history.json()) as Message[]);
        }
      } catch (cause) {
        if (active)
          setError(
            cause instanceof Error
              ? cause.message
              : 'Could not load conversations.',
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

  useEffect(
    () => () => {
      voicePoll.current?.abort();
      filePoll.current?.abort();
    },
    [],
  );

  async function waitForDocumentIndex(memoryId: string) {
    filePoll.current?.abort();
    const controller = new AbortController();
    filePoll.current = controller;
    for (let attempt = 0; attempt < 20; attempt++) {
      if (controller.signal.aborted) return;
      try {
        const response = await api(`/memories/${memoryId}`, {
          signal: controller.signal,
        });
        if (response.ok) {
          const memory = (await response.json()) as { indexStatus: string };
          if (memory.indexStatus === 'INDEXED') {
            setFileReady(true);
            setFileStatus('File indexed and attached to your next question.');
            return;
          }
          if (memory.indexStatus === 'FAILED') {
            setFileStatus(
              'File saved, but indexing failed. Review it in Memories.',
            );
            return;
          }
        }
      } catch {
        if (controller.signal.aborted) return;
        setFileStatus('Could not check indexing. Review the file in Memories.');
        return;
      }
      await new Promise((resolve) => setTimeout(resolve, 2000));
    }
    if (!controller.signal.aborted)
      setFileStatus(
        'File saved. Indexing is still in progress; review it in Memories.',
      );
  }

  async function useVoiceMemory(memoryId: string) {
    voicePoll.current?.abort();
    const controller = new AbortController();
    voicePoll.current = controller;
    setVoiceStatus('Voice memory saved. Waiting for transcription…');
    for (let attempt = 0; attempt < 20; attempt++) {
      if (controller.signal.aborted) return;
      try {
        const response = await api(`/memories/${memoryId}`, {
          signal: controller.signal,
        });
        if (response.ok) {
          const memory = (await response.json()) as {
            content: string;
            attachment?: { status: string } | null;
          };
          if (memory.content.trim()) {
            setQuestion(memory.content.trim().slice(0, 1000));
            setVoiceStatus(
              'Transcript added to your question. Review it before sending.',
            );
            setShowVoice(false);
            return;
          }
          if (memory.attachment?.status === 'FAILED') {
            setVoiceStatus('Transcription failed. Retry it from Memories.');
            return;
          }
        }
      } catch {
        if (controller.signal.aborted) return;
        setVoiceStatus(
          'Could not check transcription. Find your recording in Memories.',
        );
        return;
      }
      await new Promise((resolve) => setTimeout(resolve, 2000));
    }
    if (!controller.signal.aborted)
      setVoiceStatus(
        'Transcription is still processing. Find your recording in Memories.',
      );
  }

  async function uploadFile() {
    if (!file || uploadingFile) return;
    if (
      !['text/plain', 'application/pdf'].includes(file.type) ||
      file.size > 5_000_000 ||
      file.size < 1
    ) {
      setFileStatus('Choose a text or PDF file smaller than 5 MB.');
      return;
    }
    setUploadingFile(true);
    setFileStatus('Saving file privately and extracting text…');
    const requestId = fileRequestId.current ?? crypto.randomUUID();
    fileRequestId.current = requestId;
    try {
      const now = new Date();
      const localDate = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
      const response = await api('/memories/file', {
        method: 'POST',
        headers: {
          'Content-Type': file.type,
          'X-Request-Id': requestId,
          'X-Filename': encodeURIComponent(file.name),
          'X-Local-Date': localDate,
        },
        body: file,
      });
      if (response.status === 401) {
        window.location.assign('/login');
        return;
      }
      if (!response.ok) {
        const detail = (await response.json().catch(() => ({}))) as {
          message?: string;
        };
        throw new Error(detail.message || 'Could not save file. Try again.');
      }
      const memory = (await response.json()) as { id: string };
      setFileMemoryId(memory.id);
      setFileReady(false);
      setFileStatus(
        'File saved as a private memory. Indexing is in progress. Review it before asking about its contents.',
      );
      void waitForDocumentIndex(memory.id);
      setFile(null);
      fileRequestId.current = null;
    } catch (cause) {
      setFileStatus(
        cause instanceof Error ? cause.message : 'Could not save file.',
      );
    } finally {
      setUploadingFile(false);
    }
  }

  async function ask(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const text = question.trim();
    if (!text || sending || (fileMemoryId !== null && !fileReady)) return;
    if (
      pendingRequest.current?.question !== text ||
      pendingRequest.current.mode !== mode ||
      pendingRequest.current.attachedMemoryId !== fileMemoryId
    )
      pendingRequest.current = {
        question: text,
        mode,
        attachedMemoryId: fileMemoryId,
        id: crypto.randomUUID(),
      };
    setSending(true);
    setError('');
    try {
      let id = conversationId;
      if (!id) {
        const created = await api('/conversations', { method: 'POST' });
        if (created.status === 401) {
          window.location.assign('/login');
          return;
        }
        if (!created.ok) throw new Error('Could not start a conversation.');
        id = ((await created.json()) as { id: string }).id;
        setConversationId(id);
        setConversations((current) => [
          {
            id: id!,
            title: 'New conversation',
            updatedAt: new Date().toISOString(),
          },
          ...current,
        ]);
      }
      const response = await api(`/conversations/${id}/messages`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          question: text,
          mode,
          ...(fileMemoryId ? { attachedMemoryId: fileMemoryId } : {}),
          requestId: pendingRequest.current.id,
        }),
      });
      if (response.status === 401) {
        window.location.assign('/login');
        return;
      }
      if (!response.ok)
        throw new Error(
          response.status === 503
            ? 'AI is not configured yet.'
            : 'Could not answer right now. Try again.',
        );
      const result = (await response.json()) as {
        answer: string;
        sources: Source[];
      };
      setMessages((current) => [
        ...current,
        {
          id: crypto.randomUUID(),
          role: 'USER',
          mode,
          content: text,
          sourceRefs: [],
        },
        {
          id: crypto.randomUUID(),
          role: 'ASSISTANT',
          mode,
          content: result.answer,
          sourceRefs: result.sources,
        },
      ]);
      setQuestion('');
      setFileMemoryId(null);
      setFileReady(false);
      setFileStatus('');
      pendingRequest.current = null;
    } catch (cause) {
      setError(
        cause instanceof Error ? cause.message : 'Could not answer right now.',
      );
    } finally {
      setSending(false);
    }
  }

  async function selectConversation(id: string) {
    if (id === conversationId || sending) return;
    setLoading(true);
    setError('');
    try {
      const response = await api(`/conversations/${id}/messages`);
      if (!response.ok) throw new Error('Could not load this conversation.');
      setConversationId(id);
      setMessages((await response.json()) as Message[]);
    } catch (cause) {
      setError(
        cause instanceof Error
          ? cause.message
          : 'Could not load this conversation.',
      );
    } finally {
      setLoading(false);
    }
  }

  return (
    <>
      <main className="mx-auto w-full max-w-7xl px-4 pb-24 py-8 sm:px-8 lg:pb-12">
        <header>
          <p className="text-sm font-semibold text-primary">
            Your memory companion
          </p>
          <h1 className="mt-1 font-heading text-3xl font-bold">Ask Momentra</h1>
          <p className="mt-3 text-secondary">
            Ask for a sourced answer or a supportive reflection grounded in your
            saved memories.
          </p>
        </header>
        <div className="mt-8 grid gap-6 xl:grid-cols-[250px_minmax(0,1fr)_260px]">
          <aside
            aria-label="Recent chats"
            className="rounded-2xl border border-border bg-surface p-4"
          >
            <div className="flex items-center justify-between gap-2">
              <h2 className="font-heading font-semibold">Recent chats</h2>
              <button
                type="button"
                onClick={() => {
                  setConversationId(null);
                  setMessages([]);
                }}
                className="text-sm font-semibold text-primary"
              >
                New
              </button>
            </div>
            {conversations.length ? (
              <ul className="mt-4 space-y-1">
                {conversations.map((conversation) => (
                  <li key={conversation.id}>
                    <button
                      type="button"
                      onClick={() => void selectConversation(conversation.id)}
                      aria-current={
                        conversationId === conversation.id ? 'true' : undefined
                      }
                      className={`w-full rounded-xl px-3 py-3 text-left text-sm ${conversationId === conversation.id ? 'bg-primary-light text-primary' : 'hover:bg-background'}`}
                    >
                      {conversation.title}
                      <span className="mt-1 block text-xs text-secondary">
                        {new Date(conversation.updatedAt).toLocaleDateString()}
                      </span>
                    </button>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="mt-4 text-sm text-secondary">
                Your chats will appear here.
              </p>
            )}
          </aside>
          <div className="min-w-0">
            <section aria-label="Conversation" className="min-h-64 space-y-4">
              {loading ? (
                <p className="text-secondary">Loading conversation…</p>
              ) : messages.length === 0 ? (
                <p className="rounded-2xl border border-border bg-surface p-8 text-secondary">
                  Ask about a detail you saved, such as a plan, conversation, or
                  milestone.
                </p>
              ) : (
                messages.map((message) => (
                  <article
                    key={message.id}
                    className={`rounded-2xl border border-border p-5 ${message.role === 'USER' ? 'ml-auto max-w-2xl bg-primary-light' : 'mr-auto max-w-2xl bg-surface'}`}
                  >
                    {message.role === 'ASSISTANT' &&
                      message.mode === 'SUPPORT' && (
                        <p className="mb-2 text-xs font-semibold uppercase tracking-wide text-primary">
                          Supportive reflection
                        </p>
                      )}
                    <p className="whitespace-pre-wrap leading-7">
                      {message.content}
                    </p>
                    {message.role === 'ASSISTANT' &&
                      message.sourceRefs.length > 0 && (
                        <div className="mt-4 flex flex-wrap gap-2">
                          {message.sourceRefs.map((source, index) => (
                            <a
                              key={`${source.memoryId}-${index}`}
                              href={`/app/memories#${source.memoryId}`}
                              className="rounded-lg bg-primary-light px-3 py-1 text-sm font-semibold text-primary hover:underline"
                            >
                              Source {index + 1}
                            </a>
                          ))}
                        </div>
                      )}
                  </article>
                ))
              )}
            </section>
            {error && (
              <p
                role="alert"
                className="mt-5 rounded-xl border border-error/20 bg-surface p-4 text-error"
              >
                {error}
              </p>
            )}
            <form
              onSubmit={(event) => void ask(event)}
              className="mt-8 rounded-2xl border border-border bg-surface p-4 shadow-sm"
            >
              <fieldset className="mb-4">
                <legend className="font-semibold">Response style</legend>
                <div className="mt-2 flex flex-wrap gap-4 text-sm">
                  <label className="flex items-center gap-2">
                    <input
                      type="radio"
                      name="response-mode"
                      checked={mode === 'ANSWER'}
                      onChange={() => setMode('ANSWER')}
                    />
                    Factual answer
                  </label>
                  <label className="flex items-center gap-2">
                    <input
                      type="radio"
                      name="response-mode"
                      checked={mode === 'SUPPORT'}
                      onChange={() => setMode('SUPPORT')}
                    />
                    Supportive reflection
                  </label>
                </div>
              </fieldset>
              <label htmlFor="ask-question" className="font-semibold">
                {mode === 'SUPPORT'
                  ? 'What would you like to reflect on?'
                  : 'Your question'}
              </label>
              <textarea
                id="ask-question"
                value={question}
                onChange={(event) => setQuestion(event.target.value)}
                maxLength={1000}
                rows={3}
                placeholder={
                  mode === 'SUPPORT'
                    ? 'What progress have I made on my portfolio?'
                    : 'What did I decide about the Bengaluru trip?'
                }
                className="mt-3 w-full resize-y rounded-xl border border-border bg-background p-4 outline-none focus:border-primary"
              />
              {fileMemoryId && (
                <div className="mt-3 flex flex-wrap items-center gap-2 rounded-xl bg-primary-light px-3 py-2 text-sm text-primary">
                  <span>
                    ▤ {fileReady ? 'Document attached' : 'Document indexing…'}
                  </span>
                  <a
                    href={`/app/memories#${fileMemoryId}`}
                    className="font-semibold underline"
                  >
                    View
                  </a>
                  <button
                    type="button"
                    onClick={() => {
                      filePoll.current?.abort();
                      setFileMemoryId(null);
                      setFileReady(false);
                      setFileStatus('');
                    }}
                    className="font-semibold underline"
                  >
                    Remove
                  </button>
                </div>
              )}
              <p className="mt-3 text-xs leading-5 text-secondary">
                Files are stored privately. Extracted text is sent to your
                configured AI provider for indexing and answers.
              </p>
              <div className="mt-3 flex flex-wrap items-center justify-between gap-3">
                <button
                  type="button"
                  onClick={() => setShowVoice((open) => !open)}
                  aria-expanded={showVoice}
                  className="text-sm font-semibold text-secondary hover:text-primary"
                >
                  ◉ Use a voice note
                </button>
                <label className="cursor-pointer text-sm font-semibold text-secondary hover:text-primary">
                  ▤ Choose text/PDF
                  <input
                    type="file"
                    accept=".txt,.pdf,text/plain,application/pdf"
                    className="sr-only"
                    onChange={(event) => {
                      setFile(event.target.files?.[0] ?? null);
                      fileRequestId.current = null;
                      filePoll.current?.abort();
                      setFileMemoryId(null);
                      setFileReady(false);
                      setFileStatus('');
                    }}
                  />
                </label>
                {file && (
                  <button
                    type="button"
                    disabled={uploadingFile}
                    onClick={() => void uploadFile()}
                    className="min-h-10 rounded-xl border border-border px-3 text-sm font-semibold text-primary disabled:opacity-50"
                  >
                    {uploadingFile ? 'Saving…' : `Save ${file.name}`}
                  </button>
                )}
                <button
                  disabled={
                    !question.trim() ||
                    sending ||
                    (fileMemoryId !== null && !fileReady)
                  }
                  className="min-h-11 rounded-xl bg-primary px-5 font-semibold text-white hover:bg-primary-hover disabled:opacity-50"
                >
                  {sending ? 'Thinking…' : 'Ask'}
                </button>
              </div>
            </form>
            {showVoice && (
              <div className="mt-4">
                <p className="text-sm text-secondary">
                  The recording is saved as a private memory. When transcription
                  finishes, its text will fill the question box for your review.
                </p>
                <VoiceCapture onSaved={(id) => void useVoiceMemory(id)} />
              </div>
            )}
            {voiceStatus && (
              <p role="status" className="mt-3 text-sm text-secondary">
                {voiceStatus}
              </p>
            )}
            {fileStatus && (
              <p role="status" className="mt-3 text-sm text-secondary">
                {fileStatus}{' '}
                {fileMemoryId && (
                  <a
                    href={`/app/memories#${fileMemoryId}`}
                    className="font-semibold text-primary"
                  >
                    Open file memory
                  </a>
                )}
              </p>
            )}
          </div>
          <aside className="rounded-2xl border border-border bg-surface p-4">
            <h2 className="font-heading font-semibold">Retrieved sources</h2>
            <p className="mt-2 text-sm text-secondary">
              Sources used in this conversation
            </p>
            {messages.flatMap((message) => message.sourceRefs).length ? (
              <ul className="mt-4 space-y-2">
                {messages
                  .flatMap((message) => message.sourceRefs)
                  .map((source, index) => (
                    <li key={`${source.memoryId}-${index}`}>
                      <a
                        href={`/app/memories#${source.memoryId}`}
                        className="block rounded-xl border border-border p-3 text-sm font-medium hover:border-primary"
                      >
                        Memory source {index + 1} →
                      </a>
                    </li>
                  ))}
              </ul>
            ) : (
              <p className="mt-4 text-sm text-secondary">
                Ask a question to see its cited memories.
              </p>
            )}
          </aside>
        </div>
      </main>
    </>
  );
}
