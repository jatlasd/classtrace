// @vitest-environment jsdom

import type { ComponentProps } from "react";
import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({ normalizeEvidencePhoto: vi.fn() }));
vi.mock("@/lib/evidence/normalize-evidence-photo", () => ({
  normalizeEvidencePhoto: mocks.normalizeEvidencePhoto,
}));
import { createDraftContent } from "@/lib/drafts/draft-content";
import { describeDraft } from "@/lib/drafts/draft-review";
import type { OpenDraft } from "@/lib/drafts/draft-store";
import { EvidenceCaptureCard } from "./evidence-capture-card";

const roster = ["Mary", "Jeff"].map((displayName) => ({
  id: `student_${displayName.toLowerCase()}`,
  displayName,
  mentionHandle: displayName.toLowerCase(),
  classGroupName: "Reading",
}));
const capturedAt = new Date(2026, 5, 16, 10).getTime();
const content = createDraftContent({
  rawNote: "@Mary used a reading strategy independently #reading",
  capturedAt,
  rosterStudentId: "student_mary",
  photoId: null,
});
const photo = {
  blob: new Blob([new Uint8Array([1])], { type: "image/webp" }),
  contentType: "image/webp" as const,
  byteSize: 1,
  width: 100,
  height: 80,
};

type CardProps = ComponentProps<typeof EvidenceCaptureCard>;

function CardHarness({
  draft: changes,
  ...props
}: Partial<Omit<CardProps, "draft">> & { draft?: Partial<OpenDraft> }) {
  const draft: OpenDraft = {
    id: "draft_1",
    capturedAt,
    expiresAt: capturedAt + 7 * 86_400_000,
    content,
    edit: null,
    photoState: "none",
    photoAtRisk: false,
    isPhotoWaiting: false,
    sync: "saved",
    syncError: "",
    isApproving: false,
    approvalError: "",
    endedAs: null,
    remoteChanges: 0,
    ...changes,
  };
  return (
    <EvidenceCaptureCard
      draft={draft}
      review={describeDraft(draft.content, {
        roster,
        photo: draft.photoState,
        earliestDate: "2026-06-01",
      })}
      timestamp="10:00 AM"
      earliestDate="2026-06-01"
      rosterStudents={roster}
      classGroups={[{ id: "class_reading", name: "Reading" }]}
      isChangingStudent={false}
      onChange={vi.fn()}
      onPhotoChange={vi.fn()}
      onCancelChanges={vi.fn()}
      onSaveChanges={vi.fn()}
      onChangingStudentChange={vi.fn()}
      onApprove={vi.fn()}
      onSaved={vi.fn()}
      onCreateStudent={vi.fn()}
      isOneOfTwoVersions={false}
      onKeepAsNew={vi.fn()}
      onDelete={vi.fn()}
      {...props}
    />
  );
}

const photoContent = { ...content, photoId: "photo_1" };

beforeEach(() => {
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
  vi.restoreAllMocks();
});

