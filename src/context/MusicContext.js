// src/context/MusicContext.js

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
} from 'react';
import { useAuth } from '@/context/AuthContext';
import { MAX_UPLOAD_BYTES } from '@/lib/uploadLimits';

/**
 * The player ships with a single bundled track: the "OrbitOS Theme", an
 * original composition released under CC0 (see public/sounds/LICENSE.md).
 * No commercial recordings are bundled (we can't redistribute copyrighted
 * music) — users add their own tracks from their files.
 */
export const DEFAULT_PLAYLIST = [
  {
    id: 'orbitos-theme',
    title: 'OrbitOS Theme',
    artist: 'Ziqian Huang',
    album: 'OrbitOS Sounds',
    src: '/sounds/orbitos-startup.mp3',
  },
];

/** Largest audio file the player will upload (streamed into GridFS, #128). */
export const MAX_AUDIO_UPLOAD_BYTES = MAX_UPLOAD_BYTES;

/** Saves to /api/users/preferences are debounced by this much (#127), so
 * dragging the volume slider doesn't spam the API. */
export const MUSIC_SAVE_DEBOUNCE_MS = 2000;

const REPEAT_MODES = ['off', 'all', 'one'];

/** Audio mime types and extensions recognised when scanning user files. */
export const AUDIO_EXTENSIONS = [
  '.mp3',
  '.wav',
  '.ogg',
  '.m4a',
  '.flac',
  '.aac',
  '.opus',
  '.weba',
];

export function isAudioFile(file) {
  if (!file) return false;
  if (file.mimeType && file.mimeType.startsWith('audio/')) return true;
  const name = (file.name || '').toLowerCase();
  return AUDIO_EXTENSIONS.some((ext) => name.endsWith(ext));
}

const MusicContext = createContext();

/**
 * Global playback service. Lives at the app root so music keeps playing
 * when the player window is minimised or closed.
 */
