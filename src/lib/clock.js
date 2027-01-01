// Shared timezone list and formatting helpers for the Clock app.

export const CLOCK_STORAGE_KEY = 'orbitos_clock_settings';

export const WORLD_TIMEZONES = [
  { zone: 'UTC', city: 'UTC', region: 'Coordinated Universal Time' },
  { zone: 'America/New_York', city: 'New York', region: 'United States' },
  { zone: 'America/Chicago', city: 'Chicago', region: 'United States' },
  { zone: 'America/Denver', city: 'Denver', region: 'United States' },
  { zone: 'America/Los_Angeles', city: 'Los Angeles', region: 'United States' },
  { zone: 'America/Toronto', city: 'Toronto', region: 'Canada' },
  { zone: 'America/Sao_Paulo', city: 'São Paulo', region: 'Brazil' },
  { zone: 'Europe/London', city: 'London', region: 'United Kingdom' },
  { zone: 'Europe/Paris', city: 'Paris', region: 'France' },
  { zone: 'Europe/Berlin', city: 'Berlin', region: 'Germany' },
  { zone: 'Europe/Madrid', city: 'Madrid', region: 'Spain' },
  { zone: 'Europe/Rome', city: 'Rome', region: 'Italy' },
  { zone: 'Europe/Amsterdam', city: 'Amsterdam', region: 'Netherlands' },
  { zone: 'Europe/Zurich', city: 'Zurich', region: 'Switzerland' },
  { zone: 'Europe/Istanbul', city: 'Istanbul', region: 'Turkey' },
  { zone: 'Africa/Cairo', city: 'Cairo', region: 'Egypt' },
  { zone: 'Africa/Johannesburg', city: 'Johannesburg', region: 'South Africa' },
  { zone: 'Asia/Dubai', city: 'Dubai', region: 'UAE' },
  { zone: 'Asia/Karachi', city: 'Karachi', region: 'Pakistan' },
  { zone: 'Asia/Kolkata', city: 'Mumbai / Delhi', region: 'India' },
  { zone: 'Asia/Colombo', city: 'Colombo', region: 'Sri Lanka' },
  { zone: 'Asia/Bangkok', city: 'Bangkok', region: 'Thailand' },
  { zone: 'Asia/Singapore', city: 'Singapore', region: 'Singapore' },
  { zone: 'Asia/Hong_Kong', city: 'Hong Kong', region: 'China' },
  { zone: 'Asia/Shanghai', city: 'Shanghai', region: 'China' },
  { zone: 'Asia/Seoul', city: 'Seoul', region: 'South Korea' },
  { zone: 'Asia/Tokyo', city: 'Tokyo', region: 'Japan' },
  { zone: 'Australia/Perth', city: 'Perth', region: 'Australia' },
  { zone: 'Australia/Sydney', city: 'Sydney', region: 'Australia' },
  { zone: 'Pacific/Auckland', city: 'Auckland', region: 'New Zealand' },
  { zone: 'Pacific/Honolulu', city: 'Honolulu', region: 'United States' },
];

export function getLocalTimezone() {
  try {
    return Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC';
  } catch {
    return 'UTC';
  }
}

export function getCityLabel(zone) {
  const match = WORLD_TIMEZONES.find((item) => item.zone === zone);
  if (match) return match.city;
  const parts = String(zone || 'UTC').split('/');
  return parts[parts.length - 1].replace(/_/g, ' ');
}

export function formatTimeForZone(date, timeZone, { hour12 = false } = {}) {
  try {
    return new Intl.DateTimeFormat(undefined, {
      timeZone,
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
      hour12,
    }).format(date);
  } catch {
    return date.toISOString().slice(11, 19);
  }
}

export function formatDateForZone(date, timeZone) {
  try {
    return new Intl.DateTimeFormat(undefined, {
      timeZone,
      weekday: 'short',
      month: 'short',
      day: 'numeric',
    }).format(date);
  } catch {
    return date.toDateString();
  }
}

