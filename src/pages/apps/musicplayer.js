// src/pages/apps/musicplayer.js

import { useEffect, useRef, useState } from 'react';
import {
  useMusic,
  isAudioFile,
  MAX_AUDIO_UPLOAD_BYTES,
} from '@/context/MusicContext';
import { useTheme } from '@/context/ThemeContext';
import { useAuth } from '@/context/AuthContext';
import { useI18n } from '@/context/I18nContext';
import {
  formatBytes,
  formatMegabytes,
  maxUploadBytesFor,
} from '@/lib/uploadLimits';

const REPEAT_LABEL_KEYS = {
  off: 'musicPlayer.repeatOff',
  all: 'musicPlayer.repeatAll',
  one: 'musicPlayer.repeatOne',
};

const formatTime = (seconds) => {
  if (!seconds || Number.isNaN(seconds)) return '0:00';
  const mins = Math.floor(seconds / 60);
  const secs = Math.floor(seconds % 60);
  return `${mins}:${secs.toString().padStart(2, '0')}`;
};

/**
 * Bonus: Web Audio API visualiser driven by the global analyser node.
 * Falls back to a gentle idle animation when the analyser is unavailable.
 */
function Visualiser({ isPlaying, getAnalyser }) {
  const canvasRef = useRef(null);
  const frameRef = useRef(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    const analyser = getAnalyser();
    const dataArray = analyser
      ? new Uint8Array(analyser.frequencyBinCount)
      : null;
    let t = 0;

    const draw = () => {
      const { width, height } = canvas;
      ctx.clearRect(0, 0, width, height);
      const bars = 32;
      const barWidth = width / bars;

      if (analyser && isPlaying) {
        analyser.getByteFrequencyData(dataArray);
      } else {
        t += 0.03;
      }

      for (let i = 0; i < bars; i++) {
        let value;
        if (analyser && isPlaying) {
          value = dataArray[i % dataArray.length] / 255;
        } else {
          // Idle fallback wave
          value = isPlaying
            ? 0.2
            : 0.08 + 0.05 * Math.abs(Math.sin(t + i * 0.4));
        }
        const barHeight = Math.max(2, value * height * 0.9);
        const hue = 260 - (i / bars) * 60;
        ctx.fillStyle = `hsl(${hue}, 80%, 65%)`;
        ctx.beginPath();
        ctx.roundRect(
          i * barWidth + barWidth * 0.2,
          height - barHeight,
          barWidth * 0.6,
          barHeight,
          2,
        );
        ctx.fill();
      }
      frameRef.current = requestAnimationFrame(draw);
    };

    frameRef.current = requestAnimationFrame(draw);
    return () => cancelAnimationFrame(frameRef.current);
  }, [isPlaying, getAnalyser]);

  return (
    <canvas
      ref={canvasRef}
      width={560}
      height={80}
      className="w-full h-20 rounded-lg"
      aria-hidden="true"
    />
  );
}

/**
 * "My Files" tab: lists audio files from the user's files (/api/files,
 * audio mime types) so they can be added to the playlist, and uploads
 * local audio files into the user's files.
 */
