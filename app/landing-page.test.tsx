// @vitest-environment jsdom

import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import Home from "@/app/page";
import { routes } from "@/lib/routes";

afterEach(() => {
  cleanup();
  vi.unstubAllEnvs();
});

const session = vi.hoisted(() => vi.fn().mockResolvedValue({ userId: null }));
vi.mock("@clerk/nextjs/server", () => ({ auth: session }));
vi.mock("next/font/local", () => ({ default: () => ({ variable: "" }) }));

const region = (name: string | RegExp) => within(screen.getByRole("region", { name }));
const feed = () => region("This time, tell the elephant.");
const hide = () => region(/^(This spot is yours|There it is)/);
const trace = () => region("Then three weeks go by.");
const ask = () => region(/how much help does nina need/i);
const report = () => within(ask().getByRole("article", { name: "Printed report" }));
const write = (value: string) =>
  fireEvent.change(feed().getByLabelText("What happened?"), { target: { value } });
const approve = () => fireEvent.click(feed().getByRole("button", { name: "Approve and save" }));

describe("public landing page", () => {
  it("links to the overview and each section of the page", async () => {
    render(await Home());
    const main = screen.getByRole("main");
    expect(main.id).toBe("main-content");
    expect(
      screen.getByRole("link", { name: /skip to main content/i }).getAttribute("href"),
    ).toBe("#main-content");
    expect(
      region(/elephants never forget/i).getByRole("link", { name: /watch the overview/i }).getAttribute("href"),
    ).toBe(routes.demo);
    const nav = screen.getByRole("navigation", { name: "Landing" });
    expect(within(nav).getByRole("link", { name: "See the app" }).getAttribute("href")).toBe(routes.demo);
    for (const name of ["Try it", "FAQs"]) {
      const target = new URL(within(nav).getByRole("link", { name }).getAttribute("href")!, window.location.href);
      expect(target.pathname).toBe(routes.root);
      expect(main.querySelector(target.hash)).toBeTruthy();
    }
  });

  it("tells one story, about the observation that nearly got away", async () => {
    render(await Home());
    const headings = within(screen.getByRole("main")).getAllByRole("heading", { level: 2 }).map(({ textContent }) => textContent);
    expect(headings).toHaveLength(7);
    expect(headings[1]).toBe("This time, tell the elephant.");
    expect(headings.at(-1)).toBe("That’s the end.");
    expect(region(/^Nina/).getByText("What were you about to write down?")).toBeTruthy();
    // The one that got away is the one the visitor is handed next.
    expect(feed().getByLabelText<HTMLTextAreaElement>("What happened?").value).toBe(
      "@nina waited for me to do the first step of the subtraction problem with her",
    );
  });

  it("carries an approved note all the way to the report", async () => {
    render(await Home());
    expect(feed().getByRole("status").textContent).toMatch(/still a draft about Nina/);
    expect(hide().getByText(/Your note is still a draft/)).toBeTruthy();
    expect(trace().getByText("There was a fire drill.")).toBeTruthy();
    expect(report().getByText("2 validated entries")).toBeTruthy();

    approve();
    const words = "waited for me to do the first step of the subtraction problem with her";
    expect(feed().getByRole("status").textContent).toMatch(/Saved for Nina, exactly as you approved it/);
    expect(hide().getByRole("heading", { name: "There it is, word for word." })).toBeTruthy();
    expect(trace().getAllByRole("listitem")[0].textContent).toBe(`Nov 23${words}#getting-started`);
    expect(report().getByText("3 validated entries")).toBeTruthy();
    expect(report().getByText(words)).toBeTruthy();

    // Changing the words after approval makes it a draft again.
    write("@nina asked for help");
    expect(feed().getByRole("status").textContent).toMatch(/still a draft/);
    expect(trace().getByText("There was a fire drill.")).toBeTruthy();
    expect(report().getByText("2 validated entries")).toBeTruthy();
  });

  it("files a note by rule and lets the visitor overrule all of it", async () => {
    render(await Home());
    const type = () => feed().getByLabelText<HTMLSelectElement>("Filed as");
    expect(type().value).toBe("Academic check-in");
    expect(type().options).toHaveLength(7);
    expect(feed().getByText(/because you wrote/).textContent).toBe("because you wrote subtraction");

    fireEvent.click(feed().getByRole("button", { name: "put her head down" }));
    expect(type().value).toBe("Behavior observation");
    fireEvent.change(type(), { target: { value: "General observation" } });
    expect(feed().getByText("because you said so")).toBeTruthy();
    for (const name of ["Take off shutdown", "Take off math"]) fireEvent.click(feed().getByRole("button", { name }));
    fireEvent.click(feed().getByRole("checkbox", { name: /Tag it #getting-started/ }));
    approve();
    expect(trace().getAllByRole("listitem")[0].textContent).toBe("Nov 23put her head down when I handed out the subtraction page");

    // Without its tag, the search cannot find it, and the page says so.
    expect(report().getByText("2 validated entries")).toBeTruthy();
    fireEvent.click(report().getByRole("button", { name: "Go back and tag it" }));
    const first = report().getByText(/put her head down/).closest(".report-entry")!;
    expect(first.querySelector("small")!.textContent).toBe("General observation · 6th Grade Math Support · #getting-started");
  });

  it.each([
    ["started right away", /Name one student with @/],
    ["@nina and @mary shared a table", /more than one student/],
    ["@nobody started right away", /no @nobody on this pretend roster/],
    ["@nina", /What did you notice/],
  ])("will not save %j", async (note, reason) => {
    render(await Home());
    write(note);
    const button = feed().getByRole("button", { name: "Approve and save" });
    expect(button.getAttribute("aria-disabled")).toBe("true");
    fireEvent.click(button);
    expect(feed().getByRole("status").textContent).toMatch(reason);
    expect(report().getByText("2 validated entries")).toBeTruthy();
  });

  it("gives a visitor who never touched anything the note back", async () => {
    render(await Home());
    fireEvent.click(report().getByRole("button", { name: "Go back and save it" }));
    expect(report().getByText("3 validated entries")).toBeTruthy();
    expect(trace().queryByText("There was a fire drill.")).toBeNull();
    expect(feed().getByRole("button", { name: "Approved" })).toBeTruthy();
    expect(region("That’s the end.").getByText(/it forgets your note/)).toBeTruthy();
  });

  it("keeps another student's note off Nina's timeline", async () => {
    render(await Home());
    write("@mary wrote the whole paragraph without the starter");
    approve();
    expect(trace().getByText("There was a fire drill.")).toBeTruthy();
    expect(trace().queryByText(/whole paragraph/)).toBeNull();
    expect(ask().getByText(/Your note about Mary is safe with Mary/)).toBeTruthy();
  });

  it("shows that the same box takes more than classwork", async () => {
    render(await Home());
    const kinds = hide().getAllByRole("button").map(({ textContent }) => textContent!.trim());
    expect(kinds).toEqual(["Quiz scores", "Accommodations", "Calls home", "Behavior", "Progress checks", "Photos of work"]);
  });

  it("answers a question by student and tag", async () => {
    render(await Home());
    const found = () => within(ask().getByRole("list", { name: "Matching evidence" })).queryAllByRole("listitem");
    const count = () => ask().getAllByRole("status")[0].textContent;
    expect(found()).toHaveLength(2);
    fireEvent.change(ask().getByLabelText("Student"), { target: { value: "" } });
    expect(count()).toBe("5 of 23 notes");
    fireEvent.change(ask().getByLabelText("Student"), { target: { value: "Jonah" } });
    expect(found()).toHaveLength(0);
    expect(count()).toMatch(/Try Any tag/);
  });

  it("answers in words as well as nods", async () => {
    const { container } = render(await Home());
    const answers = [...container.querySelectorAll("#questions details")];
    expect(answers).toHaveLength(7);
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

  it("sends a visitor without an invitation somewhere that works", async () => {
    render(await Home());
    const end = () => region("That’s the end.");
    expect(end().getByRole("link", { name: /Watch the overview/ }).getAttribute("href")).toBe(routes.demo);
    expect(end().getByRole("link", { name: /Sample report/ }).getAttribute("href")).toBe("/landing/getting-started.pdf");
    expect(screen.queryByRole("link", { name: /Request an invitation/ })).toBeNull();

    // Only once the operator says Clerk is taking them.
    cleanup();
    vi.stubEnv("CLASSTRACE_INVITATION_REQUESTS", "open");
    render(await Home());
    expect(end().getByRole("link", { name: "Request an invitation" }).getAttribute("href")).toBe(routes.requestInvitation);
    expect(end().getByRole("link", { name: "Watch the overview" })).toBeTruthy();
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
