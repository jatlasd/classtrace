// @vitest-environment jsdom

import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { EvidenceClassification, EvidenceTypeMark } from "./evidence-classification";

afterEach(cleanup);

const classifications = [
  ["Academic check-in", "book-check", "classwork"],
  ["Behavior observation", "eye", "behavior"],
  ["Communication log", "message-square", "contact"],
  ["Accommodation log", "sliders-horizontal", "support"],
  ["Assessment observation", "clipboard-check", "measured"],
  ["Progress monitoring", "trending-up", "measured"],
  ["General observation", "circle-dot", "neutral"],
] as const;

describe("EvidenceClassification", () => {
  it.each(classifications)(
    "renders the saved %s label with its stable icon, family and accessible context",
    (label, iconName, family) => {
      const { container } = render(<EvidenceClassification label={label} />);

      expect(screen.getByText(label)).toBeTruthy();
      expect(screen.getByText(label).parentElement?.textContent).toBe(
        `Evidence type: ${label}`
      );
      expect(
        container.querySelector(
          `[data-evidence-type-mark="${family}"] svg.lucide-${iconName}`
        )
      ).toBeTruthy();
    }
  );

  it("preserves a long legacy label with a neutral fallback at 320px", () => {
    const legacyLabel =
      "Legacy multidisciplinary observation classification retained exactly";
    const { container } = render(
      <div style={{ width: 320 }}>
        <EvidenceClassification label={legacyLabel} />
      </div>
    );

    const label = screen.getByText(legacyLabel);
    expect(label.className).toContain("break-words");
    expect(label.className).toContain("overflow-wrap:anywhere");
    expect(
      container.querySelector('[data-evidence-type-mark="neutral"] svg.lucide-tag')
    ).toBeTruthy();
  });

  it("can show the label alone when the row places the mark separately", () => {
    const { container } = render(
      <EvidenceClassification label="Behavior observation" showMark={false} />
    );

    expect(screen.getByText("Behavior observation")).toBeTruthy();
    expect(container.querySelector("[data-evidence-type-mark]")).toBeNull();
  });

  it("uses a neutral, hidden photo mark when a record has no type", () => {
    const { container } = render(<EvidenceTypeMark />);
    const mark = container.querySelector('[data-evidence-type-mark="neutral"]');

    expect(mark?.getAttribute("aria-hidden")).toBe("true");
    expect(mark?.querySelector("svg.lucide-camera")).toBeTruthy();
  });
});
