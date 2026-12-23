import { INPUT_LIMITS } from "@/lib/validation/input-limits";

/** Returns a trimmed record ID, or "" when the value cannot be one. */
export function normalizeIdentifier(value: unknown): string {
  if (typeof value !== "string") return "";
  const identifier = value.trim();
  return identifier.length <= INPUT_LIMITS.identifier ? identifier : "";
}
