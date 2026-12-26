// @vitest-environment jsdom

import {
  act,
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { QueryEvidenceFeedActionResult } from "@/actions/evidence";
import type { EvidenceFeedPage } from "@/lib/evidence/evidence-feed-records";

const mocks = vi.hoisted(() => ({
  push: vi.fn(),
  refresh: vi.fn(),
  saveValidatedEvidence: vi.fn(),
  deleteEvidence: vi.fn(),
  queryEvidenceFeed: vi.fn(),
}));
const photoMocks = vi.hoisted(() => ({
  loadPhotoDraft: vi.fn(),
  pruneExpiredPhotoDrafts: vi.fn(),
  removePhotoDraft: vi.fn(),
  savePhotoDraft: vi.fn(),
}));

vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: mocks.push, refresh: mocks.refresh }),
}));
vi.mock("next/link", () => ({ default: "a" }));

vi.mock("@/actions/evidence", () => ({
  deleteEvidence: mocks.deleteEvidence,
  queryEvidenceFeed: mocks.queryEvidenceFeed,
  saveValidatedEvidence: mocks.saveValidatedEvidence,
}));

vi.mock("@/actions/roster", () => ({
  createRosterStudent: vi.fn(),
}));
vi.mock("@/lib/evidence/photo-draft-storage", async (importOriginal) => {
  const original = await importOriginal<
    typeof import("@/lib/evidence/photo-draft-storage")
  >();
  return { ...original, ...photoMocks };
});

import { EvidenceFeed } from "@/components/dashboard/evidence-feed";
import { AppShellDrawer } from "@/components/dashboard/app-shell-drawer";
import {
  nextLocalMidnight,
  SESSION_DRAFT_STORAGE_KEY,
} from "@/lib/evidence/session-draft-storage";

const roster = [
  {
    id: "student_mary",
    displayName: "Mary",
    mentionHandle: "mary",
    classGroupName: "Reading",
  },
];

const savedRecord = {
  id: "evidence_1",
  rosterStudentId: "student_mary",
  studentDisplayName: "Mary",
  studentMentionHandle: "mary",
  classGroupName: "Reading",
  evidenceDate: "2026-09-11T12:00:00.000Z",
  evidenceNote: "used a reading strategy independently #reading",
  summary: "Mary · reading · independent · General observation",
  evidenceType: "General observation",
  topic: "reading",
  performance: "independent",
  tags: ["reading"],
  followUpNeeded: false,
  validatedAt: "2026-09-11T12:00:00.000Z",
  createdAt: "2026-09-11T12:00:00.000Z",
};

const fractionsRecord = {
  ...savedRecord,
  id: "evidence_fractions",
  evidenceNote: "Explained equivalent fractions with a diagram.",
};

function feedResult(
  records: EvidenceFeedPage["records"] = [],
  pagination: Partial<Omit<EvidenceFeedPage, "records">> = {}
): Extract<QueryEvidenceFeedActionResult, { success: true }> {
  return {
    success: true,
    feed: {
      records,
      page: 1,
      totalMatches: records.length,
      hasNewer: false,
      hasOlder: false,
      ...pagination,
    },
  };
}

beforeEach(() => {
  vi.clearAllMocks();
  window.sessionStorage.clear();
  window.history.replaceState(null, "", "/app/feed");
  mocks.saveValidatedEvidence.mockResolvedValue({
    success: true,
    evidenceId: "evidence_1",
    isFirstWorkspaceEvidence: false,
  });
  mocks.deleteEvidence.mockResolvedValue({ success: true });
  mocks.queryEvidenceFeed.mockReset().mockResolvedValue(feedResult());
  photoMocks.loadPhotoDraft.mockResolvedValue(null);
  photoMocks.pruneExpiredPhotoDrafts.mockResolvedValue(undefined);
  photoMocks.removePhotoDraft.mockResolvedValue(undefined);
  photoMocks.savePhotoDraft.mockResolvedValue(true);
  Object.defineProperty(HTMLElement.prototype, "scrollIntoView", {
    configurable: true,
    value: vi.fn(),
  });
});

afterEach(() => {
  vi.restoreAllMocks();
  cleanup();
});

