import { useEffect, useRef, useState } from 'react';
import { useTheme } from '@/context/ThemeContext';

function formatElapsed(seconds) {
  const mins = Math.floor(seconds / 60);
  const secs = seconds % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

export default function RecorderApp() {
  const { theme } = useTheme();
  const appTheme = theme.app;

  const [status, setStatus] = useState('idle'); // 'idle' | 'recording' | 'paused'
  const [elapsed, setElapsed] = useState(0);
  const [error, setError] = useState('');
  const [recordings, setRecordings] = useState([]);

  const mediaRecorderRef = useRef(null);
  const streamRef = useRef(null);
  const chunksRef = useRef([]);
  const elapsedRef = useRef(0);

  useEffect(() => {
    elapsedRef.current = elapsed;
  }, [elapsed]);

  useEffect(() => {
    if (status !== 'recording') return undefined;
    const id = setInterval(() => setElapsed((s) => s + 1), 1000);
    return () => clearInterval(id);
  }, [status]);

  useEffect(() => {
    return () => {
      streamRef.current?.getTracks?.().forEach((t) => t.stop());
      recordings.forEach((r) => URL.revokeObjectURL(r.url));
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const startRecording = async () => {
    setError('');
    if (
      typeof navigator === 'undefined' ||
      !navigator.mediaDevices?.getUserMedia ||
      typeof MediaRecorder === 'undefined'
    ) {
      setError('Audio recording is not supported in this browser.');
      return;
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      streamRef.current = stream;
      chunksRef.current = [];

      const recorder = new MediaRecorder(stream);
      mediaRecorderRef.current = recorder;

      recorder.ondataavailable = (event) => {
        if (event.data && event.data.size > 0) {
          chunksRef.current.push(event.data);
        }
      };

      recorder.onstop = () => {
        const blob = new Blob(chunksRef.current, { type: 'audio/webm' });
        const url = URL.createObjectURL(blob);
        const createdAt = new Date().toLocaleTimeString();
        setRecordings((prev) => [
          {
            id: `rec_${Date.now()}`,
            name: `Recording ${prev.length + 1}`,
            duration: elapsedRef.current,
            createdAt,
            url,
          },
          ...prev,
        ]);
        stream.getTracks().forEach((t) => t.stop());
        streamRef.current = null;
        setElapsed(0);
        setStatus('idle');
      };

      recorder.start();
      setElapsed(0);
      setStatus('recording');
    } catch (err) {
      setError(
        err?.message || 'Microphone permission denied. Please allow access.',
      );
      setStatus('idle');
    }
  };

  const togglePause = () => {
    const recorder = mediaRecorderRef.current;
    if (!recorder) return;
    if (status === 'recording') {
      recorder.pause?.();
      setStatus('paused');
    } else if (status === 'paused') {
      recorder.resume?.();
      setStatus('recording');
    }
  };

  const stopRecording = () => {
    const recorder = mediaRecorderRef.current;
    if (!recorder) return;
    recorder.stop();
  };

  const deleteRecording = (id) => {
    setRecordings((prev) => {
      const target = prev.find((r) => r.id === id);
      if (target) URL.revokeObjectURL(target.url);
      return prev.filter((r) => r.id !== id);
    });
  };

  return (
    <div
      className={`flex h-full flex-col overflow-hidden ${appTheme.bg} ${appTheme.text}`}
    >
      <div className="flex flex-col items-center gap-4 border-b p-6">
        <div className="flex items-center gap-2">
          <span
            className={`h-3 w-3 rounded-full ${
              status === 'recording'
                ? 'animate-pulse bg-red-500'
                : status === 'paused'
                  ? 'bg-amber-400'
                  : 'bg-slate-400'
            }`}
          />
          <span className="text-xs font-medium uppercase tracking-wide opacity-80">
            {status === 'recording'
              ? 'Recording'
              : status === 'paused'
                ? 'Paused'
                : 'Ready'}
          </span>
        </div>

        <div className="font-mono text-4xl font-bold tabular-nums">
          {formatElapsed(elapsed)}
        </div>

        {error && (
          <p role="alert" className="text-center text-xs text-red-500">
            {error}
          </p>
        )}

        <div className="flex gap-2">
          {status === 'idle' ? (
            <button
              type="button"
              onClick={startRecording}
              className="rounded-full bg-red-600 px-6 py-2 text-sm font-semibold text-white hover:bg-red-700"
            >
              Record
            </button>
          ) : (
            <>
              <button
                type="button"
                onClick={togglePause}
                className={`rounded-full px-5 py-2 text-sm font-medium ${appTheme.button}`}
              >
                {status === 'paused' ? 'Resume' : 'Pause'}
              </button>
              <button
                type="button"
                onClick={stopRecording}
                className="rounded-full bg-red-600 px-5 py-2 text-sm font-semibold text-white hover:bg-red-700"
              >
                Stop
              </button>
            </>
          )}
        </div>
      </div>

      <div className="flex-1 overflow-y-auto p-4">
        <h2
          className={`mb-2 text-xs font-semibold uppercase tracking-wide ${appTheme.text_subtle}`}
        >
          Recordings ({recordings.length})
        </h2>
        {recordings.length === 0 ? (
          <p className={`py-6 text-center text-sm ${appTheme.text_subtle}`}>
            No recordings yet. Click Record to start.
          </p>
        ) : (
          <ul className="space-y-2">
            {recordings.map((rec) => (
              <li
                key={rec.id}
                className={`flex flex-col gap-2 rounded-xl border p-3 ${appTheme.table}`}
              >
                <div className="flex items-center justify-between gap-2">
                  <div className="min-w-0 flex-1">
                    <div className="truncate text-sm font-medium">
                      {rec.name}
                    </div>
                    <div className={`text-xs ${appTheme.text_subtle}`}>
                      {formatElapsed(rec.duration)} · {rec.createdAt}
                    </div>
                  </div>
                  <div className="flex shrink-0 gap-1">
                    <a
                      href={rec.url}
                      download={`${rec.name.toLowerCase().replace(/\s+/g, '-')}.webm`}
                      className={`rounded px-2 py-1 text-xs ${appTheme.button}`}
                    >
                      Download
                    </a>
                    <button
                      type="button"
                      onClick={() => deleteRecording(rec.id)}
                      className="rounded px-2 py-1 text-xs text-red-500 hover:bg-red-500/10"
                    >
                      Delete
                    </button>
                  </div>
                </div>
                <audio controls src={rec.url} className="w-full" />
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}
