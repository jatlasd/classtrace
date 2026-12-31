// @vitest-environment jsdom

import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { StudentResolutionField } from "./student-resolution-field";

const roster = Array.from({ length: 8 }, (_, index) => ({
  id: `student_mary_${index + 1}`,
  displayName: `Mary ${index + 1}`,
  mentionHandle: `mary${index + 1}`,
  classGroupName: "Reading",
}));

afterEach(() => {
  cleanup();
});

describe("StudentResolutionField", () => {
  it("limits visible roster choices and supports keyboard search selection", () => {
    const onResolve = vi.fn();
    render(
      <StudentResolutionField
        mention="Stacy"
        rosterStudents={roster}
        classGroups={[{ id: "class_reading", name: "Reading" }]}
        disabled={false}
        onResolve={onResolve}
        onCreateStudent={vi.fn()}
        onPendingChange={vi.fn()}
        onError={vi.fn()}
      />
    );

    const rosterSearch = screen.getByRole("combobox", {
      name: "Find on your roster",
    });
    fireEvent.focus(rosterSearch);
    expect(screen.getAllByRole("option")).toHaveLength(5);

    fireEvent.change(rosterSearch, { target: { value: "@mary8" } });
    expect(screen.getAllByRole("option")).toHaveLength(1);
    fireEvent.keyDown(rosterSearch, { key: "ArrowDown" });
    fireEvent.keyDown(rosterSearch, { key: "Enter" });

    expect(onResolve).toHaveBeenCalledWith(roster[7]);
  });

  it("offers the closest roster handles first and keeps search one step away", () => {
    const onResolve = vi.fn();
    render(
      <StudentResolutionField
        mention="Jeremey"
        rosterStudents={[
          {
            id: "student_jeremy",
            displayName: "Jeremy",
            mentionHandle: "jeremy",
            classGroupName: "Math",
          },
          ...roster,
        ]}
        classGroups={[{ id: "class_reading", name: "Reading" }]}
        disabled={false}
        onResolve={onResolve}
        onCreateStudent={vi.fn()}
        onPendingChange={vi.fn()}
        onError={vi.fn()}
      />
    );

    expect(onResolve).not.toHaveBeenCalled();
    expect(screen.queryByRole("combobox")).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Someone else" }));
    expect(
      screen.getByRole("combobox", { name: "Find on your roster" })
    ).toBeTruthy();

    fireEvent.click(screen.getByRole("button", { name: /Jeremy/ }));
    expect(onResolve).toHaveBeenCalledWith(
      expect.objectContaining({ id: "student_jeremy" })
    );
  });
});
