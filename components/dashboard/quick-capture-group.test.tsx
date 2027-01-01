// @vitest-environment jsdom

import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({ normalizeEvidencePhoto: vi.fn() }));
vi.mock("@/lib/evidence/normalize-evidence-photo", () => ({
  normalizeEvidencePhoto: mocks.normalizeEvidencePhoto,
}));
import { QuickCaptureCard, type Capture } from "./quick-capture-card";

const roster = ["Mary", "Jeff", "Nina", "Caleb", "Owen"].map((name) => ({
  id: `student_${name.toLowerCase()}`,
  displayName: name,
  mentionHandle: name.toLowerCase(),
  classGroupName: "Period 2",
}));

const photo = {
  blob: new Blob([new Uint8Array([1, 2, 3])], { type: "image/webp" }),
  contentType: "image/webp",
  byteSize: 3,
  width: 100,
  height: 80,
};

const onCapture = vi.fn<(captures: Capture[]) => void>();

function openComposer(students = roster) {
  render(
    <QuickCaptureCard
      workspaceId={crypto.randomUUID()}
      rosterStudents={students}
      onCapture={onCapture}
      onApprove={vi.fn()}
    />
  );
  return screen.getByLabelText<HTMLTextAreaElement>("What happened?");
}

function write(input: HTMLElement, value: string) {
  fireEvent.change(input, { target: { value } });
}

const captureButton = () =>
  screen.getByRole<HTMLButtonElement>("button", { name: "Capture" });
const notes = () => onCapture.mock.calls[0][0].map(({ rawNote }) => rawNote);

async function choosePhoto() {
  fireEvent.change(screen.getByLabelText("Choose photo", { selector: "input" }), {
    target: { files: [new File([new Uint8Array([9])], "work.png", { type: "image/png" })] },
  });
  await screen.findByText("Photo ready");
}

beforeEach(() => {
  onCapture.mockReset();
  mocks.normalizeEvidencePhoto.mockResolvedValue({ success: true, photo });
  Object.defineProperty(URL, "createObjectURL", {
    configurable: true,
    value: vi.fn(() => "blob:preview"),
  });
  Object.defineProperty(URL, "revokeObjectURL", { configurable: true, value: vi.fn() });
});

afterEach(cleanup);

describe("capturing one note for several students", () => {
  it("offers approval for one student only, since each draft needs its own", () => {
    const input = openComposer();
    const approve = () => screen.queryByRole("button", { name: "Approve and save" });
    write(input, "@Mary @Jeff needed number lines");
    expect(approve()).toBeNull();
    write(input, "@Mary needed number lines");
    expect(approve()).toHaveProperty("disabled", false);
  });

  it("captures the same note for each, with only their own name in it", () => {
    const input = openComposer();
    write(input, "@Mary @Jeff @Nina needed number lines #integers");
    expect(screen.getByText("Same note for Mary, Jeff, and Nina.")).toBeTruthy();
    expect(screen.getByText("3 students")).toBeTruthy();
    fireEvent.keyDown(input, { key: "Enter", ctrlKey: true });

    expect(onCapture).toHaveBeenCalledExactlyOnceWith(
      roster.slice(0, 3).map((student) => ({
        rawNote: `@${student.displayName} needed number lines #integers`,
        students: { status: "resolved_one_student", student },
        photo: undefined,
      }))
    );
    expect(input.value).toBe("");
  });

  it("says which names are not on the roster, and still captures", () => {
    write(openComposer(), "@Mary, @Tessa and @Miles read aloud");
    expect(
      screen.getByText(
        "Same note for Mary, @Tessa, and @Miles. You'll resolve @Tessa and @Miles before saving."
      )
    ).toBeTruthy();
    fireEvent.click(captureButton());
    expect(notes()).toEqual(["@Mary read aloud", "@Tessa read aloud", "@Miles read aloud"]);
  });

  it.each([
    "@Mary helped @Jeff with fractions",
    "@Mary @Jeff needed number lines\n@Nina worked alone",
  ])("holds a note whose names are apart: %j", (note) => {
    const input = openComposer();
    write(input, note);
    expect(screen.getByText(/put the names side by side/).className).toContain(
      "text-danger"
    );
    expect(screen.queryByText(/^\d students$/)).toBeNull();
    expect(captureButton().disabled).toBe(true);
    fireEvent.keyDown(input, { key: "Enter", ctrlKey: true });
    expect(onCapture).not.toHaveBeenCalled();
    expect(input.value).toBe(note);
  });

  it("stops at ten students and says how many are named", () => {
    const input = openComposer();
    const names = Array.from({ length: 11 }, (_, index) => `@s${index}`);
    write(input, `${names.join(" ")} lined up`);
    expect(
      screen.getByText("Capture up to 10 students at a time. This names 11.").className
    ).toContain("text-danger");
    expect(captureButton().disabled).toBe(true);

    write(input, `${names.slice(1).join(" ")} lined up`);
    fireEvent.click(captureButton());
    expect(notes()).toHaveLength(10);
  });

  it("adds students from the list beside the names, before or after writing", () => {
    const input = openComposer();
    fireEvent.change(screen.getByRole("combobox", { name: "Choose a student" }), {
      target: { value: "student_mary" },
    });
    const add = () => screen.getByRole("combobox", { name: "Add another student" });
    expect(within(add()).queryByRole("option", { name: /Mary/ })).toBeNull();
    fireEvent.change(add(), { target: { value: "student_jeff" } });
    expect(input.value).toBe("@mary @jeff ");

    write(input, `${input.value}read aloud`);
    fireEvent.change(add(), { target: { value: "student_nina" } });
    expect(input.value).toBe("@mary @jeff @nina read aloud");
    expect(document.activeElement).toBe(input);
    fireEvent.click(captureButton());
    expect(notes()).toEqual(["@mary read aloud", "@jeff read aloud", "@nina read aloud"]);
  });
});

