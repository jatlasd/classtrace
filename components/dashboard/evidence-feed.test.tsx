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
/** The page's store, which the app shell opens and keeps in step. */
const page = vi.hoisted(() => ({ store: null as DraftStore | null }));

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
vi.mock("@/lib/drafts/page-draft-store", () => ({
  getPageDraftStore: () => page.store,
}));

import { EvidenceFeed } from "@/components/dashboard/evidence-feed";
import { AppShellDrawer } from "@/components/dashboard/app-shell-drawer";
import { DraftStore } from "@/lib/drafts/draft-store";
import {
  createBrowserStorage,
  createDraftServer,
} from "@/lib/drafts/draft-sync-test-helper";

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
  hasPhoto: false,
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

let server: ReturnType<typeof createDraftServer>;
let storage: ReturnType<typeof createBrowserStorage>;
let device: ReturnType<typeof server.connect>;

/** Opens or reloads the page on the same device. */
function openPage(): void {
  device = server.connect();
  page.store = new DraftStore(device.openVault, storage.openPage);
}

beforeEach(() => {
  vi.clearAllMocks();
  server = createDraftServer({ latencyMs: 0 });
  storage = createBrowserStorage();
  openPage();
  window.history.replaceState(null, "", "/app/feed");
  mocks.saveValidatedEvidence.mockResolvedValue({
    success: true,
    evidenceId: "evidence_1",
    isFirstWorkspaceEvidence: false,
  });
  mocks.deleteEvidence.mockResolvedValue({ success: true });
  mocks.queryEvidenceFeed.mockReset().mockResolvedValue(feedResult());
  Object.defineProperty(HTMLElement.prototype, "scrollIntoView", {
    configurable: true,
    value: vi.fn(),
  });
});

afterEach(async () => {
  vi.restoreAllMocks();
  cleanup();
  await page.store?.close();
});

