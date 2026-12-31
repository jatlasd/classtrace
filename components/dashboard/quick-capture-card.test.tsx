// @vitest-environment jsdom

import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({ normalizeEvidencePhoto: vi.fn() }));
vi.mock("@/lib/evidence/normalize-evidence-photo", () => ({
  normalizeEvidencePhoto: mocks.normalizeEvidencePhoto,
}));
import { INPUT_LIMITS } from "@/lib/validation/input-limits";
import { QuickCaptureCard } from "./quick-capture-card";

const roster = [
  {
    id: "student_mary",
    displayName: "Mary",
    mentionHandle: "mary",
    classGroupName: "Reading",
  },
];

let workspaceId: string;

beforeEach(() => {
  // Unfinished work belongs to the workspace, so each test starts with none.
  workspaceId = crypto.randomUUID();
  mocks.normalizeEvidencePhoto.mockResolvedValue({
    success: true,
    photo: {
      blob: new Blob([new Uint8Array([1, 2, 3])], { type: "image/webp" }),
      contentType: "image/webp",
      byteSize: 3,
      width: 100,
      height: 80,
    },
  });
  Object.defineProperty(URL, "createObjectURL", {
    configurable: true,
    value: vi.fn(() => "blob:preview"),
  });
  Object.defineProperty(URL, "revokeObjectURL", {
    configurable: true,
    value: vi.fn(),
  });
});

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe("QuickCaptureCard mentions editor", () => {
  it("keeps capture unavailable until the page is ready", () => {
    render(
      <QuickCaptureCard
        workspaceId={workspaceId}
        disabled
        rosterStudents={roster}
        onCapture={vi.fn()}
      />
    );

    expect((screen.getByLabelText("What happened?") as HTMLTextAreaElement).disabled).toBe(
      true
    );
    expect(
      (screen.getByRole("button", { name: "Capture" }) as HTMLButtonElement)
        .disabled
    ).toBe(true);
    expect(screen.getByText("Opening capture…")).toBeTruthy();
    expect(
      screen.getByRole("button", { name: "Take photo with camera" })
    ).toBeTruthy();
    expect(
      screen.getByRole("button", { name: "Choose photo from library" })
    ).toBeTruthy();
  });

  it("keeps the input and highlight layers on identical text metrics", () => {
    render(
      <QuickCaptureCard
        workspaceId={workspaceId}
        rosterStudents={roster}
        onCapture={vi.fn()}
      />
    );
    const input = screen.getByLabelText("What happened?") as HTMLTextAreaElement;
    const highlighter = input.previousElementSibling as HTMLDivElement;

    for (const property of [
      "boxSizing",
      "width",
      "margin",
      "padding",
      "border",
      "fontFamily",
      "fontSize",
      "fontWeight",
      "lineHeight",
      "letterSpacing",
      "textAlign",
      "whiteSpace",
      "overflowWrap",
      "wordBreak",
    ] as const) {
      expect(input.style[property]).toBe(highlighter.style[property]);
    }

    expect(input.style.border).toBe("0px");
    expect(input.style.lineHeight).toBe("28px");
  });

  it("needs no @ name when the student is already known", () => {
    const onCapture = vi.fn();
    render(
      <QuickCaptureCard
        workspaceId={workspaceId}
        rosterStudents={roster}
        student={roster[0]}
        onCapture={onCapture}
      />
    );

    const input = screen.getByLabelText("What happened with Mary?");
    expect(input).toHaveProperty("value", "");
    expect(screen.queryByRole("combobox", { name: "Choose a student" })).toBeNull();
    const button = screen.getByRole("button", { name: "Capture" });
    expect(button).toHaveProperty("disabled", true);

    fireEvent.change(input, { target: { value: "Read two pages #reading" } });
    fireEvent.click(button);
    expect(onCapture).toHaveBeenCalledExactlyOnceWith([
      {
        rawNote: "Read two pages #reading",
        students: { status: "resolved_one_student", student: roster[0] },
        photo: undefined,
      },
    ]);
  });

  it.each(["@stacy", "@nobody"])(
    "refuses %s in a capture that belongs to someone else",
    (mention) => {
      render(
        <QuickCaptureCard
          workspaceId={workspaceId}
          rosterStudents={roster}
          student={roster[0]}
          onCapture={vi.fn()}
        />
      );
      const input = screen.getByLabelText("What happened with Mary?");
      fireEvent.change(input, { target: { value: `helped ${mention} read` } });
      expect(
        screen.getByText("This capture is only for Mary. Remove the other @ name.").className
      ).toContain("text-danger");
      expect(screen.getByRole("button", { name: "Capture" })).toHaveProperty("disabled", true);

      fireEvent.change(input, { target: { value: "@mary read aloud" } });
      expect(screen.getByRole("button", { name: "Capture" })).toHaveProperty("disabled", false);
    }
  );

  it("attaches a roster student to a sentence already in progress and resets for the next capture", async () => {
    const onCapture = vi.fn();
    render(
      <QuickCaptureCard
        workspaceId={workspaceId}
        rosterStudents={roster}
        onCapture={onCapture}
      />
    );
    const input = screen.getByLabelText("What happened?");
    fireEvent.change(input, { target: { value: "Read two pages #reading" } });
    fireEvent.change(screen.getByRole("combobox", { name: "Choose a student" }), {
      target: { value: "student_mary" },
    });
    expect(input).toHaveProperty("value", "@mary Read two pages #reading");
    expect(document.activeElement).toBe(input);
    fireEvent.keyDown(input, { key: "Enter", ctrlKey: true });
    await waitFor(() => expect(input).toHaveProperty("value", ""));
    expect(onCapture).toHaveBeenCalledOnce();
    expect(onCapture).toHaveBeenCalledWith([
      {
        rawNote: "@mary Read two pages #reading",
        students: { status: "resolved_one_student", student: roster[0] },
        photo: undefined,
      },
    ]);
    expect(screen.getByRole("combobox", { name: "Choose a student" })).toBeTruthy();
  });

  it("selects a mention without changing its text width", async () => {
    const { container } = render(
      <QuickCaptureCard
        workspaceId={workspaceId}
        rosterStudents={roster}
        onCapture={vi.fn()}
      />
    );
    const input = screen.getByLabelText("What happened?") as HTMLTextAreaElement;

    fireEvent.change(input, { target: { value: "@ma" } });
    input.setSelectionRange(3, 3);
    fireEvent.select(input);
    fireEvent.click(await screen.findByRole("option", { name: "Mary" }));

    const mention = await waitFor(() => {
      const element = container.querySelector(".quick-capture-mentions strong");
      expect(element).toBeTruthy();
      return element;
    });
    expect(mention).toBeTruthy();
    expect((mention as HTMLElement).style.fontWeight).toBe("inherit");
    expect((mention as HTMLElement).style.backgroundColor).toContain("var(--live-soft)");
  });

  it("captures the written tag with the shortcut while suggestions are open", async () => {
    const onCapture = vi.fn();
    render(
      <QuickCaptureCard
        workspaceId={workspaceId}
        rosterStudents={roster}
        tagSuggestions={["reading"]}
        onCapture={onCapture}
      />
    );
    const input = screen.getByLabelText("What happened?") as HTMLTextAreaElement;
    input.focus();
    fireEvent.change(input, { target: { value: "@Mary practiced #re" } });
    input.setSelectionRange(input.value.length, input.value.length);
    fireEvent.select(input);
    expect(await screen.findByRole("option", { name: "reading" })).toBeTruthy();
    fireEvent.keyDown(input, { key: "Enter", keyCode: 13, metaKey: true });
    await waitFor(() => expect(input.value).toBe(""));
    expect(onCapture).toHaveBeenCalledOnce();
    expect(onCapture.mock.calls[0][0][0].rawNote).toBe("@Mary practiced #re");
    expect(document.activeElement).toBe(input);
    expect(screen.queryByRole("listbox")).toBeNull();
  });

  it("suggests existing workspace tags with prefix matches first", async () => {
    render(
      <QuickCaptureCard
        workspaceId={workspaceId}
        rosterStudents={roster}
        tagSuggestions={["independent", "reflection", "reading"]}
        onCapture={vi.fn()}
      />
    );
    const input = screen.getByLabelText("What happened?") as HTMLTextAreaElement;

    fireEvent.change(input, { target: { value: "@Mary practiced #re" } });
    input.setSelectionRange(input.value.length, input.value.length);
    fireEvent.select(input);

    const options = await screen.findAllByRole("option");
    expect(options.map((option) => option.textContent)).toEqual([
      "reading",
      "reflection",
    ]);

    fireEvent.click(options[0]);
    expect(input.value).toContain("#reading ");
  });

  it("captures one unresolved handle for later review", async () => {
    const onCapture = vi.fn();
    render(
      <QuickCaptureCard
        workspaceId={workspaceId}
        rosterStudents={roster}
        onCapture={onCapture}
      />
    );

    fireEvent.change(screen.getByLabelText("What happened?"), {
      target: { value: "@Stacy completed the task independently." },
    });

    expect(
      await screen.findByText(
        "Ready to capture. You'll resolve @Stacy before saving."
      )
    ).toBeTruthy();
    const captureButton = screen.getByRole("button", { name: "Capture" });
    expect((captureButton as HTMLButtonElement).disabled).toBe(false);
    fireEvent.click(captureButton);

    expect(onCapture).toHaveBeenCalledOnce();
  });

  it("keeps a note that is too long in the composer instead of cutting it", () => {
    const onCapture = vi.fn();
    render(
      <QuickCaptureCard
        workspaceId={workspaceId}
        rosterStudents={roster}
        onCapture={onCapture}
      />
    );
    const input = screen.getByLabelText("What happened?");
    const longNote = `@Mary ${"a".repeat(INPUT_LIMITS.draftNote)}`;
    fireEvent.change(input, { target: { value: longNote } });

    expect(
      screen.getByText("Shorten this to 10,000 characters to capture it.")
    ).toBeTruthy();
    fireEvent.keyDown(input, { key: "Enter", ctrlKey: true });
    expect(onCapture).not.toHaveBeenCalled();
    expect(input).toHaveProperty("value", longNote);
  });

  it("continues to block two students in different parts of a sentence", async () => {
    render(
      <QuickCaptureCard
        workspaceId={workspaceId}
        rosterStudents={roster}
        onCapture={vi.fn()}
      />
    );

    fireEvent.change(screen.getByLabelText("What happened?"), {
      target: { value: "@Mary helped @Stacy with reading." },
    });

    expect(await screen.findByText(/put the names side by side/)).toBeTruthy();
    expect(
      (screen.getByRole("button", { name: "Capture" }) as HTMLButtonElement)
        .disabled
    ).toBe(true);
  });

  it.each(["Choose photo", "Take photo"])(
    "captures a photo-only draft from %s without making a network request",
    async (photoInputLabel) => {
    const onCapture = vi.fn();
    const networkRequest = vi.fn();
    vi.stubGlobal("fetch", networkRequest);
    render(
      <QuickCaptureCard
        workspaceId={workspaceId}
        rosterStudents={roster}
        onCapture={onCapture}
      />
    );

    fireEvent.change(screen.getByLabelText(photoInputLabel, { selector: "input" }), {
      target: {
        files: [new File([new Uint8Array([9])], "work-sample.png", { type: "image/png" })],
      },
    });

    expect(await screen.findByText("Photo ready")).toBeTruthy();
    expect(
      screen.getByRole("button", {
        name: "Expand Selected photo evidence preview",
      })
    ).toBeTruthy();
    const captureButton = screen.getByRole("button", { name: "Capture" });
    expect((captureButton as HTMLButtonElement).disabled).toBe(false);
    fireEvent.click(captureButton);

    await waitFor(() => expect(onCapture).toHaveBeenCalledOnce());
    expect(onCapture.mock.calls[0][0]).toHaveLength(1);
    expect(onCapture.mock.calls[0][0][0].rawNote).toBe("");
    expect(onCapture.mock.calls[0][0][0].photo).toMatchObject({
      contentType: "image/webp",
      byteSize: 3,
    });
    expect(networkRequest).not.toHaveBeenCalled();
    }
  );
});
