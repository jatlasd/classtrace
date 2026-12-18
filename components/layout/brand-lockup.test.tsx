// @vitest-environment jsdom

import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { BrandLockup } from "./brand-lockup";

afterEach(cleanup);

describe("BrandLockup", () => {
  it.each(["sm", "md", "lg"] as const)(
    "keeps the %s signature at least 144px wide with one accessible name",
    (size) => {
      render(<BrandLockup size={size} />);
      const logo = screen.getByRole("img", { name: "ClassTrace" });
      expect(logo.getAttribute("src")).toBe("/brand/classtrace.svg");
      expect(Number(logo.getAttribute("width"))).toBeGreaterThanOrEqual(144);
    },
  );
});
