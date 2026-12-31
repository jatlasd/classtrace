// @vitest-environment jsdom

import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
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

/** Desktop's header links and the phone tab bar. CSS shows one at a time. */
function navigations() {
  const [desktop, tabBar] = screen.getAllByRole("navigation", { name: "Primary" });
  return { desktop: within(desktop), tabBar: within(tabBar) };
}

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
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
    for (const navigation of Object.values(navigations())) {
      expect(navigation.getAllByRole("link").map((link) => link.textContent)).toEqual([
        "Capture",
        "Explore",
        "Students",
        "Settings",
      ]);
    }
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

  it("keeps every destination in the tab bar, one tap away", () => {
    mocks.pathname = "/app/students/student_mary";
    renderNavigation();

    const { tabBar } = navigations();
    expect(tabBar.getByRole("link", { name: "Students" }).getAttribute("aria-current")).toBe(
      "page"
    );
    expect(tabBar.getByRole("link", { name: "Capture" }).getAttribute("aria-current")).toBeNull();
    expect(screen.queryByRole("button", { name: /menu/ })).toBeNull();
  });

  it("returns to the top when the open page's tab is tapped", () => {
    const scrollTo = vi.fn();
    vi.stubGlobal("scrollTo", scrollTo);
    const view = renderNavigation();
    fireEvent.click(navigations().tabBar.getByRole("link", { name: "Capture" }));
    expect(scrollTo).toHaveBeenCalledExactlyOnceWith({ top: 0 });
    view.unmount();

    // A student's page belongs to Students but is not the page the tab opens.
    mocks.pathname = "/app/students/student_mary";
    renderNavigation();
    fireEvent.click(navigations().tabBar.getByRole("link", { name: "Students" }));
    expect(scrollTo).toHaveBeenCalledOnce();
  });

  it("signs out from the desktop header and shows what would be lost", () => {
    mocks.signOutNotice = "Only this device has 1 draft.";
    renderNavigation();
    fireEvent.click(screen.getByRole("button", { name: "Sign out" }));
    expect(screen.getByText("Only this device has 1 draft.")).toBeTruthy();
    expect(mocks.requestSignOut).toHaveBeenCalledOnce();
  });
});
