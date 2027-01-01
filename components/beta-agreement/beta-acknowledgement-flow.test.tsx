// @vitest-environment jsdom

import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

vi.mock("@/actions/beta-agreement", () => ({
  acceptCurrentBetaAgreementAction: vi.fn(),
}));

import { BetaAcknowledgementFlow } from "@/components/beta-agreement/beta-acknowledgement-flow";
import { BETA_AGREEMENT_STEP_IDS } from "@/lib/beta-agreement/beta-agreement-steps";

afterEach(cleanup);

const submit = () =>
  fireEvent.click(screen.getByRole("button", { name: "Agree and enter ClassTrace" }));

describe("BetaAcknowledgementFlow", () => {
  it("shows every condition at once, with nothing agreed to in advance", () => {
    render(<BetaAcknowledgementFlow />);

    expect(
      screen.getAllByRole("heading", { level: 3 }).map(({ textContent }) => textContent)
    ).toEqual([
      "Please do not use real student information",
      "This is an independent project",
      "An invitation is not district approval",
      "Things may break",
      "This is not an official school record system",
      "Final agreement",
    ]);
    const boxes = screen.getAllByRole<HTMLInputElement>("checkbox");
    expect(boxes).toHaveLength(BETA_AGREEMENT_STEP_IDS.length);
    expect(boxes.some(({ checked }) => checked)).toBe(false);
    expect(
      screen.getByRole("link", { name: "ClassTrace Beta Terms" }).getAttribute("href")
    ).toBe("/terms");
    expect(
      screen.getByRole("link", { name: "ClassTrace Privacy Notice" }).getAttribute("href")
    ).toBe("/privacy");
  });

  it("goes to the first unchecked condition instead of accepting", () => {
    const acceptanceAction = vi.fn();
    render(<BetaAcknowledgementFlow acceptanceAction={acceptanceAction} />);
    const [first, second, ...rest] = screen.getAllByRole("checkbox");
    for (const box of [first, ...rest]) fireEvent.click(box);

    submit();

    expect(document.activeElement).toBe(second);
    expect(second.getAttribute("aria-invalid")).toBe("true");
    expect(screen.getByRole("alert").textContent).toBe("Check this box to continue.");
    expect(acceptanceAction).not.toHaveBeenCalled();

    fireEvent.click(second);
    expect(screen.queryByRole("alert")).toBeNull();
  });

  it("accepts all six in the agreement's own order and reports a failure", async () => {
    const acceptanceAction = vi.fn().mockResolvedValue({
      success: false,
      error: "Example failure.",
    });
    render(<BetaAcknowledgementFlow acceptanceAction={acceptanceAction} />);
    for (const box of screen.getAllByRole("checkbox").reverse()) fireEvent.click(box);

    submit();

    await waitFor(() =>
      expect(acceptanceAction).toHaveBeenCalledExactlyOnceWith({
        acknowledgedStepIds: [...BETA_AGREEMENT_STEP_IDS],
      })
    );
    const alert = await screen.findByRole("alert");
    expect(alert.textContent).toBe("Example failure.");
    await waitFor(() => expect(document.activeElement).toBe(alert));
  });
});
