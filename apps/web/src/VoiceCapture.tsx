import { useEffect, useRef, useState } from 'react';

const apiBase =
  import.meta.env.VITE_API_BASE_URL || 'http://localhost:3000/api/v1';
function todayLocal() {
  const date = new Date();
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
}

export function VoiceCapture({
  onSaved,
}: {
  onSaved: (memoryId: string) => void;
}) {
  const recorder = useRef<MediaRecorder | null>(null);
  const stream = useRef<MediaStream | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const requestId = useRef<string | null>(null);
  const [recording, setRecording] = useState(false);
  const [clip, setClip] = useState<Blob | null>(null);
  const [previewUrl, setPreviewUrl] = useState('');
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState('');

  useEffect(
    () => () => {
      if (timer.current) clearTimeout(timer.current);
      if (recorder.current?.state === 'recording') recorder.current.stop();
      stream.current?.getTracks().forEach((track) => track.stop());
    },
    [],
  );
  useEffect(
    () => () => {
      if (previewUrl) URL.revokeObjectURL(previewUrl);
    },
    [previewUrl],
  );

  async function start() {
    setError('');
    if (
      !navigator.mediaDevices?.getUserMedia ||
      typeof MediaRecorder === 'undefined'
    ) {
      setError('Recording is not supported in this browser.');
      return;
    }
    try {
      const media = await navigator.mediaDevices.getUserMedia({ audio: true });
      stream.current = media;
      const mimeType = ['audio/webm', 'audio/mp4', 'audio/ogg'].find((type) =>
        MediaRecorder.isTypeSupported(type),
      );
      if (!mimeType) {
        media.getTracks().forEach((track) => track.stop());
        setError('No supported audio format is available.');
        return;
      }
      const chunks: BlobPart[] = [];
      const next = new MediaRecorder(media, { mimeType });
      recorder.current = next;
      next.ondataavailable = (event) => {
        if (event.data.size) chunks.push(event.data);
      };
      next.onstop = () => {
        media.getTracks().forEach((track) => track.stop());
        stream.current = null;
        const blob = new Blob(chunks, { type: mimeType });
        setClip(blob);
        setPreviewUrl(URL.createObjectURL(blob));
        requestId.current = crypto.randomUUID();
        setRecording(false);
      };
      next.start();
      setRecording(true);
      timer.current = setTimeout(() => next.stop(), 60_000);
    } catch {
      setError('Microphone access was denied or unavailable.');
    }
  }

  function stop() {
    if (timer.current) clearTimeout(timer.current);
    if (recorder.current?.state === 'recording') recorder.current.stop();
  }

  async function save() {
    if (!clip || uploading || !requestId.current) return;
    if (clip.size > 5_000_000) {
      setError('Recording exceeds the 5 MB limit. Record a shorter clip.');
      return;
    }
    setUploading(true);
    setError('');
    try {
      const response = await fetch(`${apiBase}/memories/voice`, {
        method: 'POST',
        credentials: 'include',
        headers: {
          'Content-Type': clip.type,
          'X-Request-Id': requestId.current,
          'X-Local-Date': todayLocal(),
        },
        body: clip,
      });
      if (response.status === 401) {
        window.location.assign('/login');
        return;
      }
      if (!response.ok) {
        const detail = (await response.json().catch(() => ({}))) as {
          message?: unknown;
        };
        throw new Error(
          typeof detail.message === 'string' && detail.message.trim()
            ? detail.message
            : response.status === 503
              ? 'Voice capture needs transcription and storage credentials.'
              : 'Could not save recording. Try again.',
        );
      }
      const saved = (await response.json()) as { id: string };
      setClip(null);
      setPreviewUrl('');
      requestId.current = null;
      onSaved(saved.id);
    } catch (cause) {
      setError(
        cause instanceof Error ? cause.message : 'Could not save recording.',
      );
    } finally {
      setUploading(false);
    }
  }

  return (
    <section
      aria-label="Voice capture"
      className="mt-5 rounded-2xl border border-border bg-surface p-5 shadow-sm"
    >
      <h2 className="font-heading text-lg font-semibold">
        Record a voice note
      </h2>
      <p className="mt-2 text-sm text-secondary">
        Up to 60 seconds or 5 MB. You can review it before saving. Saving
        uploads the recording to private storage and sends it to your configured
        AI transcription provider.
      </p>
      <div className="mt-4 flex flex-wrap items-center gap-3">
        {recording ? (
          <button
            type="button"
            onClick={stop}
            className="min-h-11 rounded-xl border border-primary px-5 font-semibold text-primary"
          >
            Stop recording
          </button>
        ) : (
          <button
            type="button"
            onClick={() => void start()}
            disabled={uploading}
            className="min-h-11 rounded-xl border border-border px-5 font-semibold hover:bg-primary-light"
          >
            Start recording
          </button>
        )}
        {clip && (
          <button
            type="button"
            onClick={() => void save()}
            disabled={uploading}
            className="min-h-11 rounded-xl bg-primary px-5 font-semibold text-white disabled:opacity-50"
          >
            {uploading ? 'Saving…' : 'Save voice note'}
          </button>
        )}
        {recording && (
          <span role="status" className="text-sm font-medium text-primary">
            Recording…
          </span>
        )}
      </div>
      {previewUrl && (
        <audio
          controls
          src={previewUrl}
          className="mt-4 w-full"
          aria-label="Recording preview"
        />
      )}
      {error && (
        <p role="alert" className="mt-4 text-sm text-error">
          {error}
        </p>
      )}
    </section>
  );
}
