// @vitest-environment jsdom

import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import {
  EvidenceSearchControl,
  RosterRequiredState,
} from "@/components/dashboard/evidence-feed-controls";
import { INPUT_LIMITS } from "@/lib/validation/input-limits";

afterEach(cleanup);

describe("evidence feed controls", () => {
  it("keeps search edits local and submits only the trimmed, bounded value", () => {
    const onSearch = vi.fn();
    render(<EvidenceSearchControl query="reading" onSearch={onSearch} />);

    const input = screen.getByRole("searchbox", {
      name: "Search all saved evidence",
    });
    const form = screen.getByRole("search");
    expect(form.hasAttribute("method")).toBe(false);
    expect(form.hasAttribute("action")).toBe(false);
    expect(input.hasAttribute("name")).toBe(false);

    const boundedQuery = "r".repeat(INPUT_LIMITS.evidenceSearch);
    fireEvent.change(input, { target: { value: `  ${boundedQuery}extra  ` } });
    expect(onSearch).not.toHaveBeenCalled();
    fireEvent.submit(form);
    expect(onSearch).toHaveBeenCalledWith(boundedQuery);
    expect(input).toHaveProperty("value", boundedQuery);
  });

  it("disables the submit button while searching", () => {
    render(<EvidenceSearchControl query="" onSearch={vi.fn()} isPending />);

    expect(screen.getByRole("button", { name: "Searching…" })).toHaveProperty(
      "disabled",
      true
    );
  });

  it("gives a teacher a direct roster recovery path", () => {
    render(<RosterRequiredState />);

    expect(
      screen.getByRole("heading", {
        name: "Add one student before capturing evidence",
      })
    ).toBeTruthy();
    expect(screen.getByRole("link", { name: "Set up roster" })).toBeTruthy();
  });
});
