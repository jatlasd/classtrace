// @vitest-environment jsdom

import { fireEvent, render, screen } from "@testing-library/react";
import { renderToStaticMarkup } from "react-dom/server";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { INPUT_LIMITS } from "@/lib/validation/input-limits";

const mocks = vi.hoisted(() => ({
  getSettingsPageData: vi.fn(),
}));

vi.mock("@/lib/settings/settings-page-data", () => ({
  getSettingsPageData: mocks.getSettingsPageData,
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
vi.mock("@/components/settings/settings-sign-out-action", () => ({
  SettingsSignOutAction: () => null,
}));

import SettingsPage from "@/app/app/settings/page";

describe("SettingsPage", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.getSettingsPageData.mockResolvedValue({
      accountName: "Stacy",
      accountEmail: "stacy@example.test",
      replyEmail: "stacy@example.test",
      teacherDisplayName: "Stacy",
      workspaceName: "Stacy's workspace",
    });
  });

  it("explains which records belong to the current district and what happens on departure", async () => {
    mocks.getSettingsPageData.mockResolvedValueOnce({ districtName: "First", workspaceName: "Personal workspace" });
    const html = renderToStaticMarkup(await SettingsPage({ searchParams: Promise.resolve({}) }));
    expect(html).toContain("First");
    expect(html).toContain("records stay with the district");
    expect(html).not.toContain("Personal workspace");
    expect(renderToStaticMarkup(await SettingsPage({ searchParams: Promise.resolve({}) }))).toContain("excluded from district exports");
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

  it("links signed-in teachers to privacy, terms, support, and deletion information", async () => {
    const markup = renderToStaticMarkup(
      await SettingsPage({
        searchParams: Promise.resolve({}),
      })
    );

    expect(markup).toContain('aria-label="Privacy and account information"');
    expect(markup).toContain('href="/privacy"');
    expect(markup).toContain('href="/terms"');
    expect(markup).toContain('href="/support"');
    expect(markup).toContain('href="/data-deletion"');
  });

  it("submits a native download with no tenant input and provides an accessible retry", async () => {
    const { unmount } = render(await SettingsPage({
      searchParams: Promise.resolve({ exportError: "1" }),
    }));
    expect(screen.getByRole("link", { name: "Export" }).getAttribute("href")).toBe("#export");
    expect(screen.getByRole("alert").textContent).toContain("try again");
    const button = screen.getByRole("button", { name: "Download workspace ZIP" });
    const description = document.getElementById(button.getAttribute("aria-describedby")!);
    expect(description?.textContent).toContain("unencrypted");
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