describe("EvidenceCaptureCard", () => {
  it("pauses the review and confirms before deleting a draft everywhere", async () => {
    const onDelete = vi.fn();
    render(<CardHarness onDelete={onDelete} />);

    fireEvent.click(screen.getByRole("button", { name: "Delete draft" }));
    expect(screen.getByRole("heading", { name: "Mary" })).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Approve and save" })).toBeNull();

    const confirmation = screen.getByRole("alertdialog", {
      name: "Confirm draft deletion",
    });
    expect(within(confirmation).getByText(/from all your devices/)).toBeTruthy();
    const confirmButton = within(confirmation).getByRole("button", {
      name: "Delete this draft",
    });
    expect(document.activeElement).toBe(confirmButton);

    fireEvent.keyDown(confirmButton, { key: "Escape" });
    expect(screen.queryByRole("alertdialog")).toBeNull();
    const deleteButton = screen.getByRole("button", { name: "Delete draft" });
    await waitFor(() => expect(document.activeElement).toBe(deleteButton));
    expect(screen.getByRole("button", { name: "Approve and save" })).toBeTruthy();
    expect(onDelete).not.toHaveBeenCalled();

    fireEvent.click(deleteButton);
    fireEvent.click(screen.getByRole("button", { name: "Delete this draft" }));
    expect(onDelete).toHaveBeenCalledOnce();
  });

  it("blocks approval until the teacher settles a photo on another device", () => {
    const inputClick = vi.spyOn(HTMLInputElement.prototype, "click");
    const onPhotoChange = vi.fn();
    render(
      <CardHarness
        draft={{ content: photoContent, photoState: "elsewhere" }}
        onPhotoChange={onPhotoChange}
      />
    );

    expect(
      screen.getByText("This draft’s photo has not arrived yet.")
    ).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Approve and save" })).toBeNull();

    const input = screen.getByLabelText("Choose photo evidence again");
    expect(input.getAttribute("tabindex")).toBe("-1");
    fireEvent.click(screen.getByRole("button", { name: "Choose photo again" }));
    expect(inputClick).toHaveBeenCalled();

    fireEvent.click(screen.getByRole("button", { name: "Continue without photo" }));
    expect(onPhotoChange).toHaveBeenCalledExactlyOnceWith(null);
  });

  it("does not offer to continue without a photo that is all there is", () => {
    render(
      <CardHarness
        draft={{
          content: { ...photoContent, rawNote: "", evidenceNote: "" },
          photoState: "elsewhere",
        }}
      />
    );
    expect(screen.queryByRole("button", { name: "Continue without photo" })).toBeNull();
  });

  it("warns when the browser could not store the photo", () => {
    render(
      <CardHarness
        draft={{
          content: photoContent,
          photoState: "ready",
          photo,
          photoAtRisk: true,
        }}
      />
    );
    expect(screen.getByRole("alert").textContent).toMatch(
      /could not store the photo/
    );
  });

  it("waits for a replacement photo before it can be approved", async () => {
    let finishProcessing: (result: unknown) => void = () => undefined;
    mocks.normalizeEvidencePhoto.mockReturnValue(
      new Promise((resolve) => {
        finishProcessing = resolve;
      })
    );
    const replacement = { ...photo, byteSize: 2 };
    const onPhotoChange = vi.fn();
    const onApprove = vi.fn();
    render(
      <CardHarness
        draft={{ content: photoContent, photoState: "ready", photo }}
        onApprove={onApprove}
        onPhotoChange={onPhotoChange}
      />
    );
    fireEvent.change(screen.getByLabelText("Replace photo evidence"), {
      target: {
        files: [new File([new Uint8Array([9])], "new.png", { type: "image/png" })],
      },
    });

    const save = screen.getByRole("button", { name: "Approve and save" });
    expect(save).toHaveProperty("disabled", true);
    fireEvent.click(save);
    expect(onApprove).not.toHaveBeenCalled();

    finishProcessing({ success: true, photo: replacement });
    await waitFor(() =>
      expect(onPhotoChange).toHaveBeenCalledExactlyOnceWith(replacement)
    );
    expect(save).toHaveProperty("disabled", false);
  });

  it("shows unsaved changes instead of the saved draft, and only offers to settle them", () => {
    const onSaveChanges = vi.fn();
    const onCancelChanges = vi.fn();
    render(
      <CardHarness
        draft={{
          edit: {
            content: { ...content, evidenceNote: "Not saved yet." },
            photoState: "none",
            changedElsewhere: true,
          },
        }}
        onSaveChanges={onSaveChanges}
        onCancelChanges={onCancelChanges}
      />
    );
    expect(screen.getByText("Not saved yet.")).toBeTruthy();
    expect(screen.getByText(/Saving your changes will keep both versions/)).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Approve and save" })).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Save changes" }));
    expect(onSaveChanges).toHaveBeenCalledOnce();
    // The pressed button goes away, so focus moves to the record.
    expect(document.activeElement).toBe(screen.getByRole("heading", { name: "Mary" }));
    fireEvent.click(screen.getByRole("button", { name: "Cancel" }));
    expect(onCancelChanges).toHaveBeenCalledOnce();
  });

  it("stays locked while an approval runs, wherever it was started", () => {
    render(<CardHarness draft={{ isApproving: true }} />);
    expect(screen.getByRole("button", { name: "Saving evidence…" })).toHaveProperty("disabled", true);
    expect(screen.getByRole("button", { name: "Edit note" })).toHaveProperty("disabled", true);
    expect(screen.getByRole("button", { name: "Delete draft" })).toHaveProperty("disabled", true);
  });

  it("says when a draft is one of two versions, and still allows approval", () => {
    const { rerender } = render(<CardHarness isOneOfTwoVersions />);
    expect(screen.getByText(/both versions were kept/)).toBeTruthy();
    expect(
      screen.getByRole("button", { name: "Approve and save" })
    ).toHaveProperty("disabled", false);

    rerender(<CardHarness />);
    expect(screen.queryByText(/both versions were kept/)).toBeNull();
  });

  it.each([
    ["approved", "Already approved"],
    ["discarded", "Deleted on another device"],
    ["expired", "No longer in your account"],
  ] as const)(
    "offers to keep work left on a draft that was %s",
    (endedAs, title) => {
      const onKeepAsNew = vi.fn();
      const onDelete = vi.fn();
      render(
        <CardHarness
          draft={{ endedAs, content: { ...content, evidenceNote: "Unsent." } }}
          onKeepAsNew={onKeepAsNew}
          onDelete={onDelete}
        />
      );

      const decision = screen.getByRole("region", { name: title });
      expect(within(decision).getByText("Unsent.")).toBeTruthy();
      expect(screen.queryByRole("button", { name: "Approve and save" })).toBeNull();
      expect(screen.queryByRole("button", { name: "Delete draft" })).toBeNull();

      fireEvent.click(
        within(decision).getByRole("button", { name: "Keep as a new draft" })
      );
      expect(onKeepAsNew).toHaveBeenCalledOnce();
      fireEvent.click(
        within(decision).getByRole("button", { name: "Delete these changes" })
      );
      expect(onDelete).toHaveBeenCalledOnce();
    }
  );
});