describe("EvidenceFeed capture review", () => {
  function feedElement(initialFeed = feedResult().feed) {
    return (
      <EvidenceFeed
        workspaceId="workspace_test"
        workspaceCreatedAt="2026-06-01T12:00:00.000Z"
        rosterStudents={roster}
        classGroups={[{ id: "class_reading", name: "Reading" }]}
        initialFeed={initialFeed}
        tagSuggestions={["reading", "independent"]}
      />
    );
  }

  function renderFeed(records: EvidenceFeedPage["records"] = []) {
    return render(feedElement(feedResult(records).feed));
  }

  function submitSearch(query: string) {
    fireEvent.change(screen.getByRole("searchbox"), { target: { value: query } });
    fireEvent.click(screen.getByRole("button", { name: "Search" }));
  }

  function expectResultsAnnouncement(message: string) {
    const heading = screen.getByRole("heading", { name: "Saved evidence" });
    expect(document.activeElement).toBe(heading);
    const status = screen.getByRole("status");
    expect(status.getAttribute("aria-live")).toBe("polite");
    expect(status.textContent).toBe(message);
  }

  function deleteSavedEvidence() {
    fireEvent.click(screen.getByRole("button", { name: /Delete evidence for/ }));
    fireEvent.click(
      screen.getByRole("button", { name: /Permanently delete evidence/ })
    );
  }

  async function finishDraftHydration() {
    await act(async () => {
      await new Promise((resolve) => window.setTimeout(resolve, 0));
    });
  }

  async function capture(text: string) {
    const composer = screen.getByLabelText("What happened?");
    fireEvent.change(composer, { target: { value: text } });
    const captureButton = within(
      screen.getByRole("region", { name: "Capture desk" })
    ).getByRole("button", { name: /Capture/ });
    await waitFor(() =>
      expect((captureButton as HTMLButtonElement).disabled).toBe(false)
    );
    fireEvent.click(captureButton);
    await waitFor(() => expect(composer).toHaveProperty("value", ""));
  }

  function queueRows(dialog: HTMLElement): HTMLButtonElement[] {
    return Array.from(
      dialog.querySelectorAll<HTMLButtonElement>("li > button[aria-expanded]")
    );
  }

  async function openQueueFromToast(): Promise<HTMLElement> {
    fireEvent.click(screen.getByRole("button", { name: "Review" }));
    return screen.findByRole("dialog", { name: "Drafts to review" });
  }

  it("adds a capture to the counted review queue without opening a large panel", async () => {
    renderFeed();
    await finishDraftHydration();

    await capture("@Mary used a reading strategy independently #reading");

    expect(await screen.findByText("Draft added for Mary.")).toBeTruthy();
    expect(
      screen.getByRole("button", { name: "Drafts to review, 1" })
    ).toBeTruthy();
    expect(
      screen.queryByRole("heading", { name: "Prepared for approval" })
    ).toBeNull();

    fireEvent.click(screen.getByRole("button", { name: "Review" }));
    const dialog = screen.getByRole("dialog", { name: "Drafts to review" });
    expect(
      within(dialog).getByRole("heading", { name: "Prepared for approval" })
    ).toBeTruthy();
    expect(
      within(dialog).getAllByText(
        "used a reading strategy independently #reading"
      )
    ).toHaveLength(2);
    expect(
      within(dialog).getByRole("button", { name: "Approve and save" })
    ).toBeTruthy();
  }, 10_000);

  it("keeps several drafts compact and expands only the selected draft", async () => {
    renderFeed();
    await finishDraftHydration();

    await capture("@Mary used a reading strategy independently #reading");
    await capture("@Mary explained the next step clearly #reading");

    expect(
      screen.getByRole("button", { name: "Drafts to review, 2" })
    ).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Drafts to review, 2" }));
    const dialog = screen.getByRole("dialog", { name: "Drafts to review" });
    const rows = queueRows(dialog);
    expect(rows).toHaveLength(2);

    fireEvent.click(rows[0]);
    expect(
      within(dialog).getAllByRole("heading", { name: "Prepared for approval" })
    ).toHaveLength(1);
    fireEvent.click(rows[1]);
    expect(
      within(dialog).getAllByRole("heading", { name: "Prepared for approval" })
    ).toHaveLength(1);
  });

  it("keeps the compact row synchronized with reviewed fields across row switches", async () => {
    renderFeed();
    await finishDraftHydration();
    await capture("@Mary used a reading strategy independently #reading");
    await capture("@Mary explained the next step clearly #reading");

    const dialog = await openQueueFromToast();
    fireEvent.click(
      within(dialog).getByRole("button", { name: "Edit note or details" })
    );
    fireEvent.change(within(dialog).getByLabelText("Evidence note"), {
      target: { value: "Mary reviewed the strategy carefully." },
    });
    fireEvent.change(within(dialog).getByLabelText("Evidence type"), {
      target: { value: "Academic check-in" },
    });
    fireEvent.change(within(dialog).getByLabelText("Topic / skill"), {
      target: { value: "fractions" },
    });
    fireEvent.change(within(dialog).getByLabelText("Performance"), {
      target: { value: "independent" },
    });
    fireEvent.change(within(dialog).getByLabelText("Behavior / work habit"), {
      target: { value: "careful" },
    });
    fireEvent.change(within(dialog).getByLabelText("Tags"), {
      target: { value: "#math, review" },
    });
    fireEvent.click(
      within(dialog).getByRole("button", { name: "Show prepared record" })
    );

    await waitFor(() => {
      const firstRow = queueRows(dialog)[0];
      expect(firstRow.textContent).toContain("Mary reviewed the strategy carefully.");
      expect(firstRow.textContent).toContain(
        "Academic check-in · fractions · independent · careful · #math · #review"
      );
    });

    fireEvent.click(queueRows(dialog)[1]);
    await waitFor(() =>
      expect(queueRows(dialog)[1].getAttribute("aria-expanded")).toBe("true")
    );
    fireEvent.click(queueRows(dialog)[0]);
    await waitFor(() =>
      expect(queueRows(dialog)[0].getAttribute("aria-expanded")).toBe("true")
    );
    fireEvent.click(
      within(dialog).getByRole("button", { name: "Edit note or details" })
    );
    expect(
      (within(dialog).getByLabelText("Evidence note") as HTMLTextAreaElement)
        .value
    ).toBe("Mary reviewed the strategy carefully.");
    expect(
      (within(dialog).getByLabelText("Evidence type") as HTMLSelectElement)
        .value
    ).toBe("Academic check-in");
    expect(
      (within(dialog).getByLabelText("Topic / skill") as HTMLInputElement).value
    ).toBe("fractions");
    expect(
      (within(dialog).getByLabelText("Behavior / work habit") as HTMLInputElement)
        .value
    ).toBe("careful");
    expect(
      (within(dialog).getByLabelText("Tags") as HTMLInputElement).value
    ).toBe("#math, review");
  });

  it("clears and restores the queue correction badge from reviewed state", async () => {
    renderFeed();
    await finishDraftHydration();
    await capture("@Stacy completed the task independently.");

    const dialog = await openQueueFromToast();
    const row = queueRows(dialog)[0];
    expect(row.textContent).toContain("Needs correction");
    const rosterSearch = within(dialog).getByRole("combobox", {
      name: "Match roster student",
    });
    fireEvent.change(rosterSearch, { target: { value: "Mary" } });
    fireEvent.keyDown(rosterSearch, { key: "Enter" });

    await waitFor(() =>
      expect(queueRows(dialog)[0].textContent).not.toContain("Needs correction")
    );

    expect(within(dialog).getByRole("heading", { name: "Mary" })).toBeTruthy();
    fireEvent.click(within(dialog).getByRole("button", { name: "Edit note or details" }));
    fireEvent.change(within(dialog).getByLabelText("Evidence date"), {
      target: { value: "2026-05-31" },
    });
    await waitFor(() =>
      expect(queueRows(dialog)[0].textContent).toContain("Needs correction")
    );
  });

  it("marks an unresolved draft and opens its required correction controls", async () => {
    renderFeed();
    await finishDraftHydration();
    await capture("@Stacy completed the task independently.");
    fireEvent.click(screen.getByRole("button", { name: "Review" }));

    expect(
      await screen.findByRole("heading", { name: "Needs correction" })
    ).toBeTruthy();
    expect(screen.getByText(/Resolve @Stacy/i)).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Approve and save" })).toBeNull();
  });

  it("discards the old row projection after a successful source reprocess", async () => {
    renderFeed();
    await finishDraftHydration();
    await capture("@Mary used a reading strategy independently #reading");

    const dialog = await openQueueFromToast();
    const row = queueRows(dialog)[0];
    fireEvent.click(
      within(dialog).getByRole("button", { name: "Edit note or details" })
    );
    fireEvent.change(within(dialog).getByLabelText("Evidence note"), {
      target: { value: "Old reviewed projection" },
    });
    fireEvent.click(
      within(dialog).getByRole("button", { name: "Show prepared record" })
    );
    expect(row.textContent).toContain("Old reviewed projection");

    fireEvent.click(
      within(dialog).getByRole("button", { name: "Edit original capture" })
    );
    fireEvent.change(within(dialog).getByLabelText("Original capture"), {
      target: { value: "@Mary explained progress clearly #progress" },
    });
    fireEvent.click(
      within(dialog).getByRole("button", { name: "Save original capture" })
    );

    await waitFor(() => {
      expect(
        (within(dialog).getByLabelText("Evidence note") as HTMLTextAreaElement)
          .value
      ).toContain("explained progress clearly #progress");
    });
    fireEvent.click(
      within(dialog).getByRole("button", { name: "Show prepared record" })
    );
    await waitFor(() => {
      expect(row.textContent).not.toContain("Old reviewed projection");
      expect(row.textContent).toContain("explained progress clearly #progress");
    });
  });

  it.each([
    ["zero-student", "This edit has no student mention.", "Mention one student"],
    [
      "multi-student",
      "@Mary @Jeff discussed the same task.",
      "Choose one student",
    ],
  ] as const)(
    "keeps a %s original-edit failure inside its draft review",
    async (_caseName, editedText, errorText) => {
      renderFeed();
      await finishDraftHydration();
      await capture("@Mary used a reading strategy independently #reading");

      const dialog = await openQueueFromToast();
      fireEvent.click(
        within(dialog).getByRole("button", { name: "Edit original capture" })
      );
      const sourceNote = within(dialog).getByLabelText(
        "Original capture"
      ) as HTMLTextAreaElement;
      fireEvent.change(sourceNote, { target: { value: editedText } });
      fireEvent.click(
        within(dialog).getByRole("button", { name: "Save original capture" })
      );

      const alert = await within(dialog).findByRole("alert");
      expect(alert.textContent).toContain(errorText);
      expect(document.activeElement).toBe(alert);
      expect(sourceNote.value).toBe(editedText);
      expect(sourceNote.getAttribute("aria-describedby")).toBe(alert.id);
      expect(
        Array.from(document.querySelectorAll<HTMLElement>('p[role="alert"]')).some(
          (candidate) => !dialog.contains(candidate)
        )
      ).toBe(false);
    }
  );

  it("does not carry an original-edit error into another queued draft", async () => {
    renderFeed();
    await finishDraftHydration();
    await capture("@Mary used a reading strategy independently #reading");
    await capture("@Mary explained the next step clearly #reading");

    const dialog = await openQueueFromToast();
    fireEvent.click(
      within(dialog).getByRole("button", { name: "Edit original capture" })
    );
    fireEvent.change(within(dialog).getByLabelText("Original capture"), {
      target: { value: "No student mention here." },
    });
    fireEvent.click(
      within(dialog).getByRole("button", { name: "Save original capture" })
    );
    await within(dialog).findByRole("alert");

    fireEvent.click(queueRows(dialog)[1]);
    await waitFor(() =>
      expect(queueRows(dialog)[1].getAttribute("aria-expanded")).toBe("true")
    );
    const activeReview = document.getElementById(
      queueRows(dialog)[1].getAttribute("aria-controls") ?? ""
    );
    expect(activeReview).not.toBeNull();
    expect(within(activeReview as HTMLElement).queryByRole("alert")).toBeNull();
  });

  it("returns focus to the composer after deleting the sole draft", async () => {
    renderFeed();
    await finishDraftHydration();
    await capture("@Mary used a reading strategy independently #reading");

    const dialog = await openQueueFromToast();
    fireEvent.click(
      within(dialog).getByRole("button", { name: "Delete draft" })
    );
    fireEvent.click(
      within(dialog).getByRole("button", { name: "Delete this draft" })
    );

    await waitFor(() =>
      expect(screen.queryByRole("dialog", { name: "Drafts to review" })).toBeNull()
    );
    await waitFor(() =>
      expect(document.activeElement).toBe(screen.getByLabelText("What happened?"))
    );
  });

  it("focuses the next surviving row after deleting an active draft", async () => {
    renderFeed();
    await finishDraftHydration();
    await capture("@Mary first queued note #first");
    await capture("@Mary middle queued note #middle");
    await capture("@Mary last queued note #last");

    fireEvent.click(screen.getByRole("button", { name: "Drafts to review, 3" }));
    const dialog = screen.getByRole("dialog", { name: "Drafts to review" });
    const rows = queueRows(dialog);
    fireEvent.click(rows[1]);
    await waitFor(() =>
      expect(queueRows(dialog)[1].getAttribute("aria-expanded")).toBe("true")
    );
    fireEvent.click(
      within(dialog).getByRole("button", { name: "Delete draft" })
    );
    fireEvent.click(
      within(dialog).getByRole("button", { name: "Delete this draft" })
    );

    await waitFor(() => {
      expect(document.activeElement).toBe(within(dialog).getByRole("region", { name: "Review Mary" }));
      expect(document.activeElement?.textContent).toContain("first queued note");
    });
    expect(queueRows(dialog)[1].getAttribute("aria-expanded")).toBe("true");
  });

  it("advances after approval without approving the next draft", async () => {
    renderFeed();
    await finishDraftHydration();
    await capture("@Mary used a reading strategy independently.");
    await capture("@Mary explained equivalent fractions.");
    const dialog = await openQueueFromToast();
    fireEvent.click(within(dialog).getByRole("button", { name: "Approve and save" }));
    expect(await within(dialog).findByText("Saved to Mary's trace.")).toBeTruthy();
    expect(within(dialog).getByRole("link", { name: "Open trace" })).toBeTruthy();
    const nextRecord = within(dialog).getByRole("region", { name: "Review Mary" });
    expect(within(nextRecord).getByText("used a reading strategy independently.")).toBeTruthy();
    expect(within(nextRecord).getByRole("button", { name: "Approve and save" })).toBeTruthy();
    expect(mocks.saveValidatedEvidence).toHaveBeenCalledTimes(1);
    expect(document.activeElement).toBe(nextRecord);
  });

  it("reuses the draft ID when a save response is lost, even after a refresh", async () => {
    mocks.saveValidatedEvidence.mockRejectedValue(new TypeError("Failed to fetch"));
    const submittedDraftIds = () =>
      mocks.saveValidatedEvidence.mock.calls.map(
        ([formData]) =>
          JSON.parse((formData as FormData).get("evidence") as string)
            .sourceDraftId
      );
    const { unmount } = renderFeed();
    await finishDraftHydration();
    await capture("@Mary used a reading strategy independently.");
    const { id: draftId } = JSON.parse(
      window.sessionStorage.getItem(SESSION_DRAFT_STORAGE_KEY) as string
    ).drafts[0];

    let dialog = await openQueueFromToast();
    fireEvent.click(within(dialog).getByRole("button", { name: "Approve and save" }));
    expect((await within(dialog).findByRole("alert")).textContent).toMatch(
      /couldn’t confirm this was saved.*won’t be saved twice/i
    );
    fireEvent.click(within(dialog).getByRole("button", { name: "Approve and save" }));
    await waitFor(() => expect(submittedDraftIds()).toHaveLength(2));
    unmount();

    mocks.saveValidatedEvidence.mockResolvedValue({
      success: true,
      evidenceId: "evidence_1",
      isFirstWorkspaceEvidence: false,
    });
    renderFeed();
    await finishDraftHydration();
    fireEvent.click(screen.getByRole("button", { name: "Drafts to review, 1" }));
    dialog = screen.getByRole("dialog", { name: "Drafts to review" });
    fireEvent.click(within(dialog).getByRole("button", { name: "Approve and save" }));

    expect(await screen.findByText("Saved to Mary's trace.")).toBeTruthy();
    expect(submittedDraftIds()).toEqual([draftId, draftId, draftId]);
    expect(window.sessionStorage.getItem(SESSION_DRAFT_STORAGE_KEY)).toBeNull();
  });

  it("keeps an edited draft and shows the record its first attempt saved", async () => {
    mocks.saveValidatedEvidence.mockResolvedValue({
      success: false,
      alreadySaved: true,
      error: "An earlier version of this draft is already saved.",
    });
    mocks.queryEvidenceFeed.mockResolvedValue(feedResult([savedRecord]));
    renderFeed();
    await finishDraftHydration();
    await capture("@Mary used a reading strategy independently.");
    const dialog = await openQueueFromToast();

    fireEvent.click(within(dialog).getByRole("button", { name: "Approve and save" }));

    expect((await within(dialog).findByRole("alert")).textContent).toBe(
      "An earlier version of this draft is already saved."
    );
    expect(within(dialog).getByRole("button", { name: "Approve and save" })).toBeTruthy();
    expect(screen.queryByText("Saved to Mary's trace.")).toBeNull();
    expect(await screen.findByText(savedRecord.evidenceNote)).toBeTruthy();
    expect(window.sessionStorage.getItem(SESSION_DRAFT_STORAGE_KEY)).not.toBeNull();
  });

  it("confirms before removing the last photo-only draft and returns focus to capture", async () => {
    const capturedAt = Date.now();
    const photo = {
      blob: new Blob([new Uint8Array([1])], { type: "image/webp" }),
      contentType: "image/webp" as const,
      byteSize: 1,
      width: 100,
      height: 80,
    };
    photoMocks.loadPhotoDraft.mockResolvedValue(photo);
    Object.defineProperty(URL, "createObjectURL", {
      configurable: true,
      value: vi.fn(() => "blob:photo-preview"),
    });
    Object.defineProperty(URL, "revokeObjectURL", {
      configurable: true,
      value: vi.fn(),
    });
    window.sessionStorage.setItem(
      SESSION_DRAFT_STORAGE_KEY,
      JSON.stringify({
        version: 2,
        workspaceId: "workspace_test",
        expiresAt: capturedAt + 60_000,
        drafts: [
          {
            id: "photo_only_draft",
            rawNote: "",
            capturedAt,
            hasPhoto: true,
          },
        ],
      })
    );
    renderFeed();
    await finishDraftHydration();

    fireEvent.click(
      screen.getByRole("button", { name: "Drafts to review, 1" })
    );
    const dialog = screen.getByRole("dialog", { name: "Drafts to review" });
    fireEvent.click(queueRows(dialog)[0]);
    await waitFor(() =>
      expect(queueRows(dialog)[0].getAttribute("aria-expanded")).toBe("true")
    );
    fireEvent.click(
      within(dialog).getByRole("button", { name: "Remove photo" })
    );

    expect(within(dialog).getByRole("alertdialog", { name: "Confirm draft deletion" })).toBeTruthy();
    expect(photoMocks.removePhotoDraft).not.toHaveBeenCalled();
    fireEvent.click(within(dialog).getByRole("button", { name: "Delete this draft" }));
    await waitFor(() =>
      expect(screen.queryByRole("dialog", { name: "Drafts to review" })).toBeNull()
    );
    await waitFor(() =>
      expect(document.activeElement).toBe(screen.getByLabelText("What happened?"))
    );
  });

  it("recovers focus to the composer when passive expiry removes the focused final review", async () => {
    renderFeed();
    await finishDraftHydration();
    await capture("@Mary used a reading strategy independently #reading");

    fireEvent.click(screen.getByRole("button", { name: "Drafts to review, 1" }));
    const dialog = screen.getByRole("dialog", { name: "Drafts to review" });
    fireEvent.click(queueRows(dialog)[0]);
    const approveButton = await within(dialog).findByRole("button", {
      name: "Approve and save",
    });
    approveButton.focus();

    const tomorrow = nextLocalMidnight(Date.now()) + 1_000;
    vi.spyOn(Date, "now").mockReturnValue(tomorrow);
    fireEvent(window, new Event("focus"));

    await waitFor(() =>
      expect(document.activeElement).toBe(screen.getByLabelText("What happened?"))
    );
  });

  it("does not steal focus when passive expiry removes a draft while focus is elsewhere", async () => {
    renderFeed();
    await finishDraftHydration();
    await capture("@Mary used a reading strategy independently #reading");

    fireEvent.click(screen.getByRole("button", { name: "Drafts to review, 1" }));
    const composer = screen.getByLabelText("What happened?");
    composer.focus();

    const tomorrow = nextLocalMidnight(Date.now()) + 1_000;
    vi.spyOn(Date, "now").mockReturnValue(tomorrow);
    fireEvent(window, new Event("focus"));

    await waitFor(() =>
      expect(screen.queryByRole("dialog", { name: "Drafts to review" })).toBeNull()
    );
    expect(document.activeElement).toBe(composer);
  });

  it("does not steal focus from the navigation dialog during passive expiry", async () => {
    renderFeed();
    render(
      <AppShellDrawer
        pathname="/app/feed"
        isSigningOut={false}
        onSignOut={vi.fn()}
      />
    );
    await finishDraftHydration();
    await capture("@Mary used a reading strategy independently #reading");

    fireEvent.click(screen.getByRole("button", { name: "Open navigation menu" }));
    const navigationDialog = screen.getByRole("dialog", {
      name: "Navigation",
    });
    const closeNavigationButton = within(navigationDialog).getByRole("button", {
      name: "Close navigation menu",
    });
    closeNavigationButton.focus();

    const tomorrow = nextLocalMidnight(Date.now()) + 1_000;
    vi.spyOn(Date, "now").mockReturnValue(tomorrow);
    fireEvent(window, new Event("focus"));

    await waitFor(() =>
      expect(screen.queryByRole("button", { name: /Drafts to review/ })).toBeNull()
    );
    expect(document.activeElement).toBe(closeNavigationButton);
    expect(document.activeElement).not.toBe(screen.getByLabelText("What happened?"));
  });

  it("reports a save, refreshes the active search and page, and restores composer focus", async () => {
    const savedUpdate = {
      ...savedRecord,
      evidenceNote: "Teacher-approved note, exactly as reviewed.",
    };
    renderFeed([savedRecord]);
    mocks.queryEvidenceFeed
      .mockResolvedValueOnce(feedResult([savedRecord], { totalMatches: 21, hasOlder: true }))
      .mockResolvedValueOnce(feedResult([savedRecord], { page: 2, totalMatches: 21, hasNewer: true }))
      .mockResolvedValueOnce(feedResult([savedUpdate], { page: 2, totalMatches: 22, hasNewer: true }));
    submitSearch("reading");
    fireEvent.click((await screen.findAllByRole("button", { name: "Older evidence, page 2" }))[0]);
    await screen.findAllByText("Page 2");

    await finishDraftHydration();
    await capture("@Mary used a reading strategy independently #reading");
    const dialog = await openQueueFromToast();
    fireEvent.click(
      within(dialog).getByRole("button", { name: "Edit note or details" })
    );
    fireEvent.change(within(dialog).getByLabelText("Evidence note"), {
      target: { value: "Teacher-approved note, exactly as reviewed." },
    });
    fireEvent.change(within(dialog).getByLabelText("Tags"), {
      target: { value: "#math, follow-up" },
    });
    fireEvent.click(
      within(dialog).getByRole("button", { name: "Show prepared record" })
    );
    fireEvent.click(
      await screen.findByRole("button", { name: "Approve and save" })
    );

    expect(await screen.findByText("Saved to Mary's trace.")).toBeTruthy();
    expect(screen.queryByRole("button", { name: /Drafts to review/ })).toBeNull();
    expect(screen.getByLabelText(/Saved evidence for Mary/)).toBeTruthy();
    expect(
      screen.getByRole("link", { name: "Open trace" }).getAttribute("href")
    ).toBe("/app/students/student_mary");

    const saveInput = JSON.parse(
      (mocks.saveValidatedEvidence.mock.calls[0][0] as FormData).get(
        "evidence"
      ) as string
    );
    expect(saveInput).toMatchObject({
      evidenceNote: "Teacher-approved note, exactly as reviewed.",
      tags: ["math", "follow-up"],
    });
    expect(saveInput).not.toHaveProperty("rawNote");
    expect(mocks.refresh).toHaveBeenCalledTimes(1);
    expect(mocks.queryEvidenceFeed).toHaveBeenNthCalledWith(3, {
      page: 2,
      query: "reading",
    });
    expect(await screen.findByText(savedUpdate.evidenceNote)).toBeTruthy();

    await waitFor(() =>
      expect(document.activeElement).toBe(screen.getByLabelText("What happened?"))
    );
  });

  it("restores focus to the queue trigger when Escape closes it", async () => {
    renderFeed();
    await finishDraftHydration();
    await capture("@Mary explained the next step #reading");
    const trigger = screen.getByRole("button", { name: "Drafts to review, 1" });
    fireEvent.click(trigger);
    fireEvent.keyDown(document.activeElement ?? document.body, { key: "Escape" });

    expect(screen.queryByRole("dialog", { name: "Drafts to review" })).toBeNull();
    expect(document.activeElement).toBe(trigger);
  });

  it("searches on submit, updates results, and announces them without changing the URL", async () => {
    window.history.replaceState(null, "", "/app/feed?student=student_mary");
    renderFeed([savedRecord]);
    mocks.queryEvidenceFeed.mockResolvedValueOnce(feedResult([fractionsRecord]));

    const search = screen.getByRole("searchbox", { name: "Search all saved evidence" });
    fireEvent.change(search, { target: { value: "  fractions  " } });
    expect(mocks.queryEvidenceFeed).not.toHaveBeenCalled();
    expect(screen.getByText(savedRecord.evidenceNote)).toBeTruthy();

    fireEvent.click(screen.getByRole("button", { name: "Search" }));

    expect(mocks.queryEvidenceFeed).toHaveBeenCalledExactlyOnceWith({
      page: 1,
      query: "fractions",
    });
    expect(await screen.findByText(fractionsRecord.evidenceNote)).toBeTruthy();
    expect(screen.queryByText(savedRecord.evidenceNote)).toBeNull();
    expect(screen.getByText(/^1 matching observation.*Newest first$/)).toBeTruthy();
    expectResultsAnnouncement("1 matching observation. Page 1.");
    expect(mocks.push).not.toHaveBeenCalled();
    expect(window.location.search).toBe("?student=student_mary");
  });

  it("distinguishes an empty feed from no matches and clears the applied search", async () => {
    renderFeed();
    expect(screen.getByRole("heading", { name: "No saved evidence yet" })).toBeTruthy();

    submitSearch("fractions");
    expect(await screen.findByRole("heading", { name: "No saved evidence matches" })).toBeTruthy();
    expectResultsAnnouncement("0 matching observations. Page 1.");

    fireEvent.click(screen.getByRole("button", { name: "Clear search" }));

    expect(mocks.queryEvidenceFeed).toHaveBeenNthCalledWith(2, { page: 1, query: "" });
    expect(await screen.findByRole("heading", { name: "No saved evidence yet" })).toBeTruthy();
    expect(screen.getByRole("searchbox")).toHaveProperty("value", "");
    expectResultsAnnouncement("0 saved observations. Page 1.");
    expect(mocks.push).not.toHaveBeenCalled();
    expect(window.location.search).toBe("");
  });

  it("paginates from both controls using the applied search and announces the new page", async () => {
    const firstPage = feedResult([fractionsRecord], { totalMatches: 21, hasOlder: true });
    const secondPage = feedResult([fractionsRecord], { page: 2, totalMatches: 21, hasNewer: true });
    mocks.queryEvidenceFeed
      .mockResolvedValueOnce(firstPage)
      .mockResolvedValueOnce(secondPage)
      .mockResolvedValueOnce(firstPage);
    renderFeed();
    submitSearch("fractions");

    const headingPager = await screen.findByRole("navigation", {
      name: "Evidence pages by results heading",
    });
    fireEvent.change(screen.getByRole("searchbox"), { target: { value: "draft edit" } });
    fireEvent.click(within(headingPager).getByRole("button", { name: "Older evidence, page 2" }));

    await screen.findAllByText("Page 2");
    expect(mocks.queryEvidenceFeed).toHaveBeenNthCalledWith(2, { page: 2, query: "fractions" });
    expectResultsAnnouncement("21 matching observations. Page 2.");

    const footerPager = screen.getByRole("navigation", {
      name: "Evidence pages after results",
    });
    fireEvent.click(within(footerPager).getByRole("button", { name: "Newer evidence, page 1" }));

    await screen.findAllByText("Page 1");
    expect(mocks.queryEvidenceFeed).toHaveBeenNthCalledWith(3, { page: 1, query: "fractions" });
    expectResultsAnnouncement("21 matching observations. Page 1.");
    expect(screen.getByRole("searchbox")).toHaveProperty("value", "draft edit");
    expect(mocks.push).not.toHaveBeenCalled();
    expect(window.location.search).toBe("");
  });

  it.each([true, false])(
    "hides a deleted result while refreshing the active page (refresh succeeds: %s)",
    async (refreshSucceeds) => {
      const firstPage = feedResult([fractionsRecord], { totalMatches: 21, hasOlder: true });
      const secondPage = feedResult([savedRecord], { page: 2, totalMatches: 21, hasNewer: true });
      const refresh = Promise.withResolvers<QueryEvidenceFeedActionResult>();
      mocks.queryEvidenceFeed
        .mockResolvedValueOnce(firstPage)
        .mockResolvedValueOnce(secondPage)
        .mockReturnValueOnce(refresh.promise);
      renderFeed();
      submitSearch("reading");
      fireEvent.click((await screen.findAllByRole("button", { name: "Older evidence, page 2" }))[0]);
      await screen.findAllByText("Page 2");
      expect(screen.getByText(savedRecord.evidenceNote)).toBeTruthy();

      deleteSavedEvidence();

      await waitFor(() => expect(screen.queryByText(savedRecord.evidenceNote)).toBeNull());
      expect(mocks.deleteEvidence).toHaveBeenCalledWith({ evidenceId: savedRecord.id });
      expect(mocks.queryEvidenceFeed).toHaveBeenNthCalledWith(3, { page: 2, query: "reading" });
      expect(mocks.refresh).toHaveBeenCalledTimes(1);

      await act(async () => {
        refresh.resolve(
          refreshSucceeds
            ? feedResult([fractionsRecord], { totalMatches: 20 })
            : { success: false, error: "We could not load saved evidence. Try again." }
        );
      });

      expect(screen.queryByText(savedRecord.evidenceNote)).toBeNull();
      expect(screen.getByRole("searchbox")).toHaveProperty("value", "reading");
      if (refreshSucceeds) {
        expect(screen.queryByText("Page 2")).toBeNull();
        expect(screen.getByText(/20 matching observations/)).toBeTruthy();
        expect(screen.getByText(fractionsRecord.evidenceNote)).toBeTruthy();
      } else {
        expect(screen.getByRole("alert").textContent).toBe("We could not load saved evidence. Try again.");
        expect(screen.getAllByText("Page 2")).toHaveLength(2);
      }
    }
  );

  it("keeps the applied search and page when refreshed route props arrive", async () => {
    const view = renderFeed([savedRecord]);
    mocks.queryEvidenceFeed
      .mockResolvedValueOnce(feedResult([fractionsRecord], { totalMatches: 21, hasOlder: true }))
      .mockResolvedValueOnce(feedResult([fractionsRecord], { page: 2, totalMatches: 21, hasNewer: true }));
    submitSearch("fractions");
    fireEvent.click((await screen.findAllByRole("button", { name: "Older evidence, page 2" }))[0]);
    await screen.findAllByText("Page 2");

    view.rerender(feedElement(feedResult([savedRecord]).feed));

    expect(screen.getByRole("searchbox")).toHaveProperty("value", "fractions");
    expect(screen.getAllByText("Page 2")).toHaveLength(2);
    expect(screen.getByText(fractionsRecord.evidenceNote)).toBeTruthy();
    expect(screen.queryByText(savedRecord.evidenceNote)).toBeNull();
  });

  it("keeps a pending search when a delete commits and ignores the pre-delete result", async () => {
    const deletion = Promise.withResolvers<{ success: true }>();
    const search = Promise.withResolvers<QueryEvidenceFeedActionResult>();
    const refreshedSearch = Promise.withResolvers<QueryEvidenceFeedActionResult>();
    mocks.deleteEvidence.mockReturnValueOnce(deletion.promise);
    mocks.queryEvidenceFeed
      .mockReturnValueOnce(search.promise)
      .mockReturnValueOnce(refreshedSearch.promise);
    renderFeed([savedRecord]);

    deleteSavedEvidence();
    submitSearch("fractions");

    await act(async () => {
      deletion.resolve({ success: true });
    });
    expect(mocks.queryEvidenceFeed).toHaveBeenNthCalledWith(2, {
      page: 1,
      query: "fractions",
    });
    expect(screen.queryByText(savedRecord.evidenceNote)).toBeNull();

    await act(async () => {
      search.resolve(feedResult([savedRecord]));
    });
    expect(screen.queryByText(savedRecord.evidenceNote)).toBeNull();
    expect(screen.getByRole("button", { name: "Searching…" })).toHaveProperty(
      "disabled",
      true
    );

    const composer = screen.getByLabelText("What happened?");
    composer.focus();
    await act(async () => {
      refreshedSearch.resolve(feedResult([fractionsRecord]));
    });
    expect(screen.getByText(fractionsRecord.evidenceNote)).toBeTruthy();
    expect(screen.getByRole("status").textContent).toBe(
      "1 matching observation. Page 1."
    );
    expect(document.activeElement).toBe(composer);
  });

  it.each(["failure result", "rejected promise"])(
    "preserves results and the applied query on a %s",
    async (failureMode) => {
      const appliedFeed = feedResult([fractionsRecord], { totalMatches: 21, hasOlder: true });
      const error = "We could not load saved evidence. Try again.";
      renderFeed([savedRecord]);
      mocks.queryEvidenceFeed.mockResolvedValueOnce(appliedFeed);
      submitSearch("fractions");
      await screen.findByText(fractionsRecord.evidenceNote);

      if (failureMode === "failure result") {
        mocks.queryEvidenceFeed.mockResolvedValueOnce({ success: false, error });
      } else {
        mocks.queryEvidenceFeed.mockRejectedValueOnce(new Error("Unexpected failure"));
      }
      submitSearch("reading");

      expect((await screen.findByRole("alert")).textContent).toBe(error);
      expect(screen.getByText(fractionsRecord.evidenceNote)).toBeTruthy();
      expect(screen.getByText(/21 matching observations/)).toBeTruthy();

      mocks.queryEvidenceFeed.mockResolvedValueOnce(
        feedResult([fractionsRecord], { page: 2, totalMatches: 21, hasNewer: true })
      );
      fireEvent.click(screen.getAllByRole("button", { name: "Older evidence, page 2" })[0]);
      expect(mocks.queryEvidenceFeed).toHaveBeenNthCalledWith(3, { page: 2, query: "fractions" });
      await screen.findAllByText("Page 2");
      expect(screen.queryByRole("alert")).toBeNull();
    }
  );

  it("ignores an older page response that arrives after a newer search", async () => {
    const older = Promise.withResolvers<QueryEvidenceFeedActionResult>();
    mocks.queryEvidenceFeed
      .mockReturnValueOnce(older.promise)
      .mockResolvedValueOnce(feedResult([fractionsRecord]));
    render(feedElement(feedResult([savedRecord], { totalMatches: 21, hasOlder: true }).feed));

    fireEvent.click(screen.getAllByRole("button", { name: "Older evidence, page 2" })[0]);
    submitSearch("fractions");
    await screen.findByText(fractionsRecord.evidenceNote);

    await act(async () => {
      older.resolve(feedResult([savedRecord], { page: 2, totalMatches: 21, hasNewer: true }));
    });

    expect(screen.queryByText(savedRecord.evidenceNote)).toBeNull();
    expect(screen.queryByText("Page 2")).toBeNull();
    expectResultsAnnouncement("1 matching observation. Page 1.");
  });
});
