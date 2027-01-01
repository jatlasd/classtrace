// @vitest-environment jsdom

import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  push: vi.fn(),
  refresh: vi.fn(),
  createClassWithStudents: vi.fn(),
  importRosterStudents: vi.fn(),
}));
vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: mocks.push, refresh: mocks.refresh }),
}));
vi.mock("@/actions/classes", () => ({
  createClassWithStudents: mocks.createClassWithStudents,
}));
vi.mock("@/actions/roster", () => ({
  importRosterStudents: mocks.importRosterStudents,
}));

import { ClassSetup } from "@/components/onboarding/class-setup";

const nameField = () => screen.getByLabelText("Class name");
const studentsField = () => screen.getByLabelText("Students, one per line");
const type = (field: HTMLElement, value: string) =>
  fireEvent.change(field, { target: { value } });

beforeEach(() => {
  vi.clearAllMocks();
  mocks.createClassWithStudents.mockResolvedValue({
    success: true, classGroupId: "class_1", studentCount: 6,
  });
});
afterEach(cleanup);

describe("ClassSetup", () => {
  it("fills a practice class with made-up students and opens capture", async () => {
    render(<ClassSetup hasArchive={false} />);
    fireEvent.click(screen.getByRole("button", { name: "Start with the practice class" }));

    await waitFor(() => expect(mocks.push).toHaveBeenCalledExactlyOnceWith("/app/feed"));
    expect(mocks.createClassWithStudents).toHaveBeenCalledExactlyOnceWith({
      name: "Practice class",
      rosterText: "Caleb\nIris\nJonah\nMary\nNina\nOwen",
    });
  });

  it("creates a teacher's own class, showing each @ name first", async () => {
    render(<ClassSetup hasArchive={false} />);
    type(nameField(), "Reading");
    type(studentsField(), "Mary Lee\nMary Stone\nTessa");
    expect(screen.getByText("In notes you’ll write @maryl, @marys, @tessa.")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Create class" }));

    await waitFor(() => expect(mocks.push).toHaveBeenCalledWith("/app/feed"));
    expect(mocks.createClassWithStudents).toHaveBeenCalledWith({
      name: "Reading", rosterText: "Mary Lee\nMary Stone\nTessa",
    });
  });

  it("puts each problem with the field that has it", async () => {
    render(<ClassSetup hasArchive={false} />);
    const create = screen.getByRole("button", { name: "Create class" });
    fireEvent.click(create);
    expect(document.activeElement).toBe(nameField());
    expect(screen.getByRole("alert").textContent).toBe("Give the class a name.");

    type(nameField(), "Reading");
    fireEvent.click(create);
    expect(document.activeElement).toBe(studentsField());
    expect(screen.getByRole("alert").textContent).toBe("Add at least one student.");
    expect(mocks.createClassWithStudents).not.toHaveBeenCalled();

    mocks.createClassWithStudents.mockResolvedValue({
      success: false, field: "name", error: "You already have a class with this name.",
    });
    type(studentsField(), "Mary");
    fireEvent.click(create);
    await waitFor(() => expect(nameField().getAttribute("aria-invalid")).toBe("true"));
    expect(mocks.push).not.toHaveBeenCalled();
    expect(studentsField()).toHaveProperty("value", "Mary");
  });

  it("adds students to a class that has nobody in it yet", async () => {
    mocks.importRosterStudents.mockResolvedValue({ success: true });
    render(<ClassSetup emptyClass={{ id: "class_9", name: "Writing" }} hasArchive={false} />);
    expect(screen.getByRole("heading", { name: "Who is in Writing?" })).toBeTruthy();
    expect(screen.queryByRole("button", { name: /practice class/ })).toBeNull();
    type(studentsField(), "Mary");
    fireEvent.click(screen.getByRole("button", { name: "Add students" }));

    await waitFor(() => expect(mocks.push).toHaveBeenCalledWith("/app/feed"));
    expect(mocks.importRosterStudents).toHaveBeenCalledWith({
      classGroupId: "class_9", rosterText: "Mary",
    });
  });

  it("points a returning teacher to the archive, whose @ names may be taken", () => {
    render(<ClassSetup hasArchive />);
    expect(screen.queryByRole("button", { name: /practice class/ })).toBeNull();
    expect(
      screen.getByRole("link", { name: "Open the archive" }).getAttribute("href")
    ).toBe("/app/roster?view=archived");
  });
});
