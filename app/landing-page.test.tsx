// @vitest-environment jsdom

import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import Home from "@/app/page";
import { routes } from "@/lib/routes";
import { buildNoteDraft } from "@/lib/note-processing/build-note-draft";
import { draftToDisplay } from "@/lib/note-processing/draft-to-display";

afterEach(cleanup);

const session = vi.hoisted(() => vi.fn().mockResolvedValue({ userId: null }));
vi.mock("@clerk/nextjs/server", () => ({ auth: session }));

describe("public landing page", () => {
  it("links to the overview and each section of the page", async () => {
    render(await Home());
    const main = screen.getByRole("main");
    expect(main.id).toBe("main-content");
    expect(
      within(main).getByRole("button", { name: /watch demo/i }),
    ).toBeTruthy();
    expect(
      within(main)
        .getByRole("link", { name: /chapters and transcript/i })
        .getAttribute("href"),
    ).toBe(routes.demo);
    const nav = screen.getByRole("navigation", { name: "Landing" });
    for (const link of within(nav).getAllByRole("link")) {
      const target = new URL(link.getAttribute("href")!, window.location.href);
      expect(target.pathname).toBe(routes.root);
      expect(main.querySelector(target.hash)).toBeTruthy();
    }
  });

  it("follows the same student from capture through review and retrieval", async () => {
    render(await Home());
    const capture = screen.getByRole("img", { name: /teacher writes/i });
    const note = "@nina needed help to start subtraction #getting-started";
    expect(capture.getAttribute("alt")).toContain(note);
    const display = draftToDisplay(buildNoteDraft(note), [
      {
        id: "student-nina",
        displayName: "Nina",
        mentionHandle: "nina",
        classGroupName: "6th Grade Math Support",
      },
    ]);
    expect(display.studentMentions).toMatchObject([
      { status: "resolved", student: { displayName: "Nina" } },
    ]);
    expect(display.tags).toEqual(["getting-started"]);

    for (const name of [
      /Nina’s draft.*#getting-started/,
      /Explore filtered by student Nina and tag #getting-started/,
    ]) {
      expect(screen.getByRole("img", { name })).toBeTruthy();
    }
    expect(
      screen.getByRole("link", { name: /sample report/i }).getAttribute("href"),
    ).toBe("/landing/getting-started.pdf");
  });

  it("brings together the same skill across lessons and restores the whole timeline", async () => {
    render(await Home());
    const tag = screen.getByRole("button", { name: "#getting-started" });
    expect(tag.getAttribute("aria-pressed")).toBe("false");
    expect(screen.getByRole("status").textContent).toBe("5 of 5 observations");
    fireEvent.click(tag);
    expect(tag.getAttribute("aria-pressed")).toBe("true");
    expect(screen.getByRole("status").textContent).toBe("3 of 5 observations");
    expect(screen.queryByText(/four tenths/)).toBeNull();
    expect(screen.queryByText(/Drew a number line/)).toBeNull();
    expect(screen.getByText(/first step of the subtraction problem/)).toBeTruthy();
    expect(screen.getByText(/Began the fractions activity/)).toBeTruthy();
    expect(screen.getByText(/Started the decimal problems/)).toBeTruthy();

    fireEvent.click(tag);
    expect(screen.getByText(/four tenths/)).toBeTruthy();
    expect(screen.getByText(/Drew a number line/)).toBeTruthy();
  });

  it("offers a direct return to the dashboard when signed in", async () => {
    session.mockResolvedValueOnce({ userId: "teacher" });
    render(await Home());
    for (const role of ["banner", "contentinfo"]) {
      const link = within(screen.getByRole(role)).getByRole("link", { name: "Dashboard" });
      expect(link.getAttribute("href")).toBe(routes.app);
    }
    expect(screen.queryByRole("link", { name: /Sign in|Invited sign-up/ })).toBeNull();
  });

  it("keeps sign-in and invited sign-up available", async () => {
    render(await Home());
    const header = within(screen.getByRole("banner"));
    expect(
      header.getByRole("link", { name: "Sign in" }).getAttribute("href"),
    ).toBe(routes.signIn);
    expect(
      header
        .getByRole("link", { name: "Invited sign-up" })
        .getAttribute("href"),
    ).toBe(routes.signUp);
    for (const link of screen.getAllByRole("link")) {
      if (link.getAttribute("href") === routes.signUp) {
        expect(link.textContent).toMatch(/invited/i);
      }
    }
  });

  it("answers the school question with the fictional-only beta rule", async () => {
    render(await Home());
    const answer = screen.getByText("Can I use ClassTrace at my school?")
      .parentElement?.textContent;
    expect(answer).toMatch(/not with real students/i);
    expect(answer).toMatch(/made-up students and made-up information only/i);
  });

  it("states the teacher approval and privacy boundaries", async () => {
    const { container } = render(await Home());
    const text = container.textContent ?? "";
    expect(text).toMatch(/you approve every record for one student/i);
    expect(text).toMatch(/your browser encrypts each draft before saving it/i);
    expect(text).toMatch(/enter a draft code once on each device/i);
    expect(text.replace(/\s+/g, " ")).toContain(
      "They now sync to your other devices and last seven days."
    );
    expect(text).toMatch(/no generative AI/i);
    expect(text.replace(/no generative AI/gi, "")).not.toMatch(/\bAI\b/i);
    expect(text).not.toMatch(/free trial|pricing|app store|google play/i);
    expect(text).not.toMatch(/parent communication|parent portal/i);
  });
});
