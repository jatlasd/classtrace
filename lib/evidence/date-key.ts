// A date key is a calendar day written as YYYY-MM-DD. Offsets are minutes, signed
// the way Date.prototype.getTimezoneOffset() reports them.

const DATE_KEY_PATTERN = /^(\d{4})-(\d{2})-(\d{2})$/;
const MAX_TIMEZONE_OFFSET_MINUTES = 14 * 60;

function utcDateKey(value: Date): string {
  const year = String(value.getUTCFullYear()).padStart(4, "0");
  const month = String(value.getUTCMonth() + 1).padStart(2, "0");
  const day = String(value.getUTCDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

function utcMidnight(dateKey: string, addedDays = 0): number {
  const [year, month, day] = dateKey.split("-").map(Number);
  return Date.UTC(year, month - 1, day + addedDays);
}

export function isDateKey(value: string): boolean {
  return (
    DATE_KEY_PATTERN.test(value) && utcDateKey(new Date(utcMidnight(value))) === value
  );
}

export function isTimezoneOffset(value: unknown): value is number {
  return (
    typeof value === "number" &&
    Number.isInteger(value) &&
    Math.abs(value) <= MAX_TIMEZONE_OFFSET_MINUTES
  );
}

export function shiftDateKey(dateKey: string, days: number): string {
  return utcDateKey(new Date(utcMidnight(dateKey, days)));
}

/** The calendar day at the given offset when `value` happened. */
export function dateKeyAtOffset(value: Date, offsetMinutes: number): string {
  return utcDateKey(new Date(value.getTime() - offsetMinutes * 60_000));
}

/** The instant the given calendar day starts at the given offset. */
export function startOfDateKey(dateKey: string, offsetMinutes: number): Date {
  return new Date(utcMidnight(dateKey) + offsetMinutes * 60_000);
}

export function localMidnightOffset(key: string): number {
  const [year, month, day] = key.split("-").map(Number);
  return new Date(year, month - 1, day).getTimezoneOffset();
}