function LibraryPanel({ theme }) {
  const { addTrack, playlist } = useMusic();
  const { t } = useI18n();
  const { user } = useAuth();
  // The user's own limit, never above the player's; the server checks again.
  const maxBytes = Math.min(maxUploadBytesFor(user), MAX_AUDIO_UPLOAD_BYTES);
  const [files, setFiles] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const fileInputRef = useRef(null);

  const scanFiles = async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch('/api/files?meta=1');
      if (!res.ok) throw new Error(t('musicPlayer.loadFailed'));
      const data = await res.json();
      setFiles((data.files || []).filter(isAudioFile));
    } catch (e) {
      setError(e.message);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    scanFiles();
  }, []);

  const addFileTrack = (file) => {
    addTrack({
      id: `file-${file._id}`,
      title: (file.name || 'Untitled').replace(/\.[^/.]+$/, ''),
      artist: 'My Files',
      album: 'OrbitOS Files',
      src: `/api/files/${file._id}`,
    });
  };

  const handleUpload = async (event) => {
    const file = event.target.files[0];
    event.target.value = '';
    if (!file) return;
    if (!isAudioFile({ name: file.name, mimeType: file.type })) {
      setError(t('musicPlayer.chooseAudio'));
      return;
    }
    if (file.size > maxBytes) {
      setError(
        t('musicPlayer.fileTooLarge', {
          name: file.name,
          size: formatMegabytes(maxBytes),
        }),
      );
      return;
    }
    setError(null);
    // Sent as multipart/form-data: the server streams it into GridFS (#128),
    // without the base64 overhead of a data URL inside JSON.
    // Some systems give no type for .flac or .m4a: keep the old audio/mpeg
    // fallback, or the part would go out as application/octet-stream and be
    // refused. Wrapping in a File does not copy the bytes.
    const typed = file.type
      ? file
      : new File([file], file.name, { type: 'audio/mpeg' });
    const form = new FormData();
    form.append('file', typed, file.name);
    try {
      const res = await fetch('/api/files/upload', {
        method: 'POST',
        body: form,
      });
      if (!res.ok) {
        const body = await res.json().catch(() => ({}));
        let message;
        if (
          res.status === 413 &&
          typeof body.remainingBytes === 'number' &&
          typeof body.quotaBytes === 'number'
        ) {
          message = t('musicPlayer.storageQuotaExceeded', {
            remaining: formatBytes(body.remainingBytes),
            quota: formatBytes(body.quotaBytes),
          });
        } else if (res.status === 413) {
          message = body.maxBytes
            ? t('musicPlayer.uploadTooLargeLimit', {
                size: formatMegabytes(body.maxBytes),
              })
            : t('musicPlayer.uploadTooLarge');
        } else if (res.status === 403) {
          message = t('musicPlayer.uploadsDisabled');
        } else {
          message = t('musicPlayer.uploadFailed');
        }
        throw new Error(message);
      }
      const data = await res.json();
      addFileTrack(data.file);
      scanFiles();
    } catch (err) {
      setError(err.message);
    }
  };

  return (
    <div className="flex-1 min-h-0 flex flex-col">
      <div className="flex items-center gap-x-2 mb-2">
        <button
          onClick={() => fileInputRef.current?.click()}
          className={`px-3 py-1.5 rounded-lg text-sm ${theme.app.button}`}
        >
          ⬆️ {t('musicPlayer.upload')}
        </button>
        <button
          onClick={scanFiles}
          className={`px-3 py-1.5 rounded-lg text-sm ${theme.app.button}`}
        >
          ↻ {t('musicPlayer.refresh')}
        </button>
        <input
          ref={fileInputRef}
          type="file"
          accept="audio/*"
          className="hidden"
          onChange={handleUpload}
          aria-label={t('musicPlayer.uploadInputLabel')}
        />
      </div>
      {error && (
        <div
          className="mb-2 px-3 py-2 rounded-lg bg-red-500/15 text-red-600 text-xs"
          role="alert"
        >
          {error}
        </div>
      )}
      <div
        className={`flex-1 min-h-0 rounded-xl border ${theme.app.table} overflow-y-auto`}
      >
        {loading ? (
          <div className={`px-3 py-4 text-sm ${theme.app.text_subtle}`}>
            {t('musicPlayer.scanning')}
          </div>
        ) : !files || files.length === 0 ? (
          <div className={`px-3 py-4 text-sm ${theme.app.text_subtle}`}>
            {t('musicPlayer.noFiles')}
          </div>
        ) : (
          files.map((file) => {
            const added = playlist.some((t) => t.id === `file-${file._id}`);
            return (
              <div
                key={file._id}
                className="w-full flex items-center gap-x-3 px-3 py-2"
              >
                <span className="text-lg">🎧</span>
                <span className="flex-1 min-w-0">
                  <span className="block text-sm font-medium truncate">
                    {file.name}
                  </span>
                  <span
                    className={`block text-xs ${theme.app.text_subtle} truncate`}
                  >
                    {file.mimeType || 'audio'}
                  </span>
                </span>
                <button
                  onClick={() => addFileTrack(file)}
                  disabled={added}
                  className={`px-2 py-1 rounded text-xs ${theme.app.button} disabled:opacity-50`}
                >
                  {added ? t('musicPlayer.added') : t('musicPlayer.add')}
                </button>
              </div>
            );
          })
        )}
      </div>
    </div>
  );
}

