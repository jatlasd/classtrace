// @vitest-environment jsdom

import { fireEvent, render, screen, within } from "@testing-library/react";
import { renderToStaticMarkup } from "react-dom/server";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { INPUT_LIMITS } from "@/lib/validation/input-limits";

const mocks = vi.hoisted(() => ({
  getSettingsAccount: vi.fn(),
  requestSignOut: vi.fn(),
}));

vi.mock("@/lib/auth/get-current-workspace", () => ({
  getCurrentAppWorkspace: async () => ({ workspaceId: "workspace_1" }),
}));
vi.mock("@/lib/settings/settings-account", () => ({
  getSettingsAccount: mocks.getSettingsAccount,
}));
vi.mock("@/components/settings/help-feedback-form", () => ({
  HelpFeedbackForm: ({
    initialReplyEmail,
    initialErrorReference,
  }: {
    initialReplyEmail: string;
    initialErrorReference: string | null;
  }) => (
    <div
      data-testid="feedback-form"
      data-reply-email={initialReplyEmail}
      data-error-reference={initialErrorReference ?? ""}
    />
  ),
}));
vi.mock("@/components/settings/draft-code-settings", () => ({
  DraftCodeSettings: ({ workspaceId }: { workspaceId: string }) => (
    <div data-testid="draft-code" data-workspace={workspaceId} />
  ),
}));
vi.mock("@/components/auth/use-sign-out", () => ({
  useSignOut: () => ({
    isSigningOut: false,
    requestSignOut: mocks.requestSignOut,
    notice: null,
  }),
}));

import SettingsPage from "@/app/app/settings/page";

describe("SettingsPage", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.getSettingsAccount.mockResolvedValue({
      name: "Stacy",
      email: "stacy@example.test",
    });
  });

  it("says who is signed in, next to the way out", async () => {
    const { unmount } = render(
      await SettingsPage({ searchParams: Promise.resolve({}) })
    );
    expect(screen.getByText("Stacy").parentElement?.textContent).toBe(
      "Signed in as Stacy stacy@example.test"
    );
    fireEvent.click(screen.getByRole("button", { name: "Sign out" }));
    expect(mocks.requestSignOut).toHaveBeenCalledOnce();
    unmount();
  });

  it("passes one valid reference to the feedback form", async () => {
    const markup = renderToStaticMarkup(
      await SettingsPage({
        searchParams: Promise.resolve({
          errorReference: "CT-S-digest_123",
        }),
      })
    );

    expect(markup).toContain('data-error-reference="CT-S-digest_123"');
  });

  it.each([
    undefined,
    "",
    "not-a-reference",
    ["CT-S-one", "CT-S-two"],
    "x".repeat(INPUT_LIMITS.errorReference + 1),
  ])("ignores an invalid or repeated query value: %j", async (errorReference) => {
    const markup = renderToStaticMarkup(
      await SettingsPage({
        searchParams: Promise.resolve({ errorReference }),
      })
    );

    expect(markup).toContain('data-error-reference=""');
  });

  it("explains account deletion next to the copy to take first", async () => {
    const { unmount } = render(
      await SettingsPage({ searchParams: Promise.resolve({}) })
    );
    expect(
      within(screen.getByRole("region", { name: "Your data" }))
        .getByRole("link", { name: "Delete your account" })
        .getAttribute("href")
    ).toBe("/data-deletion");
    unmount();
  });

  it("submits a native download with no tenant input and provides an accessible retry", async () => {
    const { unmount } = render(await SettingsPage({
      searchParams: Promise.resolve({ exportError: "1" }),
    }));
    expect(screen.getByRole("alert").textContent).toContain("try again");
    const button = screen.getByRole("button", { name: "Download everything" });
    const description = document.getElementById(button.getAttribute("aria-describedby")!);
    expect(description?.textContent).toContain("not encrypted");
    const form = button.closest("form")!;
    expect(form.method).toBe("post");
    expect(form.getAttribute("action")).toBe("/app/settings/export");
    expect([...new FormData(form)]).toEqual([]);
    const submit = vi.fn((event: Event) => event.preventDefault());
    form.addEventListener("submit", submit);
    fireEvent.click(button);
    expect(submit).toHaveBeenCalledOnce();
    unmount();
  });
});
