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
  store: {
    atRisk: { drafts: 0, photos: 0, lockedOut: 0 },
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
  getOpenDraftStore: () => mocks.store,
}));

import { useSignOut } from "@/components/auth/use-sign-out";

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

beforeEach(() => {
  vi.resetAllMocks();
  mocks.store.atRisk = { drafts: 0, photos: 0, lockedOut: 0 };
  mocks.store.getSnapshot.mockReturnValue({ connection: "connected" });
  mocks.store.isServerReachable.mockResolvedValue(true);
  mocks.store.flush.mockResolvedValue(undefined);
  mocks.clearLocalStudentWork.mockResolvedValue(undefined);
  render(<SignOut />);
});

afterEach(cleanup);

describe("useSignOut", () => {
  it("saves waiting work, clears this device, then signs out", async () => {
    pressSignOut();
    const warning = await screen.findByRole("alertdialog");
    expect(warning.textContent).toContain("every tab in this browser");
    expect(mocks.clearLocalStudentWork).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole("button", { name: "Sign out anyway" }));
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

  it("asks before deleting work that only this device has", async () => {
    mocks.store.atRisk = { drafts: 2, photos: 1, lockedOut: 0 };
    pressSignOut();

    const question = await screen.findByRole("alertdialog", {
      name: "Confirm sign out",
    });
    expect(question.textContent).toContain(
      "Only this device has 2 drafts with unsaved changes and 1 draft photo. Signing out deletes them."
    );
    expect(document.activeElement).toBe(
      screen.getByRole("button", { name: "Stay signed in" })
    );

    fireEvent.click(screen.getByRole("button", { name: "Stay signed in" }));
    expect(screen.queryByRole("alertdialog")).toBeNull();
    expect(mocks.clearLocalStudentWork).not.toHaveBeenCalled();
    expect(mocks.signOut).not.toHaveBeenCalled();
  });

  it("asks before removing what may be the only draft code", async () => {
    mocks.store.atRisk = { drafts: 0, photos: 0, lockedOut: 3 };
    pressSignOut();
    const warning = await screen.findByRole("alertdialog");
    expect(warning.textContent).toContain(
      "Without another copy of your code, the 3 drafts saved to your account can’t be opened again."
    );
    expect(mocks.signOut).not.toHaveBeenCalled();
  });

  it("signs out anyway when the teacher chooses to", async () => {
    mocks.store.atRisk = { drafts: 0, photos: 1, lockedOut: 0 };
    pressSignOut();
    fireEvent.click(await screen.findByRole("button", { name: "Sign out anyway" }));
    await waitFor(() => expect(mocks.signOut).toHaveBeenCalledOnce());
    expect(mocks.clearLocalStudentWork).toHaveBeenCalledOnce();
  });

  it("says where the code is only in a browser that has it", async () => {
    pressSignOut();
    expect((await screen.findByRole("alertdialog")).textContent).toContain(
      "You can find it in Settings."
    );
    fireEvent.click(screen.getByRole("button", { name: "Stay signed in" }));

    mocks.store.getSnapshot.mockReturnValue({ connection: "needed" });
    pressSignOut();
    const warning = await screen.findByRole("alertdialog");
    expect(warning.textContent).toContain("unsynced work from every tab");
    expect(warning.textContent).not.toContain("code");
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
    const confirm = await screen.findByRole("button", { name: "Sign out anyway" });
    mocks.store.isServerReachable.mockResolvedValue(false);
    fireEvent.click(confirm);
    expect((await screen.findByRole("alert")).textContent).toContain("nothing was removed");
    expect(mocks.clearLocalStudentWork).not.toHaveBeenCalled();
    expect(mocks.signOut).not.toHaveBeenCalled();
  });

  it("says what is already gone when signing out fails after all", async () => {
    mocks.signOut.mockRejectedValue(new Error("unavailable"));
    pressSignOut();
    fireEvent.click(await screen.findByRole("button", { name: "Sign out anyway" }));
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
