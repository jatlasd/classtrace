// @vitest-environment jsdom

import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  clearAllPhotoDrafts: vi.fn(),
  clearSessionDrafts: vi.fn(),
}));

vi.mock("@/lib/evidence/photo-draft-storage", () => ({
  clearAllPhotoDrafts: mocks.clearAllPhotoDrafts,
}));
vi.mock("@/lib/evidence/session-draft-storage", () => ({
  clearSessionDrafts: mocks.clearSessionDrafts,
}));

import {
  clearTemporaryEvidenceDrafts,
  subscribeToTemporaryDraftCleanup,
} from "./temporary-draft-cleanup";

import { STUDENT_REPORT_FILTER_HANDOFF_KEY } from "./student-report-filter-handoff";

describe("clearTemporaryEvidenceDrafts", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    window.localStorage.clear();
    window.sessionStorage.setItem(STUDENT_REPORT_FILTER_HANDOFF_KEY, "pending");
    mocks.clearAllPhotoDrafts.mockResolvedValue(undefined);
  });

  it("clears raw-note manifests and encrypted photo drafts before resolving", async () => {
    await clearTemporaryEvidenceDrafts();

    expect(mocks.clearSessionDrafts).toHaveBeenCalledWith(window.sessionStorage);
    expect(mocks.clearAllPhotoDrafts).toHaveBeenCalledOnce();
    expect(window.sessionStorage.getItem(STUDENT_REPORT_FILTER_HANDOFF_KEY)).toBeNull();
  });

  it("clears the current tab when another tab broadcasts sign-out", () => {
    const unsubscribe = subscribeToTemporaryDraftCleanup();

    window.dispatchEvent(
      new StorageEvent("storage", {
        key: "classtrace:temporary-draft-cleanup",
        newValue: "remote-sign-out",
      })
    );

    expect(mocks.clearSessionDrafts).toHaveBeenCalledWith(window.sessionStorage);
    expect(mocks.clearAllPhotoDrafts).toHaveBeenCalledOnce();
    expect(window.sessionStorage.getItem(STUDENT_REPORT_FILTER_HANDOFF_KEY)).toBeNull();
    unsubscribe();
  });
});
