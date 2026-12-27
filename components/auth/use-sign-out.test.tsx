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

  it("loads drafts again when signing out fails", async () => {
    mocks.signOut.mockRejectedValue(new Error("offline"));
    pressSignOut();
    fireEvent.click(await screen.findByRole("button", { name: "Sign out anyway" }));
    expect((await screen.findByRole("alert")).textContent).toContain(
      "Couldn’t finish signing out"
    );
    expect(mocks.store.start).toHaveBeenCalledOnce();
    expect(screen.getByRole("button", { name: "Sign out" })).toHaveProperty(
      "disabled",
      false
    );
  });
});
