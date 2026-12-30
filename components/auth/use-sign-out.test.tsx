// @vitest-environment jsdom

import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  signOut: vi.fn(),
  clearLocalStudentWork: vi.fn(),
  /** The page's real store, for a test that needs one. */
  realStore: null as object | null,
  store: {
    atRisk: { captures: 0, drafts: 0, photos: 0, lockedOut: 0 },
    getSnapshot: vi.fn(),
    isServerReachable: vi.fn(),
    flush: vi.fn(),
    start: vi.fn(),
  },
}));

vi.mock("@clerk/nextjs", () => ({
  useClerk: () => ({ signOut: mocks.signOut }),
}));
vi.mock("@/lib/drafts/page-draft-store", () => ({
  clearLocalStudentWork: mocks.clearLocalStudentWork,
  getOpenDraftStore: () => mocks.realStore ?? mocks.store,
}));

import { useSignOut } from "@/components/auth/use-sign-out";
import { DraftStore } from "@/lib/drafts/draft-store";
import {
  createBrowserStorage,
  createDraftServer,
} from "@/lib/drafts/draft-sync-test-helper";

function SignOut() {
  const { isSigningOut, requestSignOut, notice } = useSignOut();
  return (
    <>
      <button type="button" disabled={isSigningOut} onClick={requestSignOut}>
        Sign out
      </button>
      {notice}
    </>
  );
}

const pressSignOut = () =>
  fireEvent.click(screen.getByRole("button", { name: "Sign out" }));

const findQuestion = () =>
  screen.findByRole("alertdialog", { name: "Confirm sign out" });

const NOTHING = { captures: 0, drafts: 0, photos: 0, lockedOut: 0 };
const READY = { connection: "connected", status: "ready" };

beforeEach(() => {
  vi.resetAllMocks();
  mocks.realStore = null;
  mocks.store.atRisk = NOTHING;
  mocks.store.getSnapshot.mockReturnValue(READY);
  mocks.store.isServerReachable.mockResolvedValue(true);
  mocks.store.flush.mockResolvedValue(undefined);
  mocks.clearLocalStudentWork.mockResolvedValue(undefined);
  render(<SignOut />);
});

afterEach(cleanup);

