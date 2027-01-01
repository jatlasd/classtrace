/** @vitest-environment jsdom */

import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  archiveClassGroup: vi.fn(),
  renameClassGroup: vi.fn(),
  push: vi.fn(),
  refresh: vi.fn(),
}));

vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: mocks.push, refresh: mocks.refresh }),
}));
vi.mock("@/actions/classes", () => ({
  archiveClassGroup: mocks.archiveClassGroup,
  renameClassGroup: mocks.renameClassGroup,
}));

import { ClassHeading } from "@/components/roster/class-heading";

const click = (name: string) =>
  fireEvent.click(screen.getByRole("button", { name }));

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});

describe("ClassHeading", () => {
  it("renames the class where its name stands", async () => {
    mocks.renameClassGroup.mockResolvedValueOnce({
      success: false,
      error: "You already have a class with that name.",
    });
    render(<ClassHeading id="reading" name="Reading" />);

    click("Rename");
    const field = screen.getByLabelText("Class name");
    expect(field).toHaveProperty("value", "Reading");
    fireEvent.change(field, { target: { value: "Writing" } });
    click("Save name");
    expect((await screen.findByRole("alert")).textContent).toBe(
      "You already have a class with that name."
    );
    expect(field).toHaveProperty("value", "Writing");

    mocks.renameClassGroup.mockResolvedValueOnce({ success: true });
    fireEvent.change(field, { target: { value: "Writing lab" } });
    click("Save name");
    await waitFor(() => expect(mocks.refresh).toHaveBeenCalledOnce());
    expect(mocks.renameClassGroup).toHaveBeenLastCalledWith({
      classGroupId: "reading",
      name: "Writing lab",
    });
    expect(screen.getByRole("heading", { level: 1 })).toBeTruthy();
  });

  it("drops an unfinished rename on Escape and returns focus", async () => {
    render(<ClassHeading id="reading" name="Reading" />);
    click("Rename");
    fireEvent.change(screen.getByLabelText("Class name"), {
      target: { value: "Writing" },
    });
    fireEvent.keyDown(screen.getByLabelText("Class name"), { key: "Escape" });

    expect(screen.getByRole("heading", { name: "Reading" })).toBeTruthy();
    await waitFor(() =>
      expect(document.activeElement).toBe(
        screen.getByRole("button", { name: "Rename" })
      )
    );
    click("Rename");
    expect(screen.getByLabelText("Class name")).toHaveProperty("value", "Reading");
  });

  it("archives only after confirmation, then leaves the class", async () => {
    render(<ClassHeading id="reading" name="Reading" />);
    click("Archive class");
    click("Cancel");
    expect(screen.queryByRole("alertdialog")).toBeNull();
    expect(mocks.archiveClassGroup).not.toHaveBeenCalled();

    mocks.archiveClassGroup.mockResolvedValueOnce({
      success: false,
      error: "Move students first.",
    });
    click("Archive class");
    click("Confirm archive class");
    expect((await screen.findByRole("alert")).textContent).toBe("Move students first.");
    expect(mocks.push).not.toHaveBeenCalled();

    mocks.archiveClassGroup.mockResolvedValueOnce({ success: true });
    click("Archive class");
    click("Confirm archive class");
    await waitFor(() => expect(mocks.push).toHaveBeenCalledWith("/app/roster"));
  });
});
