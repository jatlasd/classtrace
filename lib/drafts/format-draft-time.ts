import { shiftDateKey } from "@/lib/evidence/date-key";
import { localDateKey } from "@/lib/drafts/draft-content";

/** The time alone for today, and the weekday as well for earlier captures. */
export function formatCaptureTime(capturedAt: number, now = Date.now()): string {
  const isToday = localDateKey(capturedAt) === localDateKey(now);
  return new Date(capturedAt).toLocaleString(undefined, {
    weekday: isToday ? undefined : "short",
    hour: "numeric",
    minute: "2-digit",
  });
}

export function formatExpiry(expiresAt: number, now = Date.now()): string {
  const today = localDateKey(now);
  const lastDay = localDateKey(expiresAt);
  if (lastDay === today) return "Expires today";
  if (lastDay === shiftDateKey(today, 1)) return "Expires tomorrow";
  const day = new Date(expiresAt).toLocaleDateString(undefined, {
    weekday: "short",
    month: "short",
    day: "numeric",
  });
  return `Expires ${day}`;
}

/** Whether the teacher has less than two days left to finish a draft. */
export function isExpiringSoon(expiresAt: number, now = Date.now()): boolean {
  return localDateKey(expiresAt) <= shiftDateKey(localDateKey(now), 1);
}
