// @vitest-environment jsdom

import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({ normalizeEvidencePhoto: vi.fn() }));
vi.mock("@/lib/evidence/normalize-evidence-photo", () => ({
  normalizeEvidencePhoto: mocks.normalizeEvidencePhoto,
}));
import { QuickCaptureCard, type CapturedNote } from "./quick-capture-card";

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

const onCapture = vi.fn<(notes: CapturedNote[]) => void>();

function openComposer(students = roster) {
  render(
    <QuickCaptureCard
      workspaceId={crypto.randomUUID()}
      rosterStudents={students}
      onCapture={onCapture}
    />
  );
  return screen.getByLabelText<HTMLTextAreaElement>("What happened?");
}

function write(input: HTMLElement, value: string) {
  fireEvent.change(input, { target: { value } });
}

const captureButton = () =>
  screen.getByRole<HTMLButtonElement>("button", { name: "Capture" });
const press = (name: string) =>
  fireEvent.click(screen.getByRole("button", { name }));
const preview = () =>
  screen.queryByRole("region", { name: "What each student gets" });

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

describe("capturing several students", () => {
  it("captures one note for each student, holding only what is about them", () => {
    const input = openComposer();
    write(
      input,
      [
        "@Mary @Jeff @Nina needed number lines",
        "@Caleb completed independently",
        "@Owen needed repeated redirection",
        "#integers",
      ].join("\n")
    );
    expect(screen.getByText("5 drafts, one for each student.")).toBeTruthy();
    expect(screen.getByText("5 students")).toBeTruthy();
    fireEvent.keyDown(input, { key: "Enter", ctrlKey: true });

    expect(onCapture).toHaveBeenCalledOnce();
    const [notes] = onCapture.mock.calls[0];
    expect(notes.map(({ rawNote }) => rawNote)).toEqual([
      "@Mary needed number lines\n#integers",
      "@Jeff needed number lines\n#integers",
      "@Nina needed number lines\n#integers",
      "@Caleb completed independently\n#integers",
      "@Owen needed repeated redirection\n#integers",
    ]);
    expect(notes.map(({ student }) => student)).toEqual(roster);
    expect(notes.every((note) => note.photo === undefined)).toBe(true);
    expect(input.value).toBe("");
    expect(preview()).toBeNull();
  });

  it("shows what each student gets before anything is captured", () => {
    const input = openComposer();
    write(input, "@Mary read aloud");
    // One student already has the whole note in front of the teacher.
    expect(preview()).toBeNull();

    write(input, "@Mary @Jeff read aloud\n@Tessa listened\n@Nina\n#reading");
    const rows = within(preview()!).getAllByRole("listitem");
    expect(rows.map(({ textContent }) => textContent)).toEqual([
      "Mary, Jeff read aloud\n#reading",
      "@Tessa (not on your roster) listened\n#reading",
      "Nina #reading",
    ]);
    expect(
      screen.getByText(
        "4 drafts, one for each student. You'll resolve @Tessa before saving."
      )
    ).toBeTruthy();
    expect(captureButton().disabled).toBe(false);

    write(input, "@Mary read aloud\n@Nina");
    expect(within(preview()!).getByText("No note yet")).toBeTruthy();
  });

  it("tells apart two students with the same name", () => {
    const input = openComposer([
      ...roster,
      { ...roster[0], id: "student_mary_2", mentionHandle: "mary2" },
    ]);
    write(input, "@mary read\n@mary2 wrote");
    expect(within(preview()!).getByText("Mary (@mary)")).toBeTruthy();
    expect(within(preview()!).getByText("Mary (@mary2)")).toBeTruthy();
  });

  it.each([
    ["Everyone", "then stopped\n@Mary @Jeff read\n@Nina wrote", 12],
    ["Mary and Jeff", "@Mary @Jeff read\n@mary @jeff then stopped\n@Nina wrote", 41],
  ])("waits to be told an unnamed line is for %s", (answer, expected, caret) => {
    const input = openComposer();
    write(input, "@Mary @Jeff read\nthen stopped\n@Nina wrote");
    expect(
      screen.getByRole("group", { name: "Who is “then stopped” for?" })
    ).toBeTruthy();
    expect(captureButton().disabled).toBe(true);
    fireEvent.keyDown(input, { key: "Enter", ctrlKey: true });
    expect(onCapture).not.toHaveBeenCalled();

    press(answer);
    expect(input.value).toBe(expected);
    expect(document.activeElement).toBe(input);
    // Typing goes on in the line that was asked about, not in a student's.
    expect(input.selectionStart).toBe(caret);
    expect(screen.queryByRole("group")).toBeNull();
    expect(captureButton().disabled).toBe(false);
  });

  it("gives students named along one line a line each", () => {
    const input = openComposer();
    write(input, "@Mary read aloud, @Jeff listened");
    expect(captureButton().disabled).toBe(true);
    expect(preview()).toBeNull();

    press("Start a line at each name");
    expect(input.value).toBe("@Mary read aloud\n@Jeff listened");
    fireEvent.click(captureButton());
    expect(onCapture.mock.calls[0][0].map(({ rawNote }) => rawNote)).toEqual([
      "@Mary read aloud",
      "@Jeff listened",
    ]);
  });

  it("offers a line that starts with other words to the student it names", () => {
    const input = openComposer();
    write(input, "Called home about @Mary\n@Jeff read aloud");
    press("Give the line to Mary");
    expect(input.value).toBe("@mary Called home about @Mary\n@Jeff read aloud");
    expect(captureButton().disabled).toBe(false);
  });

  it("says which words dividing a line would give to everyone", () => {
    const input = openComposer();
    write(input, "Small group: @Mary used tiles, @Jeff drew");
    expect(
      screen.getByRole("group", { name: /“Small group:” would then be for everyone/ })
    ).toBeTruthy();
    press("Start a line at each name");
    expect(input.value).toBe("Small group:\n@Mary used tiles\n@Jeff drew");
  });

  it("asks for a name after a lone @ without hiding the rest", () => {
    const input = openComposer();
    write(input, "@Mary read\n@Jeff wrote\n@");
    expect(screen.getByText("Choose a name after @.")).toBeTruthy();
    expect(captureButton().disabled).toBe(true);
    expect(preview()).toBeTruthy();
  });

  it("stops at ten students and says how many are named", () => {
    const input = openComposer();
    const names = Array.from({ length: 11 }, (_, index) => `@s${index}`).join(" ");
    write(input, `${names} lined up`);
    expect(
      screen.getByText("Capture up to 10 students at a time. This names 11.").className
    ).toContain("text-danger");
    expect(captureButton().disabled).toBe(true);
  });

  it("adds students from the list, together or each on a line", () => {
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
    expect(input.value).toBe("@mary @jeff read aloud\n@nina ");
    expect(input.selectionStart).toBe(input.value.length);
    expect(document.activeElement).toBe(input);
  });
});