describe("EvidenceFeed capture review", () => {
  function feedElement(
    initialFeed = feedResult().feed,
    rosterStudents = roster
  ) {
    return (
      <EvidenceFeed
        workspaceId="workspace_test"
        workspaceCreatedAt="2026-06-01T12:00:00.000Z"
        rosterStudents={rosterStudents}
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

  async function syncDrafts() {
    await act(async () => {
      await page.store?.refresh();
      await page.store?.flush(1_000);
    });
  }

  /** Seven days pass, so the server no longer has any drafts. */
  async function expireDrafts() {
    await syncDrafts();
    server.rows.clear();
    await syncDrafts();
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

  function editNote(dialog: HTMLElement, value: string) {
    fireEvent.click(within(dialog).getByRole("button", { name: "Edit note" }));
    fireEvent.change(
      within(dialog).getByRole("textbox", { name: "Evidence note" }),
      { target: { value } }
    );
    fireEvent.click(within(dialog).getByRole("button", { name: "Save" }));
  }

  function correct(
    dialog: HTMLElement,
    field: string,
    label: string,
    value: string
  ) {
    fireEvent.click(
      within(dialog).getByRole("button", {
        name: new RegExp(`^(Add|Change) ${field}`),
      })
    );
    fireEvent.change(within(dialog).getByRole("textbox", { name: label }), {
      target: { value },
    });
    fireEvent.click(within(dialog).getByRole("button", { name: "Save" }));
  }

  it("adds a capture to the counted review queue without opening a large panel", async () => {
    renderFeed();
    await syncDrafts();

    await capture("@Mary used a reading strategy independently #reading");

    expect(await screen.findByText("Draft added for Mary.")).toBeTruthy();
    expect(
      screen.getByRole("button", { name: "Drafts to review, 1" })
    ).toBeTruthy();
    expect(screen.queryByRole("heading", { name: "Filed as" })).toBeNull();
    expect(
      screen.getByRole("button", { name: /used a reading strategy/ }).textContent
    ).toContain("#reading");

    fireEvent.click(screen.getByRole("button", { name: "Review" }));
    const dialog = screen.getByRole("dialog", { name: "Drafts to review" });
    expect(within(dialog).getByRole("heading", { name: "Filed as" })).toBeTruthy();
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
    await syncDrafts();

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
      within(dialog).getAllByRole("heading", { name: "Filed as" })
    ).toHaveLength(1);
    fireEvent.click(rows[1]);
    expect(
      within(dialog).getAllByRole("heading", { name: "Filed as" })
    ).toHaveLength(1);
  });

  it("never syncs an edit until Save, and abandons it on close or row switch", async () => {
    renderFeed();
    await syncDrafts();
    await capture("@Mary explained fractions.");
    await capture("@Mary read aloud.");
    const dialog = await openQueueFromToast();
    await syncDrafts();
    const saved = server.saves.mock.calls.length;
    const original = page.store!.getSnapshot().drafts[0].content.evidenceNote;
    fireEvent.click(within(dialog).getByRole("button", { name: "Edit note" }));
    fireEvent.change(within(dialog).getByRole("textbox", { name: "Evidence note" }), {
      target: { value: "Uncommitted correction." },
    });
    fireEvent.keyDown(dialog, { key: "Enter", ctrlKey: true });
    expect(mocks.saveValidatedEvidence).not.toHaveBeenCalled();
    await syncDrafts();
    expect(server.saves).toHaveBeenCalledTimes(saved);
    expect(storage.unsynced.size).toBe(0);
    fireEvent.click(queueRows(dialog)[1]);
    fireEvent.click(queueRows(dialog)[0]);
    expect(within(dialog).queryByText("Uncommitted correction.")).toBeNull();
    fireEvent.change(within(dialog).getByRole("combobox", { name: "Evidence type" }), {
      target: { value: "Progress monitoring" },
    });
    fireEvent.click(within(dialog).getByRole("button", { name: "Cancel" }));
    expect(within(dialog).getByRole("combobox", { name: "Evidence type" })).not.toHaveProperty("value", "Progress monitoring");
    fireEvent.click(within(dialog).getByRole("button", { name: "Edit note" }));
    fireEvent.change(within(dialog).getByRole("textbox", { name: "Evidence note" }), {
      target: { value: "Uncommitted correction." },
    });
    fireEvent.click(within(dialog).getByRole("button", { name: /Close/ }));
    fireEvent.click(screen.getByRole("button", { name: "Drafts to review, 2" }));
    expect(within(dialog).queryByRole("textbox", { name: "Evidence note" })).toBeNull();
    expect(page.store!.getSnapshot().drafts[0].content.evidenceNote).toBe(original);
    editNote(dialog, "Committed correction.");
    await syncDrafts();
    expect(page.store!.getSnapshot().drafts[0].content.evidenceNote).toBe("Committed correction.");
    expect(server.saves).toHaveBeenCalledTimes(saved + 1);
  });

  it("keeps the compact row synchronized with reviewed fields across row switches", async () => {
    renderFeed();
    await syncDrafts();
    await capture("@Mary used a reading strategy independently #reading");
    await capture("@Mary explained the next step clearly #reading");

    const dialog = await openQueueFromToast();
    editNote(dialog, "Mary reviewed the strategy carefully.");
    correct(dialog, "topic", "Topic", "fractions");
    correct(dialog, "tags", "Tags", "#math, review");
    fireEvent.change(within(dialog).getByRole("combobox", { name: "Evidence type" }), {
      target: { value: "Progress monitoring" },
    });

    fireEvent.click(within(dialog).getByRole("button", { name: "Save changes" }));
    expect(queueRows(dialog)[0].textContent).toContain(
      "Mary reviewed the strategy carefully."
    );
    expect(
      screen.getByRole("button", { name: /Mary reviewed.*Progress monitoring/ })
        .textContent
    ).toContain("Progress monitoring · fractions");

    fireEvent.click(queueRows(dialog)[1]);
    expect(queueRows(dialog)[1].getAttribute("aria-expanded")).toBe("true");
    fireEvent.click(queueRows(dialog)[0]);

    expect(
      within(dialog).getByRole("combobox", { name: "Evidence type" })
    ).toHaveProperty("value", "Progress monitoring");
    expect(
      within(dialog).getByRole("button", { name: /^Change topic: fractions/ })
    ).toBeTruthy();
    expect(
      within(dialog).getByRole("button", { name: /^Change tags: #math, #review/ })
    ).toBeTruthy();
  });

  it("names what a queued draft still needs and clears it once settled", async () => {
    renderFeed();
    await syncDrafts();
    await capture("@Stacy completed the task independently.");

    const dialog = await openQueueFromToast();
    expect(queueRows(dialog)[0].textContent).toContain("Needs a student");
    expect(
      within(dialog).queryByRole("button", { name: "Approve and save" })
    ).toBeNull();

    const rosterSearch = within(dialog).getByRole("combobox", {
      name: "Find on your roster",
    });
    fireEvent.change(rosterSearch, { target: { value: "Mary" } });
    fireEvent.keyDown(rosterSearch, { key: "Enter" });

    fireEvent.click(within(dialog).getByRole("button", { name: "Save changes" }));
    expect(queueRows(dialog)[0].textContent).not.toContain("Needs");
    expect(within(dialog).getByRole("heading", { name: "Mary" })).toBeTruthy();
    fireEvent.change(within(dialog).getByLabelText("Evidence date"), {
      target: { value: "2026-05-31" },
    });
    fireEvent.click(within(dialog).getByRole("button", { name: "Save changes" }));
    expect(queueRows(dialog)[0].textContent).toContain("Needs a date");
  });

  it("never saves to the original student while a student change is open", async () => {
    render(
      feedElement(undefined, [
        ...roster,
        {
          id: "student_jeff",
          displayName: "Jeff",
          mentionHandle: "jeff",
          classGroupName: "Reading",
        },
      ])
    );
    await syncDrafts();
    await capture("@Mary explained the next step clearly #reading");
    await capture("@Mary used a reading strategy independently #reading");
    const dialog = await openQueueFromToast();
    const search = () =>
      within(dialog).getByRole("combobox", { name: "Choose roster student" });

    fireEvent.click(within(dialog).getByRole("button", { name: "Change student" }));
    fireEvent.change(search(), { target: { value: "no one" } });
    fireEvent.keyDown(search(), { key: "Enter", ctrlKey: true });
    fireEvent.keyDown(dialog, { key: "Enter", metaKey: true });
    expect(queueRows(dialog)[0].textContent).toContain("Changing student");

    // Leaving and coming back does not quietly settle it.
    fireEvent.click(queueRows(dialog)[1]);
    fireEvent.click(queueRows(dialog)[0]);
    fireEvent.keyDown(dialog, { key: "Enter", ctrlKey: true });
    expect(
      within(dialog).queryByRole("button", { name: "Approve and save" })
    ).toBeNull();
    expect(mocks.saveValidatedEvidence).not.toHaveBeenCalled();

    fireEvent.change(search(), { target: { value: "jeff" } });
    fireEvent.keyDown(search(), { key: "Enter", ctrlKey: true });
    expect(mocks.saveValidatedEvidence).not.toHaveBeenCalled();
    fireEvent.click(within(dialog).getByRole("button", { name: "Save changes" }));
    expect(queueRows(dialog)[0].textContent).toContain("Jeff");
    expect(queueRows(dialog)[0].textContent).not.toContain("Changing");

    fireEvent.click(within(dialog).getByRole("button", { name: "Approve and save" }));
    await waitFor(() => expect(mocks.saveValidatedEvidence).toHaveBeenCalledOnce());
    const formData = mocks.saveValidatedEvidence.mock.calls[0][0] as FormData;
    expect(JSON.parse(String(formData.get("evidence")))).toMatchObject({
      rosterStudentId: "student_jeff",
      evidenceNote: "used a reading strategy independently #reading",
    });
    expect(await screen.findByText("Saved to Jeff’s trace.")).toBeTruthy();
  });

  it("returns focus to the composer after deleting the sole draft", async () => {
    renderFeed();
    await syncDrafts();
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
    await syncDrafts();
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
    await syncDrafts();
    await capture("@Mary used a reading strategy independently.");
    await capture("@Mary explained equivalent fractions.");
    const dialog = await openQueueFromToast();
    fireEvent.click(within(dialog).getByRole("button", { name: "Approve and save" }));
    expect(await within(dialog).findByText("Saved to Mary’s trace.")).toBeTruthy();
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
    await syncDrafts();
    await capture("@Mary used a reading strategy independently.");
    const [draftId] = server.rows.keys();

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
    openPage();
    renderFeed();
    await syncDrafts();
    fireEvent.click(screen.getByRole("button", { name: "Drafts to review, 1" }));
    dialog = screen.getByRole("dialog", { name: "Drafts to review" });
    fireEvent.click(within(dialog).getByRole("button", { name: "Approve and save" }));

    expect(await screen.findByText("Saved to Mary’s trace.")).toBeTruthy();
    expect(submittedDraftIds()).toEqual([draftId, draftId, draftId]);
    expect(screen.queryByRole("button", { name: /Drafts to review/ })).toBeNull();
  });

  it("shows the saved record when a draft turns out to be approved already", async () => {
    mocks.saveValidatedEvidence.mockResolvedValue({
      success: false,
      error: "This draft was already approved.",
      draft: { status: "ended", as: "approved" },
    });
    mocks.queryEvidenceFeed.mockResolvedValue(feedResult([savedRecord]));
    renderFeed();
    await syncDrafts();
    await capture("@Mary used a reading strategy independently.");
    const dialog = await openQueueFromToast();

    fireEvent.click(within(dialog).getByRole("button", { name: "Approve and save" }));

    expect(
      await within(dialog).findByRole("region", { name: "Already approved" })
    ).toBeTruthy();
    expect(
      within(dialog).queryByRole("button", { name: "Approve and save" })
    ).toBeNull();
    expect(screen.queryByText("Saved to Mary’s trace.")).toBeNull();
    expect(await screen.findByText(savedRecord.evidenceNote)).toBeTruthy();

    fireEvent.click(
      within(dialog).getByRole("button", { name: "Keep as a new draft" })
    );
    expect(
      await within(dialog).findByRole("button", { name: "Approve and save" })
    ).toBeTruthy();
    expect(screen.queryByText("Evidence saved.")).toBeNull();
  });

  it("updates an open review when another device changes it, and says so", async () => {
    renderFeed();
    await syncDrafts();
    await capture("@Mary used a reading strategy independently.");
    const dialog = await openQueueFromToast();
    await syncDrafts();

    const other = new DraftStore(
      server.connect().openVault,
      createBrowserStorage().openPage
    );
    await other.refresh();
    const [{ id }] = other.getSnapshot().drafts;
    other.change(id, { evidenceNote: "Wording from the laptop." });
    await other.flush(1_000);
    await syncDrafts();

    expect(
      within(dialog).getAllByText("Wording from the laptop.").length
    ).toBeGreaterThan(0);
    expect(within(dialog).getByText("Updated from another device.")).toBeTruthy();

    other.discard(id);
    await other.flush(1_000);
    await syncDrafts();
    expect(screen.queryByRole("dialog", { name: "Drafts to review" })).toBeNull();
    expect(
      screen.getByText("That draft was deleted on another device.")
    ).toBeTruthy();
    await other.close();
  });

  it("keeps the teacher's own version open when two devices change a draft", async () => {
    renderFeed();
    await syncDrafts();
    await capture("@Mary used a reading strategy independently.");
    const dialog = await openQueueFromToast();
    await syncDrafts();

    const other = new DraftStore(
      server.connect().openVault,
      createBrowserStorage().openPage
    );
    await other.refresh();
    const [{ id }] = other.getSnapshot().drafts;
    other.change(id, { evidenceNote: "Wording from the laptop." });
    await other.flush(1_000);
    editNote(dialog, "Wording from this phone.");
    await syncDrafts();

    expect(queueRows(dialog)).toHaveLength(2);
    expect(
      within(dialog).getByRole("button", { name: "Approve and save" })
    ).toBeTruthy();
    const active = queueRows(dialog).find(
      (row) => row.getAttribute("aria-expanded") === "true"
    );
    expect(active?.textContent).toContain("Wording from this phone.");
    expect(
      within(dialog).getByText(
        "A draft changed on two devices. Both versions were kept."
      )
    ).toBeTruthy();
    fireEvent.click(within(dialog).getByRole("button", { name: "Approve and save" }));
    await waitFor(() => expect(mocks.saveValidatedEvidence).toHaveBeenCalledOnce());
    const form = mocks.saveValidatedEvidence.mock.calls[0][0] as FormData;
    const submission = JSON.parse(String(form.get("evidence")));
    expect(submission.sourceDraftId).toBe(id);
    expect(submission.versionId).toBeTruthy();
    expect(submission.versionId).not.toBe(id);
    await other.close();
  });

  it("asks once for the draft code, while capture keeps working", async () => {
    const phone = new DraftStore(
      server.connect().openVault,
      createBrowserStorage().openPage
    );
    await phone.start();
    phone.capture({ rawNote: "@Mary read aloud", rosterStudentId: "student_mary" });
    await phone.flush(1_000);
    Object.assign(device.access, { connection: "needed", held: null });
    renderFeed();
    await syncDrafts();

    const connect = screen.getByRole("region", {
      name: "Connect this browser to your drafts",
    });
    expect(connect.textContent).toContain("1 draft from your other devices");
    expect(screen.queryByText("No drafts to review")).toBeNull();
    await capture("@Mary used a reading strategy independently.");
    expect(
      screen.getByRole("button", { name: "Drafts to review, 1" })
    ).toBeTruthy();

    const field = within(connect).getByRole("textbox", { name: "Draft code" });
    // Nothing may carry the code out of this page.
    expect(field.getAttribute("name")).toBeNull();
    expect(field.getAttribute("type")).toBe("text");
    fireEvent.change(field, { target: { value: "WRONG" } });
    fireEvent.click(within(connect).getByRole("button", { name: "Connect" }));
    expect((await within(connect).findByRole("alert")).textContent).toContain(
      "doesn’t open your drafts"
    );

    fireEvent.change(field, { target: { value: phone.code } });
    fireEvent.click(within(connect).getByRole("button", { name: "Connect" }));
    await screen.findByRole("button", { name: "Drafts to review, 2" });
    expect(connect.isConnected).toBe(false);
    await phone.close();
  });

  it("explains what starting over deletes before doing it", async () => {
    Object.assign(device.access, { connection: "needed", held: null });
    renderFeed();
    await syncDrafts();
    fireEvent.click(screen.getByRole("button", { name: "No device has the code" }));
    const toggle = screen.getByRole("button", { name: "No device has the code" });
    expect(toggle.getAttribute("aria-expanded")).toBe("true");
    const cancel = screen.getByRole("button", { name: "Cancel and close" });
    expect(document.activeElement).toBe(cancel);
    fireEvent.click(cancel);
    expect(screen.queryByRole("alertdialog")).toBeNull();
    expect(document.activeElement).toBe(toggle);
    expect(toggle.getAttribute("aria-expanded")).toBe("false");
    fireEvent.click(toggle);
    const confirmation = screen.getByRole("alertdialog");
    expect(confirmation.textContent).toContain("Saved evidence is not affected");
    fireEvent.click(
      within(confirmation).getByRole("button", { name: "Delete drafts and start over" })
    );
    await waitFor(() =>
      expect(screen.getByText("No drafts to review")).toBeTruthy()
    );
  });

  it("loads the roster again, once, for a student added on another device", async () => {
    page.store?.capture({
      rawNote: "@Owen explained the diagram",
      rosterStudentId: "student_owen",
    });
    renderFeed();
    await syncDrafts();
    expect(
      screen.getByRole("button", { name: /explained the diagram/ }).textContent
    ).toContain("Student needed");
    expect(mocks.refresh).toHaveBeenCalledOnce();
    await syncDrafts();
    expect(mocks.refresh).toHaveBeenCalledOnce();
  });

  it("confirms before removing the last photo-only draft and returns focus to capture", async () => {
    const photo = {
      blob: new Blob([new Uint8Array([1])], { type: "image/webp" }),
      contentType: "image/webp" as const,
      byteSize: 1,
      width: 100,
      height: 80,
    };
    Object.defineProperty(URL, "createObjectURL", {
      configurable: true,
      value: vi.fn(() => "blob:photo-preview"),
    });
    Object.defineProperty(URL, "revokeObjectURL", {
      configurable: true,
      value: vi.fn(),
    });
    page.store?.capture({ rawNote: "", rosterStudentId: null, photo });
    renderFeed();
    await syncDrafts();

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
    expect(storage.photos.size).toBe(1);
    fireEvent.click(within(dialog).getByRole("button", { name: "Delete this draft" }));
    await waitFor(() =>
      expect(screen.queryByRole("dialog", { name: "Drafts to review" })).toBeNull()
    );
    await waitFor(() =>
      expect(document.activeElement).toBe(screen.getByLabelText("What happened?"))
    );
    expect(storage.photos.size).toBe(0);
  });

  it("recovers focus to the composer when passive expiry removes the focused final review", async () => {
    renderFeed();
    await syncDrafts();
    await capture("@Mary used a reading strategy independently #reading");

    fireEvent.click(screen.getByRole("button", { name: "Drafts to review, 1" }));
    const dialog = screen.getByRole("dialog", { name: "Drafts to review" });
    fireEvent.click(queueRows(dialog)[0]);
    const approveButton = await within(dialog).findByRole("button", {
      name: "Approve and save",
    });
    approveButton.focus();

    await expireDrafts();

    await waitFor(() =>
      expect(document.activeElement).toBe(screen.getByLabelText("What happened?"))
    );
  });

  it("does not steal focus when passive expiry removes a draft while focus is elsewhere", async () => {
    renderFeed();
    await syncDrafts();
    await capture("@Mary used a reading strategy independently #reading");

    fireEvent.click(screen.getByRole("button", { name: "Drafts to review, 1" }));
    const composer = screen.getByLabelText("What happened?");
    composer.focus();

    await expireDrafts();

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
    await syncDrafts();
    await capture("@Mary used a reading strategy independently #reading");

    fireEvent.click(screen.getByRole("button", { name: "Open navigation menu" }));
    const navigationDialog = screen.getByRole("dialog", {
      name: "Navigation",
    });
    const closeNavigationButton = within(navigationDialog).getByRole("button", {
      name: "Close navigation menu",
    });
    closeNavigationButton.focus();

    await expireDrafts();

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

    await syncDrafts();
    await capture("@Mary used a reading strategy independently #reading");
    const dialog = await openQueueFromToast();
    editNote(dialog, "Teacher-approved note, exactly as reviewed.");
    correct(dialog, "tags", "Tags", "#math, follow-up");
    fireEvent.click(
      await screen.findByRole("button", { name: "Approve and save" })
    );

    expect(await screen.findByText("Saved to Mary’s trace.")).toBeTruthy();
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
    await syncDrafts();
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