export function getTimeParts(date, timeZone) {
  try {
    const parts = new Intl.DateTimeFormat('en-US', {
      timeZone,
      hour: 'numeric',
      minute: 'numeric',
      second: 'numeric',
      hour12: false,
    }).formatToParts(date);
    const read = (type) =>
      Number(parts.find((p) => p.type === type)?.value || 0);
    const hour = read('hour') % 24;
    const minute = read('minute');
    const second = read('second');
    return { hour, minute, second };
  } catch {
    return {
      hour: date.getHours(),
      minute: date.getMinutes(),
      second: date.getSeconds(),
    };
  }
}

export function getClockAngles(date, timeZone) {
  const { hour, minute, second } = getTimeParts(date, timeZone);
  return {
    hourAngle: ((hour % 12) + minute / 60) * 30,
    minuteAngle: (minute + second / 60) * 6,
    secondAngle: second * 6,
    isDay: hour >= 6 && hour < 18,
  };
}

export function getTimezoneOffsetLabel(date, timeZone) {
  try {
    const parts = new Intl.DateTimeFormat('en-US', {
      timeZone,
      timeZoneName: 'shortOffset',
    }).formatToParts(date);
    return parts.find((p) => p.type === 'timeZoneName')?.value || timeZone;
  } catch {
    return timeZone;
  }
}

export function formatDurationMs(ms) {
  const safe = Math.max(0, Math.floor(ms));
  const totalSeconds = Math.floor(safe / 1000);
  const hours = Math.floor(totalSeconds / 3600);
  const minutes = Math.floor((totalSeconds % 3600) / 60);
  const seconds = totalSeconds % 60;
  const centiseconds = Math.floor((safe % 1000) / 10);
  const pad = (n) => String(n).padStart(2, '0');
  if (hours > 0) {
    return `${pad(hours)}:${pad(minutes)}:${pad(seconds)}.${pad(centiseconds)}`;
  }
  return `${pad(minutes)}:${pad(seconds)}.${pad(centiseconds)}`;
}

export function formatCountdown(totalSeconds) {
  const safe = Math.max(0, Math.floor(totalSeconds));
  const hours = Math.floor(safe / 3600);
  const minutes = Math.floor((safe % 3600) / 60);
  const seconds = safe % 60;
  const pad = (n) => String(n).padStart(2, '0');
  if (hours > 0) {
    return `${pad(hours)}:${pad(minutes)}:${pad(seconds)}`;
  }
  return `${pad(minutes)}:${pad(seconds)}`;
}

export function defaultClockSettings() {
  const local = getLocalTimezone();
  const defaults = [local, 'UTC', 'America/New_York', 'Asia/Tokyo'];
  const unique = Array.from(new Set(defaults));
  return {
    primaryZone: local,
    zones: unique,
    style: 'digital',
    hour12: false,
  };
}

export function loadClockSettings() {
  const fallback = defaultClockSettings();
  try {
    const raw = window.localStorage.getItem(CLOCK_STORAGE_KEY);
    if (!raw) return fallback;
    const parsed = JSON.parse(raw);
    const zones = Array.isArray(parsed?.zones)
      ? Array.from(
          new Set(parsed.zones.filter((z) => typeof z === 'string' && z)),
        )
      : fallback.zones;
    if (zones.length === 0) zones.push(fallback.primaryZone);
    const primaryZone =
      typeof parsed?.primaryZone === 'string' &&
      zones.includes(parsed.primaryZone)
        ? parsed.primaryZone
        : zones[0];
    return {
      primaryZone,
      zones,
      style: parsed?.style === 'analog' ? 'analog' : 'digital',
      hour12: Boolean(parsed?.hour12),
    };
  } catch {
    return fallback;
  }
}

export function saveClockSettings(settings) {
  try {
    window.localStorage.setItem(CLOCK_STORAGE_KEY, JSON.stringify(settings));
  } catch {
    /* ignore blocked storage */
  }
}
