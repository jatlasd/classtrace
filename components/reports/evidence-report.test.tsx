// @vitest-environment jsdom

import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { EvidenceReport } from "@/components/reports/evidence-report";
import type { ReportEvidenceRecord } from "@/lib/evidence/evidence-report-summary";

afterEach(cleanup);

const records: ReportEvidenceRecord[] = [
  {
    id: "evidence_1",
    evidenceDate: "2026-05-04T15:00:00.000Z",
    evidenceNote: "Read the passage with two self-corrections.",
    evidenceType: "Progress monitoring",
    topic: "Reading fluency",
    performance: "improving",
    hasPhoto: false,
    tags: ["reading"],
    followUpNeeded: false,
  },
  {
    id: "evidence_2",
    evidenceDate: "2026-06-02T15:00:00.000Z",
    evidenceNote: "Needed counters for subtraction facts.",
    evidenceType: "Academic check-in",
    topic: "Math facts",
    performance: "struggling",
    hasPhoto: false,
    tags: ["math"],
    followUpNeeded: true,
    followUpNotes: "Try the number line next week",
  },
];

function renderReport(
  props: Partial<Parameters<typeof EvidenceReport>[0]> = {}
) {
  return render(
    <EvidenceReport
      back={null}
      title="Mary"
      pageLabel="Mary, evidence report"
      records={records}
      {...props}
    />
  );
}

const summary = () => screen.getByRole("region", { name: "Summary" });
const evidence = () => screen.getByRole("region", { name: "Evidence" });

const groupHeadings = () =>
  within(evidence())
    .getAllByRole("heading", { level: 2 })
    .map((heading) => heading.textContent);

const printButton = () =>
  screen.getByRole<HTMLButtonElement>("button", { name: "Print or save as PDF" });

describe("EvidenceReport", () => {
  it("shows the sheet as it will print, with its follow-ups and counts", () => {
    const print = vi.spyOn(window, "print").mockImplementation(() => {});
    renderReport();

    expect(summary().textContent).toContain("2 teacher-approved entries");
    expect(summary().textContent).toContain("May 4 to Jun 2, 2026");
    expect(within(summary()).getByText("Try the number line next week")).toBeTruthy();
    const counts = screen.getByRole("region", { name: "Entry counts" });
    expect(within(counts).getByText("#reading").textContent).toMatch(/#reading\s+\(1\)/);
    fireEvent.click(printButton());
    expect(print).toHaveBeenCalledOnce();
    print.mockRestore();
  });

  it("regroups the evidence by type and topic", () => {
    renderReport();
    expect(groupHeadings()).toEqual(["May 2026", "June 2026"]);
    fireEvent.click(screen.getByRole("radio", { name: "Type" }));
    expect(groupHeadings()).toEqual(["Academic check-in", "Progress monitoring"]);
    fireEvent.click(screen.getByRole("radio", { name: "Topic" }));
    expect(groupHeadings()).toEqual(["Math facts", "Reading fluency"]);
  });

  it("leaves an unticked entry out of the print and says so on the sheet", () => {
    renderReport();
    const checkbox = screen.getByRole("checkbox", {
      name: "Include entry from June 2, 2026",
    });
    fireEvent.click(checkbox);

    expect(screen.getByText("1 of 2 entries included.")).toBeTruthy();
    expect(summary().textContent).toContain("1 teacher-approved entry");
    expect(summary().textContent).toContain("1 left out");
    expect(within(summary()).queryByText("Try the number line next week")).toBeNull();
    const counts = screen.getByRole("region", { name: "Entry counts" });
    expect(within(counts).queryByText("#math")).toBeNull();
    expect(checkbox.closest("li")?.className).toContain("evidence-report-excluded");
    expect(screen.getByText("Needed counters for subtraction facts.")).toBeTruthy();
  });

  it("keeps an entry left out when the evidence around it changes", () => {
    const view = renderReport();
    fireEvent.click(
      screen.getByRole("checkbox", { name: "Include entry from June 2, 2026" })
    );
    const report = (shown: ReportEvidenceRecord[]) => (
      <EvidenceReport back={null} title="Mary" pageLabel="Mary" records={shown} />
    );
    view.rerender(report([records[0]]));
    expect(summary().textContent).not.toContain("left out");
    view.rerender(report(records));
    expect(summary().textContent).toContain("1 left out");
  });

  it("numbers follow-ups so entries can point to them in any order", () => {
    renderReport({
      records: [
        { ...records[0], followUpNeeded: true },
        records[1],
        {
          ...records[1],
          id: "evidence_3",
          evidenceNote: "Used the number line independently.",
          followUpNotes: "Check again without a prompt",
        },
      ],
    });
    fireEvent.click(screen.getByRole("radio", { name: "Topic" }));
    const entries = screen.getAllByRole("article");
    expect(within(entries[0]).getByText("Follow-up 2")).toBeTruthy();
    expect(within(entries[1]).getByText("Follow-up 3")).toBeTruthy();
    expect(within(entries[2]).getByText("Follow-up 1")).toBeTruthy();
    expect(summary().textContent).toContain("1. Follow-up flagged without a note.");

    fireEvent.click(within(entries[0]).getByRole("checkbox"));
    expect(summary().textContent).toContain("2. Check again without a prompt");
    expect(within(entries[1]).getByText("Follow-up 2")).toBeTruthy();
  });

  it("keeps historical classes and omits the class already in the header", () => {
    renderReport({
      studentClassName: "Math support",
      records: [
        { ...records[0], classGroupName: "Reading support" },
        { ...records[1], classGroupName: "Math support" },
      ],
    });
    expect(within(evidence()).getByText("Reading support")).toBeTruthy();
    expect(within(evidence()).queryByText("Math support")).toBeNull();
  });

  it("will not print a sheet with nothing ticked", () => {
    renderReport();
    fireEvent.click(screen.getByRole("button", { name: "Untick all" }));
    expect(screen.getByText(/nothing to print yet/)).toBeTruthy();
    expect(printButton().disabled).toBe(true);
    expect(screen.queryByRole("region", { name: "Entry counts" })).toBeNull();

    fireEvent.click(screen.getByRole("button", { name: "Tick all" }));
    expect(printButton().disabled).toBe(false);
  });

  it("names the student on every entry when a report holds several", () => {
    renderReport({
      title: "Evidence report",
      showStudents: true,
      records: [
        { ...records[0], rosterStudentId: "s_mary", studentDisplayName: "Mary" },
        { ...records[1], rosterStudentId: "s_jeremy", studentDisplayName: "Jeremy" },
      ],
    });
    expect(groupHeadings()).toEqual(["Jeremy", "Mary"]);
    expect(summary().textContent).toContain("2 students");
    expect(
      screen.getByRole("checkbox", { name: "Include Jeremy entry from June 2, 2026" })
    ).toBeTruthy();
    fireEvent.click(screen.getByRole("radio", { name: "Date" }));
    expect(groupHeadings()).toEqual(["May 2026", "June 2026"]);
    expect(within(screen.getAllByRole("article")[1]).getByText("Jeremy")).toBeTruthy();
  });

  it("loads photos straight away, so none is missing from the print", () => {
    renderReport({
      records: [{ ...records[0], evidenceNote: undefined, hasPhoto: true }],
    });
    const photo = screen.getByRole("img", { name: "Photo evidence from May 4, 2026" });
    expect(photo.getAttribute("loading")).toBe("eager");
  });
});
