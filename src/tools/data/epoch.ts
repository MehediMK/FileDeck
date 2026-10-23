import { ToolError } from '@/tools/tool-error';

export type EpochUnit = 'seconds' | 'milliseconds';
export type EpochDirection = 'epoch-to-date' | 'date-to-epoch';

export const DEFAULT_EPOCH_OPTIONS = {
  direction: 'epoch-to-date' as EpochDirection,
  unit: 'seconds' as EpochUnit,
};

export type EpochOptions = typeof DEFAULT_EPOCH_OPTIONS;

export type EpochResult = {
  iso: string;
  utc: string;
  epochSeconds: number;
  epochMilliseconds: number;
  weekday: string;
  weekdayBn: string;
};

const WEEKDAYS_EN = [
  'Sunday',
  'Monday',
  'Tuesday',
  'Wednesday',
  'Thursday',
  'Friday',
  'Saturday',
] as const;

const WEEKDAYS_BN = [
  'রবিবার',
  'সোমবার',
  'মঙ্গলবার',
  'বুধবার',
  'বৃহস্পতিবার',
  'শুক্রবার',
  'শনিবার',
] as const;

const MIN_EPOCH_TIMESTAMP_MS = -8_640_000_000_000_000;
const MAX_EPOCH_TIMESTAMP_MS = 8_640_000_000_000_000;

function pad(value: number, size = 2): string {
  return String(value).padStart(size, '0');
}

function formatUtc(date: Date): string {
  return (
    `${date.getUTCFullYear()}-${pad(date.getUTCMonth() + 1)}-${pad(date.getUTCDate())} ` +
    `${pad(date.getUTCHours())}:${pad(date.getUTCMinutes())}:${pad(date.getUTCSeconds())} UTC`
  );
}

/** Renders epoch milliseconds as the strings shown by the converter. */
export function describeEpoch(milliseconds: number): EpochResult {
  if (!Number.isFinite(milliseconds)) throw new ToolError('invalidInput');
  if (milliseconds < MIN_EPOCH_TIMESTAMP_MS || milliseconds > MAX_EPOCH_TIMESTAMP_MS) {
    throw new ToolError('invalidInput');
  }
  const date = new Date(milliseconds);
  const seconds = Math.floor(milliseconds / 1000);
  const weekdayIndex = date.getUTCDay();
  return {
    iso: date.toISOString(),
    utc: formatUtc(date),
    epochSeconds: seconds,
    epochMilliseconds: milliseconds,
    weekday: WEEKDAYS_EN[weekdayIndex] ?? '',
    weekdayBn: WEEKDAYS_BN[weekdayIndex] ?? '',
  };
}

/** Parses a whole-number epoch value in the chosen unit. */
export function parseEpochInput(input: string, unit: EpochUnit): EpochResult {
  const value = Number(input.trim());
  if (!Number.isFinite(value) || !Number.isInteger(value)) throw new ToolError('invalidInput');
  const milliseconds = unit === 'seconds' ? value * 1000 : value;
  return describeEpoch(milliseconds);
}

/** Parses an ISO date/time string (date-only values count as midnight UTC). */
export function parseDateInput(input: string): EpochResult {
  const text = input.trim();
  if (!/^\d{4}-\d{2}-\d{2}(T\d{2}:\d{2}(:\d{2})?(\.\d{1,3})?Z?)?$/.test(text)) {
    throw new ToolError('invalidInput');
  }
  // Date-only values and times without an offset are treated as UTC on purpose.
  const normalised = /Z$/.test(text) || text.length === 10 ? text : `${text}Z`;
  const epoch = Date.parse(normalised);
  if (Number.isNaN(epoch)) throw new ToolError('invalidInput');
  return describeEpoch(epoch);
}