export default function MusicPlayer() {
  const {
    playlist,
    currentTrack,
    currentIndex,
    isPlaying,
    currentTime,
    duration,
    volume,
    isMuted,
    shuffle,
    repeat,
    error,
    togglePlay,
    playTrack,
    next,
    previous,
    seekTo,
    setVolume,
    toggleMute,
    toggleShuffle,
    cycleRepeat,
    getAnalyser,
  } = useMusic();
  const { theme } = useTheme();
  const { t } = useI18n();
  const [tab, setTab] = useState('playlist');

  const repeatIcon = repeat === 'one' ? '🔂' : '🔁';
  const repeatActive = repeat !== 'off';
  const repeatMode = t(REPEAT_LABEL_KEYS[repeat]);
  const [beforeMyFiles, afterMyFiles] = t('musicPlayer.emptyPlaylist').split(
    '{{myFiles}}',
  );

  return (
    <div
      className={`flex flex-col h-full ${theme.app.bg} ${theme.app.text} p-4 select-none`}
    >
      {/* Now playing */}
      <div className="flex items-center gap-x-4 mb-4">
        <div className="w-20 h-20 rounded-xl bg-gradient-to-br from-purple-500 to-indigo-600 flex items-center justify-center text-4xl shadow-lg shrink-0">
          🎷
        </div>
        <div className="min-w-0">
          <div className="text-lg font-bold truncate">
            {currentTrack?.title || t('musicPlayer.nothingPlaying')}
          </div>
          <div className={`text-sm ${theme.app.text_subtle} truncate`}>
            {currentTrack?.artist || '—'}
          </div>
          <div className={`text-xs ${theme.app.text_subtle} truncate`}>
            {currentTrack?.album || ''}
          </div>
        </div>
      </div>

      {error && (
        <div
          className="mb-3 px-3 py-2 rounded-lg bg-amber-500/15 text-amber-600 text-xs"
          role="alert"
        >
          {error}
        </div>
      )}

      {/* Visualiser */}
      <Visualiser isPlaying={isPlaying} getAnalyser={getAnalyser} />

      {/* Seek bar */}
      <div dir="ltr" className="mt-3">
        <input
          type="range"
          min={0}
          max={duration || 0}
          step={0.1}
          value={currentTime}
          onChange={(e) => seekTo(Number(e.target.value))}
          className="w-full accent-purple-500"
          aria-label={t('musicPlayer.seek')}
        />
        <div
          className={`flex justify-between text-xs ${theme.app.text_subtle}`}
        >
          <span>{formatTime(currentTime)}</span>
          <span>{formatTime(duration)}</span>
        </div>
      </div>

      {/* Transport controls */}
      <div
        dir="ltr"
        className="flex items-center justify-center gap-x-6 my-3 text-2xl"
      >
        <button
          onClick={toggleShuffle}
          className={`text-lg ${shuffle ? 'text-purple-500' : theme.app.text_subtle} hover:scale-110 transition-transform`}
          title={t('musicPlayer.shuffle')}
          aria-label={t('musicPlayer.shuffle')}
          aria-pressed={shuffle}
        >
          🔀
        </button>
        <button
          onClick={previous}
          className="hover:scale-110 transition-transform"
          title={t('musicPlayer.previous')}
          aria-label={t('musicPlayer.previousTrack')}
        >
          ⏮️
        </button>
        <button
          onClick={togglePlay}
          className="w-14 h-14 rounded-full bg-purple-600 hover:bg-purple-500 text-white flex items-center justify-center text-2xl shadow-lg hover:scale-105 transition-transform"
          title={isPlaying ? t('musicPlayer.pause') : t('musicPlayer.play')}
          aria-label={
            isPlaying ? t('musicPlayer.pause') : t('musicPlayer.play')
          }
        >
          {isPlaying ? '⏸' : '▶️'}
        </button>
        <button
          onClick={next}
          className="hover:scale-110 transition-transform"
          title={t('musicPlayer.next')}
          aria-label={t('musicPlayer.nextTrack')}
        >
          ⏭️
        </button>
        <button
          onClick={cycleRepeat}
          className={`text-lg ${repeatActive ? 'text-purple-500' : theme.app.text_subtle} hover:scale-110 transition-transform`}
          title={t('musicPlayer.repeat', { mode: repeatMode })}
          aria-label={t('musicPlayer.repeatMode', { mode: repeatMode })}
        >
          {repeatIcon}
        </button>
      </div>

      {/* Volume */}
      <div className="flex items-center gap-x-2 mb-4">
        <button
          onClick={toggleMute}
          className="text-lg"
          title={isMuted ? t('musicPlayer.unmute') : t('musicPlayer.mute')}
          aria-label={isMuted ? t('musicPlayer.unmute') : t('musicPlayer.mute')}
        >
          {isMuted || volume === 0 ? '🔇' : volume < 0.5 ? '🔉' : '🔊'}
        </button>
        <input
          type="range"
          min={0}
          max={1}
          step={0.01}
          value={isMuted ? 0 : volume}
          onChange={(e) => setVolume(Number(e.target.value))}
          className="flex-1 accent-purple-500"
          aria-label={t('musicPlayer.volume')}
        />
      </div>

      {/* Playlist / My Files tabs */}
      <div className="flex gap-x-1 mb-2">
        {[
          { id: 'playlist', label: t('musicPlayer.playlist') },
          { id: 'library', label: t('musicPlayer.myFiles') },
        ].map((t) => (
          <button
            key={t.id}
            onClick={() => setTab(t.id)}
            className={`px-3 py-1.5 rounded-lg text-sm font-medium transition-colors ${
              tab === t.id ? 'bg-purple-600 text-white' : `${theme.app.button}`
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {tab === 'library' ? (
        <LibraryPanel theme={theme} />
      ) : (
        <div
          className={`flex-1 min-h-0 rounded-xl border ${theme.app.table} overflow-y-auto`}
        >
          <div
            className={`px-3 py-2 text-xs font-semibold uppercase tracking-wide ${theme.app.tableHeader}`}
          >
            {t('musicPlayer.playlist')}
          </div>
          {playlist.length === 0 && (
            <div className={`px-3 py-4 text-sm ${theme.app.text_subtle}`}>
              {beforeMyFiles}
              <strong>{t('musicPlayer.myFiles')}</strong>
              {afterMyFiles}
            </div>
          )}
          {playlist.map((track, index) => {
            const isCurrent = index === currentIndex;
            return (
              <button
                key={track.id}
                onClick={() => playTrack(index)}
                className={`w-full flex items-center gap-x-3 px-3 py-2 text-start transition-colors ${
                  isCurrent
                    ? 'bg-purple-500/15 text-purple-600'
                    : theme.app.dropdown_item_hover
                }`}
              >
                <span className="text-lg">
                  {isCurrent && isPlaying ? '🎶' : '🎵'}
                </span>
                <span className="flex-1 min-w-0">
                  <span className="block text-sm font-medium truncate">
                    {track.title}
                  </span>
                  <span
                    className={`block text-xs ${theme.app.text_subtle} truncate`}
                  >
                    {track.artist}
                  </span>
                </span>
                {isCurrent && (
                  <span className="text-xs text-purple-500 font-semibold">
                    {t('musicPlayer.nowPlaying')}
                  </span>
                )}
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}