describe("useSignOut", () => {
  it("saves waiting work, clears this device, then signs out", async () => {
    pressSignOut();
    await findQuestion();
    expect(mocks.clearLocalStudentWork).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole("button", { name: "Sign out now" }));
    await waitFor(() =>
      expect(mocks.signOut).toHaveBeenCalledExactlyOnceWith({ redirectUrl: "/" })
    );
    const [flushed, cleared, signedOut] = [
      mocks.store.flush,
      mocks.clearLocalStudentWork,
      mocks.signOut,
    ].map((step) => step.mock.invocationCallOrder[0]);
    expect(flushed).toBeLessThan(cleared);
    expect(cleared).toBeLessThan(signedOut);
  });

  it("asks calmly when this page has nothing to lose", async () => {
    pressSignOut();
    const question = await findQuestion();
    expect(question.className).not.toContain("danger");
    expect(question.textContent).toContain(
      "This browser will ask for your draft code next time. You can find it in Settings."
    );
    // Other tabs can have work this page cannot see.
    expect(question.textContent).toContain("every ClassTrace tab in this browser");
    expect(question.textContent).not.toContain("Only this device");
    // It can open while the teacher types, so a stray key must not sign out.
    expect(document.activeElement).toBe(
      screen.getByRole("button", { name: "Stay signed in" })
    );
  });

  it("stays calm about saved drafts when the teacher has seen the code", async () => {
    mocks.store.atRisk = { ...NOTHING, lockedOut: 3 };
    pressSignOut();
    const question = await findQuestion();
    expect(question.className).not.toContain("danger");
    expect(question.textContent).toContain(
      "You’ll need your draft code to open your 3 saved drafts again."
    );
  });

  it("warns before removing a code that nobody has seen", async () => {
    mocks.store.atRisk = { ...NOTHING, lockedOut: 1 };
    mocks.store.getSnapshot.mockReturnValue({ ...READY, isCodeUnseen: true });
    pressSignOut();
    const question = await findQuestion();
    expect(question.className).toContain("danger");
    expect(question.textContent).toContain(
      "Keep a copy of your draft code first. Without it, your saved draft can’t be opened again."
    );
    screen.getByRole("button", { name: "Sign out anyway" });
  });

  it("still warns about an unseen code after its reminder is dismissed", async () => {
    const device = createDraftServer({ latencyMs: 0 }).connect();
    device.access.held = { ...device.access.held!, isNew: true };
    const store = new DraftStore(device.openVault, createBrowserStorage().openPage);
    mocks.realStore = store;
    await store.start();
    store.capture({ rawNote: "@Mary read aloud", rosterStudentId: null });
    await store.flush(1_000);

    store.dismissCodeReminder();
    expect(store.getSnapshot().showCodeReminder).toBe(false);
    pressSignOut();
    const warning = await findQuestion();
    expect(warning.className).toContain("danger");
    expect(warning.textContent).toContain("Keep a copy of your draft code first.");
    fireEvent.click(screen.getByRole("button", { name: "Stay signed in" }));

    store.markCodeShown();
    pressSignOut();
    const question = await findQuestion();
    expect(question.className).not.toContain("danger");
    expect(question.textContent).toContain("You’ll need your draft code");
    await store.close();
  });

  it("warns before deleting work that only this device has", async () => {
    mocks.store.atRisk = { ...NOTHING, drafts: 2, photos: 1 };
    pressSignOut();
    const question = await findQuestion();
    expect(question.className).toContain("danger");
    expect(question.textContent).toContain(
      "Only this device has 2 drafts with unsaved changes and 1 draft photo. Signing out deletes them."
    );

    fireEvent.click(screen.getByRole("button", { name: "Stay signed in" }));
    expect(screen.queryByRole("alertdialog")).toBeNull();
    expect(mocks.clearLocalStudentWork).not.toHaveBeenCalled();
    expect(mocks.signOut).not.toHaveBeenCalled();
  });

  it.each([
    [{ captures: 1 }, "Only this device has 1 unfinished capture. Signing out deletes it."],
    [
      { captures: 1, drafts: 2, photos: 1 },
      "Only this device has 1 unfinished capture, 2 drafts with unsaved changes, and 1 draft photo. Signing out deletes them.",
    ],
  ])("warns before deleting a note that was never captured: %o", async (work, warning) => {
    mocks.store.atRisk = { ...NOTHING, ...work };
    pressSignOut();
    const question = await findQuestion();
    expect(question.className).toContain("danger");
    expect(question.textContent).toContain(warning);
  });

  it.each([
    ["the drafts have not loaded", { ...READY, status: "loading" }],
    ["some local work could not be read", { ...READY, recoveryIncomplete: true }],
  ])("warns when %s", async (_reason, snapshot) => {
    mocks.store.getSnapshot.mockReturnValue(snapshot);
    pressSignOut();
    const question = await findQuestion();
    expect(question.className).toContain("danger");
    expect(question.textContent).toContain("couldn’t check all your drafts");
  });

  it("signs out anyway when the teacher chooses to", async () => {
    mocks.store.atRisk = { ...NOTHING, photos: 1 };
    pressSignOut();
    fireEvent.click(await screen.findByRole("button", { name: "Sign out anyway" }));
    await waitFor(() => expect(mocks.signOut).toHaveBeenCalledOnce());
    expect(mocks.clearLocalStudentWork).toHaveBeenCalledOnce();
  });

  it("asks again when there is more to lose than the teacher was told", async () => {
    pressSignOut();
    const calm = await screen.findByRole("button", { name: "Sign out now" });
    // The page stays usable, so a draft can be edited during the question.
    mocks.store.atRisk = { ...NOTHING, drafts: 1 };
    fireEvent.click(calm);
    const anyway = await screen.findByRole("button", { name: "Sign out anyway" });
    expect(screen.getByRole("alertdialog").textContent).toContain(
      "Only this device has 1 draft with unsaved changes."
    );
    expect(mocks.clearLocalStudentWork).not.toHaveBeenCalled();

    fireEvent.click(anyway);
    await waitFor(() => expect(mocks.signOut).toHaveBeenCalledOnce());
  });

  it("does not ask again once the work it warned about is saved", async () => {
    mocks.store.atRisk = { ...NOTHING, drafts: 1 };
    pressSignOut();
    const anyway = await screen.findByRole("button", { name: "Sign out anyway" });
    mocks.store.atRisk = NOTHING;
    fireEvent.click(anyway);
    await waitFor(() => expect(mocks.signOut).toHaveBeenCalledOnce());
  });

  it("mentions the code only in a browser that has it", async () => {
    mocks.store.getSnapshot.mockReturnValue({ ...READY, connection: "needed" });
    pressSignOut();
    const question = await findQuestion();
    expect(question.className).not.toContain("danger");
    expect(question.textContent).toContain("unsaved work");
    expect(question.textContent).not.toContain("code");
  });

  it("removes nothing while it cannot finish signing out", async () => {
    mocks.store.isServerReachable.mockResolvedValue(false);
    pressSignOut();
    expect((await screen.findByRole("alert")).textContent).toContain(
      "still signed in and nothing was removed"
    );
    expect(screen.queryByRole("alertdialog")).toBeNull();

    // The connection can also go while the teacher is deciding.
    mocks.store.isServerReachable.mockResolvedValue(true);
    pressSignOut();
    const confirm = await screen.findByRole("button", { name: "Sign out now" });
    mocks.store.isServerReachable.mockResolvedValue(false);
    fireEvent.click(confirm);
    expect((await screen.findByRole("alert")).textContent).toContain("nothing was removed");
    expect(mocks.clearLocalStudentWork).not.toHaveBeenCalled();
    expect(mocks.signOut).not.toHaveBeenCalled();
  });

  it("says what is already gone when signing out fails after all", async () => {
    mocks.signOut.mockRejectedValue(new Error("unavailable"));
    pressSignOut();
    fireEvent.click(await screen.findByRole("button", { name: "Sign out now" }));
    const alert = await screen.findByRole("alert");
    expect(alert.textContent).toContain("You are still signed in.");
    expect(alert.textContent).toContain("already removed");
    expect(mocks.store.start).toHaveBeenCalledOnce();
    expect(screen.getByRole("button", { name: "Sign out" })).toHaveProperty(
      "disabled",
      false
    );
  });
});