describe("a photo with several students", () => {
  const chip = (name: string) => screen.getByRole("button", { name });
  const photosOf = () =>
    onCapture.mock.calls[0][0].map((note) => note.photo?.byteSize ?? null);

  it("goes to nobody until the teacher says who it is for", async () => {
    const input = openComposer();
    write(input, "@Mary @Jeff built towers\n@Nina drew one");
    await choosePhoto();
    expect(
      screen.getByRole("group", { name: "Who is this photo for?" })
    ).toBeTruthy();
    for (const name of ["Mary", "Jeff", "Nina", "Everyone"]) {
      expect(chip(name).getAttribute("aria-pressed")).toBe("false");
    }
    expect(screen.getByText("Choose who the photo is for.")).toBeTruthy();
    expect(captureButton().disabled).toBe(true);

    fireEvent.click(chip("Nina"));
    expect(within(preview()!).getAllByRole("img", { name: "with the photo" })).toHaveLength(1);
    fireEvent.click(captureButton());
    expect(photosOf()).toEqual([null, null, 3]);
  });

  it("goes to everyone only when the teacher says so", async () => {
    const input = openComposer();
    write(input, "@Mary @Jeff built towers");
    await choosePhoto();
    fireEvent.click(chip("Everyone"));
    expect(chip("Mary").getAttribute("aria-pressed")).toBe("true");

    // Someone named afterwards was not part of that choice.
    write(input, "@Mary @Jeff built towers\n@Nina watched");
    expect(chip("Everyone").getAttribute("aria-pressed")).toBe("false");
    expect(chip("Nina").getAttribute("aria-pressed")).toBe("false");
    fireEvent.click(captureButton());
    expect(photosOf()).toEqual([3, 3, null]);
  });

  it("is asked about again when the student it was for is gone, or it is replaced", async () => {
    const input = openComposer();
    write(input, "@Mary built\n@Jeff drew\n@Nina wrote");
    await choosePhoto();
    fireEvent.click(chip("Jeff"));
    expect(captureButton().disabled).toBe(false);
    write(input, "@Mary built\n@Nina wrote");
    expect(captureButton().disabled).toBe(true);

    fireEvent.click(chip("Mary"));
    expect(captureButton().disabled).toBe(false);
    mocks.normalizeEvidencePhoto.mockResolvedValue({
      success: true,
      photo: { ...photo, byteSize: 5 },
    });
    await choosePhoto();
    await vi.waitFor(() => expect(captureButton().disabled).toBe(true));
  });

  it("does not pass to whoever is left when the student it was for goes", async () => {
    const input = openComposer();
    write(input, "@Mary built a tower\n@Jeff drew it");
    await choosePhoto();
    fireEvent.click(chip("Jeff"));
    write(input, "@Mary built a tower");
    expect(captureButton().disabled).toBe(true);
    expect(screen.getByText("Choose who the photo is for.")).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Everyone" })).toBeNull();

    // Naming Jeff again keeps the choice that was made for him.
    write(input, "@Mary built a tower\n@Jeff drew it");
    expect(chip("Jeff").getAttribute("aria-pressed")).toBe("true");

    write(input, "@Mary built a tower");
    fireEvent.click(chip("Mary"));
    fireEvent.click(captureButton());
    expect(photosOf()).toEqual([3]);
  });

  it("goes with the only student named, as before", async () => {
    const input = openComposer();
    write(input, "@Mary built a tower");
    await choosePhoto();
    expect(screen.queryByRole("group", { name: "Who is this photo for?" })).toBeNull();
    fireEvent.click(captureButton());
    expect(photosOf()).toEqual([3]);
  });
});
