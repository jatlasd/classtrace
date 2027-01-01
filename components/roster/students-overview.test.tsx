/** @vitest-environment jsdom */

import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { StudentsOverview } from "@/components/roster/students-overview";

const classes = [
  { id: "math", name: "Math" },
  { id: "reading", name: "Reading" },
];

function student(
  displayName: string,
  classGroupId: string,
  activity?: { lastEvidenceDate: string; isQuiet?: boolean }
) {
  const mentionHandle = displayName.toLowerCase();
  return {
    id: `student_${mentionHandle}`,
    displayName,
    mentionHandle,
    classGroupId,
    activity: activity && {
      evidenceCount: 2,
      lastEvidence: `about ${displayName}`,
      isQuiet: false,
      ...activity,
    },
  };
}

const students = [
  student("Caleb", "math", { lastEvidenceDate: "2026-06-15T12:00:00Z" }),
  student("Owen", "math", { lastEvidenceDate: "2026-05-02T12:00:00Z", isQuiet: true }),
  student("Mary", "reading", { lastEvidenceDate: "2026-06-14T12:00:00Z" }),
  student("Miles", "reading"),
];

const shownNames = () =>
  screen
    .getAllByRole("link")
    .map((link) => link.getAttribute("href")!)
    .filter((href) => href.startsWith("/app/students/"))
    .map((href) => href.replace("/app/students/student_", ""));

const click = (name: string) =>
  fireEvent.click(screen.getByRole("button", { name }));

afterEach(cleanup);

describe("StudentsOverview", () => {
  it("lists students under their classes and says how many have been missed", () => {
    render(<StudentsOverview classes={classes} students={students} />);

    expect(
      screen.getByText(/4 students\..*2 have no note from the last two weeks\./)
    ).toBeTruthy();
    const math = screen.getByRole("region", { name: "Math" });
    expect(within(math).getByText("about Caleb")).toBeTruthy();
    expect(within(math).queryByText("Miles")).toBeNull();
    expect(
      within(math)
        .getByRole("link", { name: "Add or edit students in Math" })
        .getAttribute("href")
    ).toBe("/app/roster?classId=math");
    expect(screen.getByText("No notes yet")).toBeTruthy();
  });

  it("can put whoever has gone longest without a note first, across classes", () => {
    render(<StudentsOverview classes={classes} students={students} />);

    click("Longest without a note first");
    expect(shownNames()).toEqual(["miles", "owen", "mary", "caleb"]);
    expect(screen.getByRole("link", { name: /Owen.*Math/ })).toBeTruthy();

    click("Sort by name");
    expect(shownNames()).toEqual(["caleb", "owen", "mary", "miles"]);
  });

  it("narrows to one class and counts only that class", () => {
    render(<StudentsOverview classes={classes} students={students} />);

    click("Math");
    expect(shownNames()).toEqual(["caleb", "owen"]);
    expect(
      screen.getByText(/2 students in Math\..*1 has no note from the last two weeks\./)
    ).toBeTruthy();
    expect(
      screen.getByRole("button", { name: "Math" }).getAttribute("aria-pressed")
    ).toBe("true");

    click("All classes");
    expect(shownNames()).toHaveLength(4);
  });

  it("finds a student by name or @ name without leaving the page", () => {
    render(<StudentsOverview classes={classes} students={students} />);
    const find = screen.getByRole("textbox", { name: "Find a student" });

    fireEvent.change(find, { target: { value: "@mi" } });
    expect(shownNames()).toEqual(["miles"]);
    expect(screen.queryByRole("region", { name: "Math" })).toBeNull();

    fireEvent.change(find, { target: { value: "zz" } });
    expect(screen.getByRole("status").textContent).toBe("Nobody by that name.");
  });

  it("does not nag a teacher who is up to date, or who has just started", () => {
    const { rerender } = render(
      <StudentsOverview classes={classes} students={[students[0], students[2]]} />
    );
    expect(
      screen.getByText(/Everyone has a note from the last two weeks\./)
    ).toBeTruthy();

    rerender(
      <StudentsOverview
        classes={classes}
        students={[student("Nina", "math"), student("Iris", "reading")]}
      />
    );
    expect(screen.getByText(/2 students\. No notes yet\./)).toBeTruthy();
  });

  it("shows a class with nobody in it, and does not offer one class as a filter", () => {
    render(<StudentsOverview classes={[classes[0]]} students={[]} />);

    expect(screen.getByText("Nobody is in this class yet.")).toBeTruthy();
    expect(screen.queryByRole("group", { name: "Show a class" })).toBeNull();
    expect(screen.queryByRole("textbox")).toBeNull();
  });
});
