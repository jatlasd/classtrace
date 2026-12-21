// @vitest-environment jsdom

import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { DistrictOperations } from "./district-operations";

const mocks = vi.hoisted(() => ({
  review: vi.fn(),
  remove: vi.fn(),
  link: vi.fn(),
  details: vi.fn(),
  lookup: vi.fn(),
  lifecycle: vi.fn(),
  history: vi.fn(),
  invite: vi.fn(),
}));
vi.mock("@/actions/districts", () => ({
  reviewDistrictAction: mocks.review,
  deleteDistrictDataAction: mocks.remove,
  districtDetailsAction: mocks.details,
  lookupTeacherAction: mocks.lookup,
  districtLifecycleAction: mocks.lifecycle,
  districtHistoryAction: mocks.history,
  inviteTeacherAction: mocks.invite,
  changeMembershipAction: mocks.link,
  createDistrictAction: vi.fn(),
}));

const first = { id: "one", name: "First", archivedAt: null, terminatedAt: null };
const details = {
  ...first,
  invitations: [],
  members: [
    {
      id: "workspace",
      label: "Stacy · stacy@example.test",
      email: "stacy@example.test",
      targetClerkUserId: "teacher",
      createdAt: new Date(),
      closedAt: null,
      _count: { classGroups: 2, rosterStudents: 5, evidenceRecords: 10, evidencePhotos: 4 },
    },
  ],
};
const review = {
  activeCount: 1,
  invitationCount: 0,
  ...first,
  previewId: "review",
  workspaceIds: ["workspace"],
  counts: { classGroupCount: 2, rosterStudentCount: 5, evidenceRecordCount: 10, evidencePhotoCount: 4 },
};

function fill(label: string, value: string) {
  fireEvent.change(screen.getByLabelText(label), { target: { value } });
}
function click(name: string) {
  fireEvent.click(screen.getByRole("button", { name }));
}

beforeEach(async () => {
  vi.resetAllMocks();
  mocks.details.mockResolvedValue({ success: true, details });
  mocks.review.mockResolvedValue({ success: true, review, details });
  render(<DistrictOperations districts={[first, { ...first, id: "two", name: "Second" }]} />);
  await act(async () => click("First Active"));
  await screen.findByText("Teachers");
});
afterEach(cleanup);