export function MusicProvider({ children }) {
  const audioRef = useRef(null);
  const audioContextRef = useRef(null);
  const analyserRef = useRef(null);
  const sourceNodeRef = useRef(null);

  const [playlist, setPlaylist] = useState(DEFAULT_PLAYLIST);
  const [currentIndex, setCurrentIndex] = useState(0);
  const [isPlaying, setIsPlaying] = useState(false);
  const [hasStarted, setHasStarted] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(0);
  const [volume, setVolumeState] = useState(0.7);
  const [isMuted, setIsMuted] = useState(false);
  const [shuffle, setShuffle] = useState(false);
  const [repeat, setRepeat] = useState('off'); // 'off' | 'all' | 'one'
  const [error, setError] = useState(null);

  // Refs mirrored from state so event handlers never go stale.
  const playlistRef = useRef(playlist);
  const currentIndexRef = useRef(currentIndex);
  const shuffleRef = useRef(shuffle);
  const repeatRef = useRef(repeat);
  const volumeRef = useRef(volume);
  const hasStartedRef = useRef(hasStarted);
  const isPlayingRef = useRef(isPlaying);
  playlistRef.current = playlist;
  currentIndexRef.current = currentIndex;
  shuffleRef.current = shuffle;
  repeatRef.current = repeat;
  volumeRef.current = volume;
  hasStartedRef.current = hasStarted;
  isPlayingRef.current = isPlaying;

  const currentTrack = playlist[currentIndex] || null;

  // Create the single audio element once (client-side only).
  useEffect(() => {
    if (audioRef.current) return;
    const audio = new Audio();
    audio.preload = 'metadata';
    audio.volume = volume;
    audioRef.current = audio;

    const onTimeUpdate = () => setCurrentTime(audio.currentTime);
    const onLoadedMetadata = () => setDuration(audio.duration || 0);
    const onPlay = () => {
      setIsPlaying(true);
      setHasStarted(true);
      setError(null);
    };
    const onPause = () => setIsPlaying(false);
    const onError = () => {
      setIsPlaying(false);
      if (!audio.getAttribute('src')) return;
      const track = playlistRef.current[currentIndexRef.current];
      setError(
        `Couldn't play "${track?.title || 'this track'}". The file may be missing or in an unsupported format.`,
      );
    };
    const onEnded = () => {
      if (repeatRef.current === 'one') {
        audio.currentTime = 0;
        audio.play().catch(() => {});
        return;
      }
      const listLength = playlistRef.current.length;
      let nextIndex;
      if (shuffleRef.current && listLength > 1) {
        do {
          nextIndex = Math.floor(Math.random() * listLength);
        } while (nextIndex === currentIndexRef.current);
      } else {
        nextIndex = currentIndexRef.current + 1;
      }
      if (nextIndex >= listLength) {
        if (repeatRef.current === 'all') {
          nextIndex = 0;
        } else {
          setIsPlaying(false);
          setCurrentTime(0);
          audio.currentTime = 0;
          return;
        }
      }
      if (nextIndex === currentIndexRef.current) {
        // A playlist of one on repeat: the track doesn't change, so nothing
        // else would start it again.
        audio.currentTime = 0;
        audio.play().catch(() => {});
        return;
      }
      // The browser fires `pause` just before `ended`, so without this the
      // track-change effect would load the next track but not play it.
      setIsPlaying(true);
      setCurrentIndex(nextIndex);
    };

    audio.addEventListener('timeupdate', onTimeUpdate);
    audio.addEventListener('loadedmetadata', onLoadedMetadata);
    audio.addEventListener('play', onPlay);
    audio.addEventListener('pause', onPause);
    audio.addEventListener('error', onError);
    audio.addEventListener('ended', onEnded);

    return () => {
      audio.pause();
      audio.removeEventListener('timeupdate', onTimeUpdate);
      audio.removeEventListener('loadedmetadata', onLoadedMetadata);
      audio.removeEventListener('play', onPlay);
      audio.removeEventListener('pause', onPause);
      audio.removeEventListener('error', onError);
      audio.removeEventListener('ended', onEnded);
      audioRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Load track source whenever the current track changes.
  useEffect(() => {
    const audio = audioRef.current;
    if (!audio || !currentTrack) return;
    if (!audio.src.endsWith(currentTrack.src)) {
      audio.src = currentTrack.src;
      audio.load();
      setCurrentTime(0);
      setDuration(0);
      setError(null);
      if (isPlayingRef.current) {
        audio.play().catch(() => {});
      }
    }
  }, [currentTrack]);

  const play = useCallback(() => {
    const audio = audioRef.current;
    // Nothing to play until the user adds a track.
    if (!audio || playlistRef.current.length === 0) return;
    audio.play().catch(() => {
      /* autoplay restrictions or missing file — error state handles it */
    });
  }, []);

  const pause = useCallback(() => {
    audioRef.current?.pause();
  }, []);

  const togglePlay = useCallback(() => {
    if (isPlayingRef.current) {
      pause();
    } else {
      play();
    }
  }, [play, pause]);

  const playTrack = useCallback(
    (index) => {
      if (index < 0 || index >= playlist.length) return;
      if (index === currentIndexRef.current) {
        play();
        return;
      }
      setCurrentIndex(index);
      setIsPlaying(true); // track-change effect will call play()
      setHasStarted(true);
      setTimeout(() => audioRef.current?.play().catch(() => {}), 0);
    },
    [playlist.length, play],
  );

  const next = useCallback(() => {
    const listLength = playlist.length;
    if (listLength === 0) return;
    let nextIndex;
    if (shuffleRef.current && listLength > 1) {
      do {
        nextIndex = Math.floor(Math.random() * listLength);
      } while (nextIndex === currentIndexRef.current);
    } else {
      nextIndex = (currentIndexRef.current + 1) % listLength;
    }
    const wasPlaying = isPlayingRef.current;
    setCurrentIndex(nextIndex);
    if (wasPlaying) {
      setTimeout(() => audioRef.current?.play().catch(() => {}), 0);
    }
  }, [playlist.length]);

  const previous = useCallback(() => {
    const audio = audioRef.current;
    // Restart the track if we're more than 3 seconds in.
    if (audio && audio.currentTime > 3) {
      audio.currentTime = 0;
      return;
    }
    const listLength = playlist.length;
    if (listLength === 0) return;
    const prevIndex = (currentIndexRef.current - 1 + listLength) % listLength;
    const wasPlaying = isPlayingRef.current;
    setCurrentIndex(prevIndex);
    if (wasPlaying) {
      setTimeout(() => audioRef.current?.play().catch(() => {}), 0);
    }
  }, [playlist.length]);

  const seekTo = useCallback((time) => {
    const audio = audioRef.current;
    if (!audio || Number.isNaN(time)) return;
    audio.currentTime = time;
    setCurrentTime(time);
  }, []);

  const setVolume = useCallback((value) => {
    const clamped = Math.min(1, Math.max(0, value));
    setVolumeState(clamped);
    if (audioRef.current) {
      audioRef.current.volume = clamped;
      audioRef.current.muted = false;
    }
    setIsMuted(false);
  }, []);

  const toggleMute = useCallback(() => {
    setIsMuted((prev) => {
      const nextMuted = !prev;
      if (audioRef.current) audioRef.current.muted = nextMuted;
      return nextMuted;
    });
  }, []);

  const toggleShuffle = useCallback(() => setShuffle((prev) => !prev), []);

  /**
   * Adds a track from the user's files to the playlist.
   * Tracks keep the order they were added in; duplicates (by id) are
   * ignored.
   */
  const addTrack = useCallback((track) => {
    if (!track || !track.id || !track.src) return;
    setPlaylist((prev) =>
      prev.some((t) => t.id === track.id) ? prev : [...prev, track],
    );
  }, []);

  const cycleRepeat = useCallback(() => {
    setRepeat(
      (prev) =>
        REPEAT_MODES[(REPEAT_MODES.indexOf(prev) + 1) % REPEAT_MODES.length],
    );
  }, []);

  // --- Playlist persistence (#127) -------------------------------------
  // Restores the playlist from the signed-in user's preferences and saves
  // it back (debounced) whenever it changes. Only file ids are stored; the
  // track list is rebuilt from /api/files?meta=1, and ids whose files were
  // deleted are dropped quietly.
  //
  // The whole flow is keyed on the signed-in user's id: sign-in is an
  // in-app navigation, so a fresh restore has to run when the account
  // changes, and a sign-out or account switch must never leak user A's
  // playlist into user B's preferences.
  const { user, isLoading: authLoading } = useAuth();
  const userId = user?.id || user?._id || null;

  const restoreStateRef = useRef('pending'); // 'pending' | 'done'
  const basePreferencesRef = useRef(null); // null until we know the user
  // True when the files list could not be loaded: we then can't tell a
  // deleted file from an unreachable one, so all saves are blocked for the
  // session rather than risking overwriting the saved ids.
  const saveBlockedRef = useRef(false);
  // Signature of the state we last restored or successfully saved; the
  // save effect skips the PUT when nothing actually changed.
  const lastSavedSignatureRef = useRef(null);
  const saveTimerRef = useRef(null);

  const musicSignature = (m) =>
    JSON.stringify([
      m.trackIds || [],
      m.currentIndex ?? 0,
      typeof m.volume === 'number' ? m.volume : null,
      !!m.shuffle,
      m.repeat || 'off',
    ]);

  useEffect(() => {
    if (authLoading) return undefined;
    let cancelled = false;

    restoreStateRef.current = 'pending';
    basePreferencesRef.current = null;
    saveBlockedRef.current = false;
    lastSavedSignatureRef.current = null;
    clearTimeout(saveTimerRef.current);

    // New account (or sign-out): drop the previous playlist immediately so
    // it is never visible to — or saved into — another user's preferences.
    // DEFAULT_PLAYLIST is a module constant, so this is a no-op when the
    // default is already showing.
    setPlaylist(DEFAULT_PLAYLIST);
    setCurrentIndex(0);

    if (!userId) {
      // Signed out: keep the default playlist, never save.
      restoreStateRef.current = 'done';
      return undefined;
    }

    const restore = async () => {
      try {
        basePreferencesRef.current = user?.preferences || {};
        const saved = user?.preferences?.music;

        if (
          !saved ||
          !Array.isArray(saved.trackIds) ||
          !saved.trackIds.length
        ) {
          // Nothing saved: the freshly reset default state is the baseline,
          // so no save fires until the user actually changes something.
          lastSavedSignatureRef.current = musicSignature({
            trackIds: playlistRef.current.map((t) => t.id),
            currentIndex: 0,
            volume: volumeRef.current,
            shuffle: shuffleRef.current,
            repeat: repeatRef.current,
          });
          return;
        }

        let files = null; // null = request failed, [] = loaded but empty
        try {
          const filesRes = await fetch('/api/files?meta=1');
          if (filesRes.ok) files = (await filesRes.json()).files || [];
        } catch {
          // Files unreachable: handled below via saveBlockedRef.
        }
        const fileByTrackId = new Map(
          (files || []).map((f) => [`file-${f._id}`, f]),
        );

        const tracks = [];
        for (const id of saved.trackIds) {
          if (id === DEFAULT_PLAYLIST[0].id) {
            tracks.push(DEFAULT_PLAYLIST[0]);
            continue;
          }
          const file = fileByTrackId.get(id);
          if (!file) {
            if (files === null) saveBlockedRef.current = true;
            continue;
          }
          tracks.push({
            id,
            title: (file.name || 'Untitled').replace(/\.[^/.]+$/, ''),
            artist: 'My Files',
            album: 'OrbitOS Files',
            src: `/api/files/${file._id}`,
          });
        }
        if (cancelled) return;

        // Keep anything the user added in this session before the restore
        // landed (other than the default placeholder track).
        const extras = playlistRef.current.filter(
          (t) =>
            t.id !== DEFAULT_PLAYLIST[0].id &&
            !tracks.some((r) => r.id === t.id),
        );
        const merged = [...tracks, ...extras];
        const finalList = merged.length ? merged : DEFAULT_PLAYLIST;
        const nextIndex = Math.min(
          Math.max(0, saved.currentIndex ?? 0),
          finalList.length - 1,
        );
        const nextVolume =
          typeof saved.volume === 'number'
            ? Math.min(1, Math.max(0, saved.volume))
            : volumeRef.current;
        const nextShuffle =
          typeof saved.shuffle === 'boolean'
            ? saved.shuffle
            : shuffleRef.current;
        const nextRepeat = REPEAT_MODES.includes(saved.repeat)
          ? saved.repeat
          : repeatRef.current;

        setPlaylist(finalList);
        setCurrentIndex(nextIndex);
        setVolumeState(nextVolume);
        if (audioRef.current) audioRef.current.volume = nextVolume;
        setShuffle(nextShuffle);
        setRepeat(nextRepeat);

        lastSavedSignatureRef.current = musicSignature({
          trackIds: finalList.map((t) => t.id),
          currentIndex: nextIndex,
          volume: nextVolume,
          shuffle: nextShuffle,
          repeat: nextRepeat,
        });
      } catch {
        // Offline or server error: keep the default playlist.
      } finally {
        if (!cancelled) restoreStateRef.current = 'done';
      }
    };

    restore();
    return () => {
      cancelled = true;
    };
    // Keyed on the account, not the user object: refreshUser() gives `user`
    // a new identity on every preference save and must not retrigger this.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [userId, authLoading]);

  useEffect(() => {
    // Nothing to save until the restore finished, we know the signed-in
    // user, and the files list loaded (otherwise a failed files request
    // would overwrite the saved ids with a wiped list).
    if (
      restoreStateRef.current !== 'done' ||
      !basePreferencesRef.current ||
      saveBlockedRef.current
    ) {
      return undefined;
    }

    clearTimeout(saveTimerRef.current);
    saveTimerRef.current = setTimeout(() => {
      const music = {
        trackIds: playlistRef.current.map((t) => t.id),
        currentIndex: currentIndexRef.current,
        volume,
        shuffle: shuffleRef.current,
        repeat: repeatRef.current,
      };
      // Restores (and failed saves) set this signature; if nothing changed
      // since, there is no reason to write.
      const signature = musicSignature(music);
      if (signature === lastSavedSignatureRef.current) return;

      // Send only the music key: the preferences API merges per top-level
      // key, so untouched preferences (theme, weather, ...) are preserved
      // server-side and a stale local snapshot can never wipe them (#127).
      fetch('/api/users/preferences', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          preferences: { music },
        }),
      })
        .then((res) => {
          // Merge forward so the next save builds on what the server has.
          if (res.ok) {
            lastSavedSignatureRef.current = signature;
            basePreferencesRef.current = {
              ...basePreferencesRef.current,
              music,
            };
          }
        })
        .catch(() => {
          // Saving is best effort; playback must never break over it.
        });
    }, MUSIC_SAVE_DEBOUNCE_MS);

    return () => clearTimeout(saveTimerRef.current);
  }, [playlist, currentIndex, volume, shuffle, repeat]);

  /**
   * Lazily creates a Web Audio AnalyserNode for the visualiser.
   * Returns null when the Web Audio API is unavailable.
   */
  const getAnalyser = useCallback(() => {
    if (analyserRef.current) return analyserRef.current;
    const audio = audioRef.current;
    if (!audio || typeof window === 'undefined') return null;
    const AudioContextClass = window.AudioContext || window.webkitAudioContext;
    if (!AudioContextClass) return null;
    try {
      if (!audioContextRef.current) {
        audioContextRef.current = new AudioContextClass();
      }
      if (!sourceNodeRef.current) {
        sourceNodeRef.current =
          audioContextRef.current.createMediaElementSource(audio);
      }
      const analyser = audioContextRef.current.createAnalyser();
      analyser.fftSize = 64;
      sourceNodeRef.current.connect(analyser);
      analyser.connect(audioContextRef.current.destination);
      analyserRef.current = analyser;
      return analyser;
    } catch {
      return null;
    }
  }, []);

  // Media Session API — OS / keyboard media keys.
  useEffect(() => {
    if (typeof navigator === 'undefined' || !('mediaSession' in navigator))
      return;
    try {
      if (currentTrack && typeof MediaMetadata !== 'undefined') {
        navigator.mediaSession.metadata = new MediaMetadata({
          title: currentTrack.title,
          artist: currentTrack.artist,
          album: currentTrack.album,
        });
      }
      navigator.mediaSession.setActionHandler('play', play);
      navigator.mediaSession.setActionHandler('pause', pause);
      navigator.mediaSession.setActionHandler('previoustrack', previous);
      navigator.mediaSession.setActionHandler('nexttrack', next);
      navigator.mediaSession.setActionHandler('seekto', (details) => {
        if (details.seekTime != null) seekTo(details.seekTime);
      });
      navigator.mediaSession.playbackState = isPlaying ? 'playing' : 'paused';
    } catch {
      /* Media Session not fully supported — ignore */
    }
  }, [currentTrack, isPlaying, play, pause, previous, next, seekTo]);

  const value = {
    playlist,
    currentTrack,
    currentIndex,
    isPlaying,
    hasStarted,
    currentTime,
    duration,
    volume,
    isMuted,
    shuffle,
    repeat,
    error,
    play,
    pause,
    togglePlay,
    playTrack,
    next,
    previous,
    seekTo,
    setVolume,
    toggleMute,
    toggleShuffle,
    cycleRepeat,
    addTrack,
    getAnalyser,
  };

  return (
    <MusicContext.Provider value={value}>{children}</MusicContext.Provider>
  );
}

export function useMusic() {
  const context = useContext(MusicContext);
  if (!context) {
    throw new Error('useMusic must be used within MusicProvider');
  }
  return context;
}