describe("a photo with several students", () => {
  const forAll = (count: number) =>
    screen.getByRole("button", { name: `Use for all ${count} students` });
  const photosOf = () => onCapture.mock.calls[0][0].map((note) => note.photo?.byteSize);

  it("waits for the teacher to say it is for all of them", async () => {
    const input = openComposer();
    write(input, "@Mary @Jeff built towers");
    await choosePhoto();
    expect(forAll(2).getAttribute("aria-pressed")).toBe("false");
    expect(
      screen.getByText("Use the photo for all 2 students, or remove it.")
    ).toBeTruthy();
    expect(captureButton().disabled).toBe(true);
    fireEvent.keyDown(input, { key: "Enter", ctrlKey: true });
    expect(onCapture).not.toHaveBeenCalled();

    fireEvent.click(forAll(2));
    expect(forAll(2).getAttribute("aria-pressed")).toBe("true");
    fireEvent.click(captureButton());
    expect(photosOf()).toEqual([3, 3]);
  });

  it("asks again about another photo, and in the next capture", async () => {
    const input = openComposer();
    write(input, "@Mary @Jeff built towers");
    await choosePhoto();
    fireEvent.click(forAll(2));
    await choosePhoto();
    await waitFor(() => expect(captureButton().disabled).toBe(true));

    fireEvent.click(forAll(2));
    fireEvent.click(captureButton());
    write(input, "@Nina @Caleb drew");
    await choosePhoto();
    expect(captureButton().disabled).toBe(true);
  });

  it.each([
    ["added", "@Mary @Jeff @Nina built towers", 3],
    ["swapped in", "@Mary @Nina built towers", 2],
    ["swapped in with a name off the roster", "@Mary @Tessa built towers", 2],
    ["all different", "@Nina @Caleb @Owen built towers", 3],
  ])("asks again when a student is %s after the answer", async (_, changed, count) => {
    const input = openComposer();
    write(input, "@Mary @Jeff built towers");
    await choosePhoto();
    fireEvent.click(forAll(2));
    expect(captureButton().disabled).toBe(false);

    write(input, changed);
    expect(forAll(count).getAttribute("aria-pressed")).toBe("false");
    expect(
      screen.getByText(`Use the photo for all ${count} students, or remove it.`)
    ).toBeTruthy();
    expect(captureButton().disabled).toBe(true);
    fireEvent.keyDown(input, { key: "Enter", ctrlKey: true });
    expect(onCapture).not.toHaveBeenCalled();

    fireEvent.click(forAll(count));
    fireEvent.click(captureButton());
    expect(photosOf()).toEqual(Array(count).fill(3));
  });

  it("asks again when a student is added from the list after the answer", async () => {
    write(openComposer(), "@Mary @Jeff built towers");
    await choosePhoto();
    fireEvent.click(forAll(2));
    fireEvent.change(screen.getByRole("combobox", { name: "Add another student" }), {
      target: { value: "student_nina" },
    });
    expect(forAll(3).getAttribute("aria-pressed")).toBe("false");
    expect(captureButton().disabled).toBe(true);
  });

  it.each([
    ["@Nina built a tower", "Nina"],
    ["@Tessa built a tower", "@Tessa"],
  ])("asks again when the group becomes one other student: %j", async (changed, name) => {
    const input = openComposer();
    write(input, "@Mary @Jeff built towers");
    await choosePhoto();
    fireEvent.click(forAll(2));

    write(input, changed);
    expect(screen.getByText(`Use the photo for ${name}, or remove it.`)).toBeTruthy();
    expect(captureButton().disabled).toBe(true);
    fireEvent.click(screen.getByRole("button", { name: `Use for ${name}` }));
    fireEvent.click(captureButton());
    expect(photosOf()).toEqual([3]);
  });

  it("does not ask again while everyone named was in the answer", async () => {
    const input = openComposer();
    write(input, "@Mary @Jeff @Nina built towers");
    await choosePhoto();
    fireEvent.click(forAll(3));

    for (const note of [
      "@Mary @Jeff @Nina built tall towers",
      "@nina and @mary built tall towers",
      "@Mary built tall towers",
    ]) {
      write(input, note);
      expect(captureButton().disabled).toBe(false);
    }
  });

  it("captures the note alone once the photo is removed", async () => {
    write(openComposer(), "@Mary @Jeff built towers");
    await choosePhoto();
    fireEvent.click(screen.getByRole("button", { name: "Remove photo" }));
    fireEvent.click(captureButton());
    expect(photosOf()).toEqual([undefined, undefined]);
  });

  it("goes with the only student named, without asking", async () => {
    write(openComposer(), "@Mary built a tower");
    await choosePhoto();
    expect(screen.queryByRole("button", { name: /Use for all/ })).toBeNull();
    fireEvent.click(captureButton());
    expect(photosOf()).toEqual([3]);
  });
});
