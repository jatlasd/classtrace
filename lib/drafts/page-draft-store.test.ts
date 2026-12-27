// @vitest-environment jsdom

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  clearDeviceDrafts: vi.fn(),
  createDeviceDraftStore: vi.fn(),
}));

vi.mock("@/lib/drafts/device-draft-store", () => mocks);

const EARLIER_DRAFTS = "classtrace:session-drafts:v1";

async function openPage() {
  vi.resetModules();
  return import("@/lib/drafts/page-draft-store");
}

beforeEach(() => {
  mocks.clearDeviceDrafts.mockResolvedValue(undefined);
  mocks.createDeviceDraftStore.mockImplementation(() => ({
    close: vi.fn().mockResolvedValue(undefined),
  }));
  window.localStorage.clear();
  window.sessionStorage.clear();
});

afterEach(() => vi.clearAllMocks());

describe("page draft store", () => {
  it("is shared by every part of the page, for one workspace at a time", async () => {
    const page = await openPage();
    expect(page.getOpenDraftStore()).toBeNull();

    const first = page.getPageDraftStore("workspace_1");
    expect(page.getPageDraftStore("workspace_1")).toBe(first);
    expect(page.getOpenDraftStore()).toBe(first);

    const close = vi.spyOn(first, "close");
    expect(page.getPageDraftStore("workspace_2")).not.toBe(first);
    expect(close).toHaveBeenCalledOnce();
  });

  it("removes notes that an earlier version left in the tab", async () => {
    window.sessionStorage.setItem(EARLIER_DRAFTS, "@Mary solved it");
    (await openPage()).getPageDraftStore("workspace_1");
    expect(window.sessionStorage.length).toBe(0);
  });

  it("clears this browser and tells its other tabs, without any student data", async () => {
    const page = await openPage();
    const close = vi.spyOn(page.getPageDraftStore("workspace_1"), "close");

    await page.clearLocalStudentWork();

    expect(close).toHaveBeenCalledOnce();
    expect(mocks.clearDeviceDrafts).toHaveBeenCalledOnce();
    expect(window.localStorage.length).toBe(1);
    expect(
      window.localStorage.getItem("classtrace:temporary-draft-cleanup")
    ).toMatch(/^\d+:[0-9a-f-]{36}$/);
  });

  it("clears itself when another tab signs out, and only then", async () => {
    const page = await openPage();
    const close = vi.spyOn(page.getPageDraftStore("workspace_1"), "close");
    const stop = page.clearWhenAnotherTabSignsOut();

    window.dispatchEvent(
      new StorageEvent("storage", { key: "something-else", newValue: "1" })
    );
    expect(close).not.toHaveBeenCalled();

    const signedOut = new StorageEvent("storage", {
      key: "classtrace:temporary-draft-cleanup",
      newValue: "1",
    });
    window.dispatchEvent(signedOut);
    await vi.waitFor(() =>
      expect(mocks.clearDeviceDrafts).toHaveBeenCalledOnce()
    );
    expect(close).toHaveBeenCalledOnce();

    stop();
    window.dispatchEvent(signedOut);
    expect(close).toHaveBeenCalledOnce();
  });
});
