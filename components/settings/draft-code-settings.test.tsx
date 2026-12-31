// @vitest-environment jsdom

import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";

/** The page's store, which the app shell opens and keeps in step. */
const page = vi.hoisted(() => ({ store: null as DraftStore | null }));

vi.mock("@/lib/drafts/page-draft-store", () => ({
  getPageDraftStore: () => page.store,
}));

import { DraftStore } from "@/lib/drafts/draft-store";
import {
  createBrowserStorage,
  createDraftServer,
} from "@/lib/drafts/draft-sync-test-helper";
import { DraftCodeSettings } from "./draft-code-settings";

let device: ReturnType<ReturnType<typeof createDraftServer>["connect"]>;

async function renderSettings(access: Partial<typeof device.access> = {}) {
  Object.assign(device.access, access);
  render(<DraftCodeSettings workspaceId="workspace_1" />);
  await act(() => page.store!.start());
}

beforeEach(() => {
  device = createDraftServer({ latencyMs: 0 }).connect();
  page.store = new DraftStore(device.openVault, createBrowserStorage().openPage);
});

afterEach(() => {
  cleanup();
  void page.store?.close();
});

it("shows the code only while the teacher asks for it", async () => {
  await renderSettings();
  const code = "7K3M-9QXT-2B4H-WZ0R";
  expect(screen.queryByText(code)).toBeNull();

  fireEvent.click(screen.getByRole("button", { name: "Show draft code" }));
  expect(screen.getByText(code)).toBeTruthy();

  fireEvent.click(screen.getByRole("button", { name: "Hide draft code" }));
  expect(screen.queryByText(code)).toBeNull();
});

it("ends the reminder once the teacher has seen the code", async () => {
  const held = { ...device.access.held!, isNew: true };
  await renderSettings({ held });
  expect(page.store!.getSnapshot()).toMatchObject({
    showCodeReminder: true,
    isCodeUnseen: true,
  });
  fireEvent.click(screen.getByRole("button", { name: "Show draft code" }));
  expect(screen.getByText("7K3M-9QXT-2B4H-WZ0R")).toBeTruthy();
  expect(page.store!.getSnapshot()).toMatchObject({
    showCodeReminder: false,
    isCodeUnseen: false,
  });
});

it("removes a revealed code when another tab closes the store", async () => {
  await renderSettings();
  fireEvent.click(screen.getByRole("button", { name: "Show draft code" }));
  await act(() => page.store!.close());
  expect(screen.queryByText("7K3M-9QXT-2B4H-WZ0R")).toBeNull();
  expect(screen.queryByRole("button", { name: "Show draft code" })).toBeNull();
});

it("says there is no code before the first draft", async () => {
  await renderSettings({ connection: "unset", held: null });
  expect(screen.getByRole("status").textContent).toContain(
    "when you capture your first draft"
  );
  expect(screen.queryByRole("button")).toBeNull();
});

it("asks for the code in a browser that does not have it", async () => {
  await renderSettings({ connection: "needed", held: null });
  expect(screen.getByRole("textbox", { name: "Draft code" })).toBeTruthy();
  expect(screen.queryByRole("button", { name: "Show draft code" })).toBeNull();
});

it("says so when ClassTrace cannot be reached", async () => {
  device.network.online = false;
  await renderSettings({ connection: "unknown", held: null });
  expect(screen.getByRole("status").textContent).toContain(
    "can’t be checked right now"
  );
});
