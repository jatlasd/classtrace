"use client";

import { useSyncExternalStore } from "react";
import {
  formatRelativeDay,
  formatStableShortDate,
} from "@/lib/evidence/relative-day";

const subscribe = () => () => {};

/** How long ago a day was, where the teacher is. A plain date until then. */
export function RelativeDay({ value }: { value: string }) {
  const hydrated = useSyncExternalStore(
    subscribe,
    () => true,
    () => false
  );

  return (
    <time dateTime={value}>
      {hydrated ? formatRelativeDay(value) : formatStableShortDate(value)}
    </time>
  );
}
