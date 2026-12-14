import type { CaptureRosterStudent } from "./resolve-capture-students";

const GENERIC_CAPTURE_HANDLE = "student";

export function buildCapturePlaceholder(
  rosterStudents: CaptureRosterStudent[]
): string {
  const mentionHandle =
    rosterStudents[0]?.mentionHandle.trim() || GENERIC_CAPTURE_HANDLE;

  return `@${mentionHandle} read a full page without a prompt #reading`;
}
