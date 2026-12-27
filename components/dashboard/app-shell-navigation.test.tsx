// @vitest-environment jsdom

import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  drafts: [] as { id: string }[],
  requestSignOut: vi.fn(),
  signOutNotice: null as string | null,
  useDraftSync: vi.fn(),
  pathname: "/app/feed",
  push: vi.fn(),
}));

vi.mock("@/components/auth/use-sign-out", () => ({
  useSignOut: () => ({
    isSigningOut: false,
    requestSignOut: mocks.requestSignOut,
    notice: mocks.signOutNotice,
  }),
}));

vi.mock("next/navigation", () => ({
  usePathname: () => mocks.pathname,
  useRouter: () => ({ push: mocks.push }),
}));

vi.mock("@/components/dashboard/use-page-drafts", () => ({
  useDraftSync: mocks.useDraftSync,
  usePageDrafts: () => ({ drafts: mocks.drafts }),
}));

import { AppShellNavigation } from "./app-shell-navigation";
import { StudentQuickJumpProvider } from "@/components/students/student-quick-jump";

const quickJumpStudents = [
  {
    id: "student_mary",
    displayName: "Mary",
    mentionHandle: "mary",
    classGroupName: "Reading",
    schoolLocalId: "R-104",
  },
];

function renderNavigation() {
  return render(
    <StudentQuickJumpProvider students={quickJumpStudents}>
      <AppShellNavigation workspaceId="workspace_1" />
    </StudentQuickJumpProvider>
  );
}

afterEach(() => {
  cleanup();
  document.body.style.overflow = "";
});

describe("AppShellNavigation", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.pathname = "/app/feed";
    mocks.drafts = [];
    mocks.signOutNotice = null;
  });

  it("renders only real primary destinations with the current route active", () => {
    renderNavigation();

    expect(
      screen.getAllByRole("link", { name: "Capture" })[0].getAttribute(
        "aria-current"
      )
    ).toBe("page");
    expect(
      screen.getAllByRole("link", { name: "Students" })[0].hasAttribute(
        "aria-current"
      )
    ).toBe(false);
    expect(screen.getAllByRole("link", { name: "Explore" })).toHaveLength(1);
    expect(screen.queryByText("Feed")).toBeNull();
    expect(screen.queryByText("All evidence")).toBeNull();
    expect(screen.queryByRole("link", { name: "Dashboard" })).toBeNull();
    expect(screen.queryByRole("link", { name: "Reports" })).toBeNull();
  });

  it("keeps the desktop quick-jump compact while retaining its accessible label", () => {
    renderNavigation();

    const quickJump = screen.getByRole("combobox", {
      name: "Student quick-jump",
    });
    const label = document.querySelector(`label[for="${quickJump.id}"]`);

    expect(label?.className).toBe("sr-only");
  });

  it("shows how many drafts wait, and keeps them in step on every page", () => {
    mocks.drafts = [{ id: "draft_1" }, { id: "draft_2" }];
    mocks.pathname = "/app/settings";
    renderNavigation();

    expect(mocks.useDraftSync).toHaveBeenCalledWith("workspace_1");
    fireEvent.click(
      screen.getByRole("button", { name: "Open navigation menu" })
    );
    expect(
      screen.getAllByRole("link", { name: "Capture, 2 drafts to review" })
    ).toHaveLength(2);
  });

  it("pairs authenticated routes with truthful compact context labels", () => {
    mocks.pathname = "/app/explore";
    const exploreRender = renderNavigation();
    expect(screen.getByText("Saved evidence")).toBeTruthy();
    exploreRender.unmount();

    mocks.pathname = "/app/roster";
    const rosterRender = renderNavigation();
    expect(screen.getByText("All classes")).toBeTruthy();
    rosterRender.unmount();

    mocks.pathname = "/app/settings";
    const settingsRender = renderNavigation();
    expect(screen.getByText("Account")).toBeTruthy();
    settingsRender.unmount();

    mocks.pathname = "/app/students/student_mary/report";
    renderNavigation();
    expect(screen.getByText("Printable evidence")).toBeTruthy();
  });

  it("contains focus in the mobile drawer and restores focus on Escape", async () => {
    renderNavigation();

    const trigger = screen.getByRole("button", {
      name: "Open navigation menu",
    });
    fireEvent.click(trigger);

    const dialog = screen.getByRole("dialog", { name: "Navigation" });
    expect(
      within(dialog).getByRole("navigation", { name: "Primary" })
    ).toBeTruthy();
    expect(
      within(dialog).getByRole("link", { name: "Capture" }).getAttribute(
        "aria-current"
      )
    ).toBe("page");
    const closeButton = within(dialog).getByRole("button", {
      name: "Close navigation menu",
    });
    const signOutButton = within(dialog).getByRole("button", {
      name: "Sign out",
    });

    expect(document.body.style.overflow).toBe("hidden");
    await waitFor(() => expect(document.activeElement).toBe(closeButton));

    signOutButton.focus();
    fireEvent.keyDown(document, { key: "Tab" });
    expect(document.activeElement).toBe(closeButton);

    closeButton.focus();
    fireEvent.keyDown(document, { key: "Tab", shiftKey: true });
    expect(document.activeElement).toBe(signOutButton);

    fireEvent.keyDown(document, { key: "Escape" });
    expect(screen.queryByRole("dialog", { name: "Navigation" })).toBeNull();
    expect(document.activeElement).toBe(trigger);
    expect(document.body.style.overflow).toBe("");
  });

  it("dismisses student results before closing the navigation menu", () => {
    renderNavigation();
    fireEvent.click(screen.getByRole("button", { name: "Open navigation menu" }));
    const input = within(screen.getByRole("dialog")).getByRole("combobox");
    fireEvent.change(input, { target: { value: "mary" } });
    expect(screen.getByRole("option", { name: /Mary/ })).toBeTruthy();
    fireEvent.keyDown(input, { key: "Escape" });
    expect(screen.queryByRole("listbox")).toBeNull();
    expect(screen.getByRole("dialog")).toBeTruthy();
    fireEvent.keyDown(input, { key: "Escape" });
    expect(screen.queryByRole("dialog")).toBeNull();
  });

  it("closes the drawer from the backdrop and exposes trust links", () => {
    renderNavigation();

    fireEvent.click(
      screen.getByRole("button", { name: "Open navigation menu" })
    );
    const dialog = screen.getByRole("dialog", { name: "Navigation" });

    expect(
      within(dialog).getByRole("navigation", { name: "Trust and support" })
    ).toBeTruthy();
    fireEvent.click(
      within(dialog).getByRole("button", {
        name: "Dismiss navigation menu",
      })
    );

    expect(screen.queryByRole("dialog", { name: "Navigation" })).toBeNull();
  });

  it("signs out from desktop and mobile, and shows what would be lost in both", () => {
    mocks.signOutNotice = "Only this device has 1 draft.";
    renderNavigation();
    fireEvent.click(screen.getByRole("button", { name: "Sign out" }));
    expect(screen.getAllByText("Only this device has 1 draft.")).toHaveLength(1);

    fireEvent.click(
      screen.getByRole("button", { name: "Open navigation menu" })
    );
    const dialog = screen.getByRole("dialog", { name: "Navigation" });
    expect(within(dialog).getByText("Only this device has 1 draft.")).toBeTruthy();
    fireEvent.click(within(dialog).getByRole("button", { name: "Sign out" }));
    expect(mocks.requestSignOut).toHaveBeenCalledTimes(2);
  });
});
