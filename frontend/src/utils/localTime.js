/** Desk display timezone — America/Monterrey (UTC-6, no DST as of 2022). */
export const APP_TZ = 'America/Monterrey';
export const APP_LOCALE = 'es-MX';

function asDate(input) {
  if (input == null || input === '') return null;
  if (input instanceof Date) return Number.isNaN(input.getTime()) ? null : input;
  if (typeof input === 'number') {
    // unix seconds vs ms
    const ms = input > 1e12 ? input : input > 1e9 ? input * 1000 : input;
    const d = new Date(ms);
    return Number.isNaN(d.getTime()) ? null : d;
  }
  const d = new Date(input);
  return Number.isNaN(d.getTime()) ? null : d;
}

/** Lightweight Charts UTCTimestamp (seconds) → Date */
export function chartTimeToDate(time) {
  if (time == null) return null;
  if (typeof time === 'object' && time.year != null) {
    // BusinessDay — treat as noon UTC to avoid edge day-shift
    return new Date(Date.UTC(time.year, time.month - 1, time.day, 12, 0, 0));
  }
  const n = Number(time);
  if (!Number.isFinite(n)) return null;
  return asDate(n > 1e12 ? n : n * 1000);
}

export function formatLocalTime(input, opts = {}) {
  const d = asDate(input);
  if (!d) return '—';
  const {
    withSeconds = false,
    hour12 = true,
    ...rest
  } = opts;
  return d.toLocaleTimeString(APP_LOCALE, {
    timeZone: APP_TZ,
    hour: '2-digit',
    minute: '2-digit',
    second: withSeconds ? '2-digit' : undefined,
    hour12,
    ...rest,
  });
}

export function formatLocalDateTime(input, opts = {}) {
  const d = asDate(input);
  if (!d) return '—';
  return d.toLocaleString(APP_LOCALE, {
    timeZone: APP_TZ,
    year: 'numeric',
    month: 'short',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    hour12: true,
    ...opts,
  });
}

export function formatLocalDate(input) {
  const d = asDate(input);
  if (!d) return '—';
  return d.toLocaleDateString(APP_LOCALE, {
    timeZone: APP_TZ,
    year: 'numeric',
    month: 'short',
    day: '2-digit',
  });
}

/** Crosshair / HUD label for a Lightweight Charts time value */
export function formatChartCrosshairTime(time) {
  const d = chartTimeToDate(time);
  if (!d) return '—';
  return formatLocalDateTime(d);
}

/**
 * Tick labels on the chart time axis (LWC tickMarkFormatter).
 * TickMarkType: 0 Year, 1 Month, 2 DayOfMonth, 3 Time, 4 TimeWithSeconds
 */
export function chartTickMarkFormatter(time, tickMarkType) {
  const d = chartTimeToDate(time);
  if (!d) return '';
  const base = { timeZone: APP_TZ, hour12: false };
  if (tickMarkType === 0) {
    return d.toLocaleDateString(APP_LOCALE, { ...base, year: 'numeric' });
  }
  if (tickMarkType === 1) {
    return d.toLocaleDateString(APP_LOCALE, { ...base, month: 'short' });
  }
  if (tickMarkType === 2) {
    return d.toLocaleDateString(APP_LOCALE, { ...base, day: '2-digit', month: 'short' });
  }
  // Time / TimeWithSeconds
  return d.toLocaleTimeString(APP_LOCALE, {
    ...base,
    hour: '2-digit',
    minute: '2-digit',
    second: tickMarkType === 4 ? '2-digit' : undefined,
  });
}

export function chartLocalizationTimeFormatter(time) {
  return formatChartCrosshairTime(time);
}
