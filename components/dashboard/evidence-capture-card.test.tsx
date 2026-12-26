// @vitest-environment jsdom

import { useState, type ComponentProps } from "react";
import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({ normalizeEvidencePhoto: vi.fn() }));
vi.mock("@/lib/evidence/photo-draft-storage", async (importOriginal) => {
  const original = await importOriginal<
    typeof import("@/lib/evidence/photo-draft-storage")
  >();
  return { ...original, normalizeEvidencePhoto: mocks.normalizeEvidencePhoto };
});
import { buildNoteDraft } from "@/lib/note-processing/build-note-draft";
import { EvidenceCaptureCard } from "./evidence-capture-card";

const roster = [
  {
    id: "student_mary",
    displayName: "Mary",
    mentionHandle: "mary",
    classGroupName: "Reading",
  },
];

const draft = buildNoteDraft(
  "@Mary used a reading strategy independently #reading"
);

type CaptureHarnessProps = Partial<ComponentProps<typeof EvidenceCaptureCard>>;

function CaptureHarness(props: CaptureHarnessProps) {
  return (
    <EvidenceCaptureCard
      draft={draft}
      workspaceCreatedAt="2026-06-01T12:00:00.000Z"
      rosterStudents={roster}
      classGroups={[{ id: "class_reading", name: "Reading" }]}
      onValidate={vi.fn().mockResolvedValue({
        success: true,
        evidenceId: "evidence_1",
        isFirstWorkspaceEvidence: false,
      })}
      onDelete={vi.fn()}
      onSaved={vi.fn()}
      onCreateStudent={vi.fn()}
      {...props}
    />
  );
}

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

describe("EvidenceCaptureCard review flow", () => {
  it("pauses the review and confirms before deleting a draft", async () => {
    const onDelete = vi.fn();
    render(<CaptureHarness onDelete={onDelete} />);

    fireEvent.click(screen.getByRole("button", { name: "Delete draft" }));
    expect(screen.getByRole("heading", { name: "Mary" })).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Approve and save" })).toBeNull();

    const confirmation = screen.getByRole("alertdialog", {
      name: "Confirm draft deletion",
    });
    expect(
      within(confirmation).getByText(/removed from this browser/i)
    ).toBeTruthy();
    expect(onDelete).not.toHaveBeenCalled();

    const confirmButton = within(confirmation).getByRole("button", {
      name: "Delete this draft",
    });
    expect(document.activeElement).toBe(confirmButton);

    fireEvent.keyDown(confirmButton, { key: "Escape" });
    expect(
      screen.queryByRole("alertdialog", { name: "Confirm draft deletion" })
    ).toBeNull();
    const deleteButton = screen.getByRole("button", { name: "Delete draft" });
    await waitFor(() => expect(document.activeElement).toBe(deleteButton));
    expect(screen.getByRole("button", { name: "Approve and save" })).toBeTruthy();

    fireEvent.click(deleteButton);
    fireEvent.click(
      within(
        screen.getByRole("alertdialog", { name: "Confirm draft deletion" })
      ).getByRole("button", { name: "Delete this draft" })
    );

    expect(onDelete).toHaveBeenCalledOnce();
  });

  it("keeps a missing restored photo visible and blocks save until it is resolved", () => {
    const onPhotoRemove = vi.fn();
    render(
      <CaptureHarness
        photoMissing
        photoRecoveryWarning="The draft photo could not be restored. Choose it again before saving."
        onPhotoRemove={onPhotoRemove}
      />
    );

    expect(screen.getByRole("alert").textContent).toContain(
      "The draft photo could not be restored."
    );
    expect(screen.getByRole("button", { name: "Choose photo again" })).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Approve and save" })).toBeNull();

    fireEvent.click(screen.getByRole("button", { name: "Continue without photo" }));
    expect(onPhotoRemove).toHaveBeenCalledOnce();
  });

  it("keeps the proxied review photo input out of the tab order", () => {
    const inputClick = vi.spyOn(HTMLInputElement.prototype, "click");
    render(
      <CaptureHarness
        photoMissing
        photoRecoveryWarning="Choose the photo again before saving."
      />
    );

    const input = screen.getByLabelText("Choose photo evidence again");
    expect(input.getAttribute("tabindex")).toBe("-1");
    const replaceButton = screen.getByRole("button", {
      name: "Choose photo again",
    });
    expect((replaceButton as HTMLButtonElement).disabled).toBe(false);
    fireEvent.click(replaceButton);
    expect(inputClick).toHaveBeenCalled();
  });

  it("waits for replacement persistence and submits the reviewed photo snapshot", async () => {
    let finishPersistence: (() => void) | undefined;
    const persistence = new Promise<void>((resolve) => {
      finishPersistence = resolve;
    });
    const oldPhoto = {
      blob: new Blob([new Uint8Array([1])], { type: "image/webp" }),
      contentType: "image/webp" as const,
      byteSize: 1,
      width: 100,
      height: 80,
    };
    const replacementPhoto = {
      ...oldPhoto,
      blob: new Blob([new Uint8Array([2])], { type: "image/webp" }),
    };
    const onValidate = vi.fn().mockResolvedValue({
      success: true,
      evidenceId: "evidence_1",
      isFirstWorkspaceEvidence: false,
    });
    mocks.normalizeEvidencePhoto.mockResolvedValue({
      success: true,
      photo: replacementPhoto,
    });
    Object.defineProperty(URL, "createObjectURL", {
      configurable: true,
      value: vi.fn(() => "blob:preview"),
    });
    Object.defineProperty(URL, "revokeObjectURL", {
      configurable: true,
      value: vi.fn(),
    });

    function PhotoHarness() {
      const [photo, setPhoto] = useState(oldPhoto);
      return (
        <CaptureHarness
          photo={photo}
          onValidate={onValidate}
          onPhotoChange={async (nextPhoto) => {
            await persistence;
            setPhoto(nextPhoto);
          }}
        />
      );
    }

    render(<PhotoHarness />);
    fireEvent.change(screen.getByLabelText("Replace photo evidence"), {
      target: {
        files: [new File([new Uint8Array([9])], "replacement.png", { type: "image/png" })],
      },
    });

    const saveButton = screen.getByRole("button", { name: "Approve and save" });
    expect((saveButton as HTMLButtonElement).disabled).toBe(true);
    expect(onValidate).not.toHaveBeenCalled();

    finishPersistence?.();
    await vi.waitFor(() =>
      expect((saveButton as HTMLButtonElement).disabled).toBe(false)
    );
    fireEvent.click(saveButton);

    await vi.waitFor(() => expect(onValidate).toHaveBeenCalledOnce());
    expect(onValidate.mock.calls[0][1]).toBe(replacementPhoto);
  });
});
