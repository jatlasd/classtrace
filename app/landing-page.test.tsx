// @vitest-environment jsdom

import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import Home from "@/app/page";
import { routes } from "@/lib/routes";

afterEach(cleanup);

const session = vi.hoisted(() => vi.fn().mockResolvedValue({ userId: null }));
vi.mock("@clerk/nextjs/server", () => ({ auth: session }));
vi.mock("next/font/local", () => ({ default: () => ({ variable: "" }) }));

const region = (name: string | RegExp) => within(screen.getByRole("region", { name }));
const feed = () => region(/tell it something/i);
const hide = () => region(/a teacher noticed/i);
const trace = () => region(/follow just nina/i);
const ask = () => region(/how much help does nina need/i);
const walkthrough = () => region(/now follow one note/i);
const write = (value: string) =>
  fireEvent.change(feed().getByLabelText("What happened?"), { target: { value } });

describe("public landing page", () => {
  it("links to the overview and each section of the page", async () => {
    render(await Home());
    const main = screen.getByRole("main");
    expect(main.id).toBe("main-content");
    expect(
      screen.getByRole("link", { name: /skip to main content/i }).getAttribute("href"),
    ).toBe("#main-content");
    expect(
      within(main).getByRole("link", { name: /watch the overview/i }).getAttribute("href"),
    ).toBe(routes.demo);
    const nav = screen.getByRole("navigation", { name: "Landing" });
    for (const link of within(nav).getAllByRole("link")) {
      const target = new URL(link.getAttribute("href")!, window.location.href);
      expect(target.pathname).toBe(routes.root);
      expect(main.querySelector(target.hash)).toBeTruthy();
    }
  });

  it("files the visitor's note by rule and keeps it only on approval", async () => {
    render(await Home());
    const found = within(feed().getByRole("list", { name: /what the rules found/i }));
    for (const words of ["decimal", "on her own", "#getting-started"]) {
      expect(found.getByText(words)).toBeTruthy();
    }
    expect(feed().getByRole("status").textContent).toMatch(/still a draft about Nina/);
    expect(hide().getByText(/The blank patch is yours/)).toBeTruthy();
    expect(trace().getByRole("status").textContent).toBe("4 of 4 observations");
    expect(ask().getByRole("status").textContent).toBe("2 of 23 observations");

    fireEvent.click(feed().getByRole("button", { name: "Approve and save" }));
    expect(feed().getByRole("status").textContent).toMatch(/Saved for Nina, exactly as you approved it/);
    expect(hide().getByText(/That’s yours in the middle/)).toBeTruthy();
    expect(trace().getByRole("status").textContent).toBe("5 of 5 observations");
    expect(ask().getByRole("status").textContent).toBe("3 of 24 observations");

    // Changing the words after approval makes it a draft again.
    write("@nina asked for help");
    expect(feed().getByRole("status").textContent).toMatch(/still a draft/);
    expect(trace().getByRole("status").textContent).toBe("4 of 4 observations");
    expect(ask().getByRole("status").textContent).toBe("2 of 23 observations");
  });

  it.each([
    ["started right away", /Name one student with @/],
    ["@nina and @mary shared a table", /more than one student/],
    ["@nobody started right away", /no @nobody on this pretend roster/],
    ["@nina", /What did you notice/],
  ])("will not save %j", async (note, reason) => {
    render(await Home());
    write(note);
    const approve = feed().getByRole("button", { name: "Approve and save" });
    expect(approve.getAttribute("aria-disabled")).toBe("true");
    fireEvent.click(approve);
    expect(feed().getByRole("status").textContent).toMatch(reason);
    expect(hide().queryByRole("button", { name: /^Approve/ })).toBeNull();
    fireEvent.click(hide().getByRole("button", { name: /Start again/ }));
    expect(feed().getByRole("status").textContent).toMatch(/still a draft about Nina/);
  });

  it("keeps another student's note off Nina's trace", async () => {
    render(await Home());
    fireEvent.click(feed().getByRole("button", { name: /Mary’s paragraph/ }));
    fireEvent.click(feed().getByRole("button", { name: "Approve and save" }));
    expect(trace().getByRole("status").textContent).toBe("4 of 4 observations");
    expect(trace().getByText(/Your note is on Mary’s trace, not this one/)).toBeTruthy();
    fireEvent.change(ask().getByLabelText("Student"), { target: { value: "Mary" } });
    fireEvent.change(ask().getByLabelText("Tag"), { target: { value: "" } });
    expect(ask().getByRole("status").textContent).toBe("3 of 24 observations");
  });

  it.each([
    "@nina started the decimal problems on her own before I reached her desk",
    "@nina asked for help",
    "@nina would not start until I sat down with her",
    "@nina lent Owen a pencil",
  ])("leaves what Nina's trace means to the visitor after %j", async (note) => {
    render(await Home());
    write(note);
    fireEvent.click(feed().getByRole("button", { name: "Approve and save" }));
    const items = trace().getAllByRole("listitem");
    expect(items.at(-1)!.textContent).toBe(
      "Three weeks of Nina, in order, with your note at the end. No single day shows you that. What it adds up to is your call.",
    );
    const text = walkthrough().getAllByRole("listitem").map(({ textContent }) => textContent).join(" ");
    expect(text).not.toMatch(/progress|improv|independen|better at|needs less|grow(n|th)/i);
  });

  it("does not call another student's draft Nina's", async () => {
    render(await Home());
    fireEvent.click(feed().getByRole("button", { name: /Mary’s paragraph/ }));
    expect(trace().getByText(/^The newest note isn’t here/)).toBeTruthy();
    expect(trace().queryByRole("button", { name: "Approve it now" })).toBeNull();
  });

  it("follows one tag across lessons, then restores the whole trace", async () => {
    render(await Home());
    fireEvent.click(trace().getByRole("button", { name: "Approve it now" }));
    const tag = trace().getByRole("button", { name: "#getting-started" });
    fireEvent.click(tag);
    expect(tag.getAttribute("aria-pressed")).toBe("true");
    expect(trace().getByRole("status").textContent).toBe("3 of 5 observations");
    fireEvent.click(tag);
    expect(trace().getByRole("status").textContent).toBe("5 of 5 observations");
  });

  it("answers a question by student and tag", async () => {
    render(await Home());
    const found = () => within(ask().getByRole("list")).queryAllByRole("listitem");
    expect(found()).toHaveLength(2);
    for (const item of found()) expect(item.textContent).toMatch(/^Nina/);

    fireEvent.change(ask().getByLabelText("Student"), { target: { value: "" } });
    expect(ask().getByRole("status").textContent).toBe("5 of 23 observations");
    expect(ask().getByText(/And 1 earlier/)).toBeTruthy();
    fireEvent.change(ask().getByLabelText("Student"), { target: { value: "Jonah" } });
    expect(found()).toHaveLength(0);
    expect(ask().getByRole("status").textContent).toMatch(/Try Any tag/);
  });

  it("walks the note through the real parts of the app, in order", async () => {
    render(await Home());
    const stops = walkthrough().getAllByRole("heading", { level: 3 }).map((heading) => heading.textContent);
    expect(stops).toEqual([
      "Write it while it’s happening.", "Check it when it’s quiet.", "It goes with the others.", "Ask about everybody.", "Walk in with it on paper.",
    ]);
    expect(
      walkthrough().getByRole("link", { name: /sample report/i }).getAttribute("href"),
    ).toBe("/landing/getting-started.pdf");
  });

  it("answers in words as well as nods", async () => {
    const { container } = render(await Home());
    const answers = [...container.querySelectorAll("#questions details")];
    expect(answers).toHaveLength(8);
    for (const answer of answers) {
      expect(answer.querySelector("summary")?.textContent).toMatch(/\?$/);
      expect(answer.querySelector("p")?.textContent).toMatch(/^(Yes|No)\. /);
    }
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
      header.getByRole("link", { name: "Invited sign-up" }).getAttribute("href"),
    ).toBe(routes.signUp);
    for (const link of screen.getAllByRole("link")) {
      if (link.getAttribute("href") === routes.signUp) {
        expect(link.textContent).toMatch(/invited/i);
      }
    }
  });

  it("states the teacher approval and privacy boundaries", async () => {
    const { container } = render(await Home());
    const text = container.textContent ?? "";
    expect(text).toMatch(/nothing is saved until you say so/i);
    expect(text).toMatch(/drafts stay in the browser tab where you wrote them and expire at midnight/i);
    expect(text).toMatch(/other teachers can’t browse your students/i);
    expect(text).toMatch(/no generative AI/i);
    expect(text.replace(/no generative AI|go to an AI\?/gi, "")).not.toMatch(/\bAI\b/i);
    expect(text).not.toMatch(/—/);
    expect(text).not.toMatch(/free trial|pricing|app store|google play/i);
    expect(text).not.toMatch(/parent communication|parent portal/i);
    expect(text).not.toMatch(/compliant|FERPA|de-identif/i);
  });
});