describe("district operations", () => {
  it("keeps filtering local and opens only the selected task", async () => {
    fill("Search districts", "second");
    expect(screen.queryByRole("button", { name: "First Active" })).toBeNull();
    expect(screen.getByRole("button", { name: "Second Active" })).toBeTruthy();
    fill("Find a teacher", "missing");
    expect(screen.getByText("No matching teachers.")).toBeTruthy();
    expect(mocks.review).not.toHaveBeenCalled();
    click("Data & status");
    await act(async () => fireEvent.click(screen.getByText("Archive district")));
    expect(screen.queryByText("Download district ZIP")).toBeNull();
    fill("Type ARCHIVE First", "ARCHIVE First");
    click("Teachers");
    click("Data & status");
    expect(screen.queryByLabelText("Type ARCHIVE First")).toBeNull();
    expect(mocks.lifecycle).not.toHaveBeenCalled();
  });

  it("requires a review and separate exact phrases, clearing both when the target changes", async () => {
    expect(screen.queryByText("Download district ZIP")).toBeNull();
    click("Data & status");
    await act(async () => fireEvent.click(screen.getByText("Export district data")));
    await screen.findByText("Download district ZIP");
    const download = screen.getByText("Download district ZIP");
    expect(download.hasAttribute("disabled")).toBe(true);
    fill("Type EXPORT First", "EXPORT First");
    expect(download.hasAttribute("disabled")).toBe(false);
    expect(download.closest("form")?.method).toBe("post");
    expect(download.closest("form")?.getAttribute("action")).toBe("/operator/districts/export");
    click("All operations");
    await act(async () => fireEvent.click(screen.getByText("Permanently delete data")));
    const remove = screen.getByText("Permanently delete data");
    fill("Type DELETE First", "DELETE first");
    expect(remove.hasAttribute("disabled")).toBe(true);
    await act(async () => click("Second Active"));
    expect(screen.queryByLabelText("Type DELETE First")).toBeNull();
    expect(screen.queryByText("Download district ZIP")).toBeNull();
  });

  it("submits only the reviewed target, then requires another review even on failure", async () => {
    mocks.remove.mockResolvedValue({ success: false, error: "Review again." });
    click("Data & status");
    await act(async () => fireEvent.click(screen.getByText("Export district data")));
    await screen.findByText("Download district ZIP");
    click("All operations");
    await act(async () => fireEvent.click(screen.getByText("Permanently delete data")));
    fill("Type DELETE First", "DELETE First");
    click("Permanently delete data");
    expect((await screen.findByRole("alert")).textContent).toBe("Review again.");
    expect(mocks.remove).toHaveBeenCalledWith({
      districtId: "one",
      previewId: "review",
      confirmation: "DELETE First",
    });
    expect(screen.queryByLabelText("Type DELETE First")).toBeNull();
  });

  it("clears the review when explicitly changing membership", async () => {
    mocks.link.mockResolvedValue({ success: true });
    click("Data & status");
    await act(async () => fireEvent.click(screen.getByText("Export district data")));
    await screen.findByText("Download district ZIP");
    click("Teachers");
    fireEvent.click(screen.getByText("Stacy · stacy@example.test"));
    fireEvent.click(screen.getByText("End assignment"));
    fill("Type First to end access for Stacy · stacy@example.test", "First");
    click("End teacher access");
    await screen.findByText("Assignment ended. Records retained.");
    expect(mocks.link).toHaveBeenCalledWith({
      source: { id: "one", name: "First" },
      destination: null,
      targetClerkUserId: "teacher",
      workspaceId: "workspace",
      confirmation: "First",
    });
    expect(screen.queryByText("Download district ZIP")).toBeNull();
  });

  it("looks up teachers, discloses history retention and transfers without manual IDs", async () => {
    const account = {
      source: { id: "two", name: "Second" },
      targetClerkUserId: "other",
      workspaceId: "other-ws",
      name: "Jeff",
    };
    const email = "jeff@example.test";
    mocks.lookup.mockResolvedValue({ success: true, teacher: { email, account } });
    mocks.link.mockResolvedValue({ success: true });
    click("Add teacher");
    fill("Teacher email", email);
    await act(async () => click("Find teacher"));
    expect(mocks.lookup).toHaveBeenCalledWith(email);
    await screen.findByText("Second → First");
    expect(screen.getByText(/All records stay there/)).toBeTruthy();
    expect(screen.queryByText("other-ws")).toBeNull();
    fill("Type First", "First");
    click("Transfer teacher");
    await screen.findByText(/assigned to a fresh workspace/);
    expect(mocks.link).toHaveBeenCalledWith({
      ...account,
      email,
      destination: { id: "one", name: "First" },
      confirmation: "First",
    });
  });

  it("supports direct transfer from the source roster", async () => {
    mocks.link.mockResolvedValue({ success: true });
    fireEvent.click(screen.getByText("Stacy · stacy@example.test"));
    fireEvent.click(screen.getByText("Transfer to another district"));
    fill("Destination for Stacy · stacy@example.test", "two");
    fill("Type Second", "Second");
    click("Confirm transfer");
    await screen.findByText("Teacher transferred. Records retained.");
    expect(mocks.link).toHaveBeenCalledWith({
      source: { id: "one", name: "First" },
      destination: { id: "two", name: "Second" },
      workspaceId: "workspace",
      targetClerkUserId: "teacher",
      email: "stacy@example.test",
      confirmation: "Second",
    });
  });

  it("offers an invitation for a new account and discards it on email change", async () => {
    const email = "new@example.test";
    mocks.lookup.mockResolvedValue({ success: true, teacher: { email, account: null } });
    click("Add teacher");
    fill("Teacher email", email);
    await act(async () => click("Find teacher"));
    expect(mocks.lookup).toHaveBeenCalledWith(email);
    await screen.findByText("Send invitation");
    fill("Teacher email", "changed@example.test");
    expect(screen.queryByText("Send invitation")).toBeNull();
    expect(mocks.invite).not.toHaveBeenCalled();
  });

  it("requires exact termination and leaves readable history with no privileged controls", async () => {
    mocks.lifecycle.mockResolvedValue({ success: true, revoked: true });
    mocks.details.mockResolvedValue({
      success: true,
      details: { ...details, members: [], terminatedAt: new Date() },
    });
    mocks.history.mockResolvedValue({
      success: true,
      history: {
        entries: [
          {
            id: "event",
            operator: "Operator",
            action: "TERMINATE",
            outcome: "SUCCEEDED",
            createdAt: new Date(),
          },
        ],
      },
    });
    click("Data & status");
    await act(async () => fireEvent.click(screen.getByText("Terminate district")));
    fill("Type TERMINATE First", "DELETE First");
    expect(screen.getByText("Terminate district").hasAttribute("disabled")).toBe(true);
    fill("Type TERMINATE First", "TERMINATE First");
    click("Terminate district");
    await screen.findByText(/Only district identity and audit history remain/);
    expect(mocks.lifecycle).toHaveBeenCalledWith(
      { districtId: "one", previewId: "review", confirmation: "TERMINATE First" },
      "TERMINATE"
    );
    expect(screen.queryByText("Find teacher")).toBeNull();
    expect(screen.queryByText("Review district data")).toBeNull();

    await screen.findByText("Termination · succeeded");
  });
});
