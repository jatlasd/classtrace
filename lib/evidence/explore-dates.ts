import { dateKeyAtOffset, localMidnightOffset, shiftDateKey } from "./date-key";
import type {
  ExploreDateCondition,
  ExploreDateExecutionContext,
} from "./explore-evidence-contract";

export function exploreDateBounds(
  condition: ExploreDateCondition,
  today: string
) {
  let start = today;
  let end = today;
  switch (condition.rule) {
    case "all":
      return undefined;
    case "exact":
      start = condition.date;
      end = condition.date;
      break;
    case "range":
      start = condition.startDate;
      end = condition.endDate;
      break;
    case "last7":
      start = shiftDateKey(today, -6);
      break;
    case "last30":
      start = shiftDateKey(today, -29);
      break;
    case "thisMonth":
      start = `${today.slice(0, 8)}01`;
      break;
  }
  return { start, endExclusive: shiftDateKey(end, 1) };
}

export function exploreDateContext(
  condition: ExploreDateCondition,
  now = new Date()
): ExploreDateExecutionContext {
  const currentOffsetMinutes = now.getTimezoneOffset();
  const today = dateKeyAtOffset(now, currentOffsetMinutes);
  const bounds = exploreDateBounds(condition, today);

  // Each boundary can have a different offset across a daylight saving change.
  return {
    currentOffsetMinutes,
    startOffsetMinutes: localMidnightOffset(bounds?.start ?? today),
    endOffsetMinutes: localMidnightOffset(
      bounds?.endExclusive ?? shiftDateKey(today, 1)
    ),
  };
}
