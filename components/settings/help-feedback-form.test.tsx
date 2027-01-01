// @vitest-environment jsdom

import {
  act,
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  submitFeedbackAction: vi.fn(),
  usePathname: vi.fn(),
  routerReplace: vi.fn(),
}));

vi.mock("@/actions/feedback", () => ({
  submitFeedbackAction: mocks.submitFeedbackAction,
}));
vi.mock("next/navigation", () => ({
  usePathname: mocks.usePathname,
  useRouter: () => ({ replace: mocks.routerReplace }),
}));

import { HelpFeedbackForm } from "@/components/settings/help-feedback-form";

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

function choose(type: string): void {
  fireEvent.click(screen.getByRole("radio", { name: type }));
}

function written(): HTMLTextAreaElement {
  return document.querySelector("textarea") as HTMLTextAreaElement;
}

describe("HelpFeedbackForm", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.usePathname.mockReturnValue("/app/settings");
    mocks.submitFeedbackAction.mockResolvedValue({ success: true });
    Object.defineProperty(window.navigator, "userAgent", {
      configurable: true,
      value: "Example Browser on Example OS",
    });
  });

  it("submits the approved fields and diagnostic context, then resets safely", async () => {
    render(
      <HelpFeedbackForm
        initialReplyEmail="stacy@example.test"
        initialErrorReference={null}
      />
    );

    // Only the question is asked until there is an answer to follow up on.
    expect(screen.getAllByRole("radio")).toHaveLength(4);
    expect(screen.queryByRole("textbox")).toBeNull();
    expect(screen.queryByRole("button")).toBeNull();

    choose("Something was confusing");
    const description = screen.getByLabelText(/^What was confusing/);
    const replyEmail = screen.getByLabelText("Reply email");
    expect((replyEmail as HTMLInputElement).value).toBe("stacy@example.test");
    expect(screen.getByText(/leave out student names/i)).toBeTruthy();

    fireEvent.change(description, {
      target: { value: "I could not tell which action saved my change." },
    });
    fireEvent.click(screen.getByRole("button", { name: "Send" }));

    expect(
      await screen.findByText("Sent. Any reply will go to stacy@example.test.")
    ).toBeTruthy();
    expect(mocks.submitFeedbackAction).toHaveBeenCalledWith({
      type: "CONFUSING",
      description: "I could not tell which action saved my change.",
      replyEmail: "stacy@example.test",
      currentRoute: "/app/settings",
      browserAndDevice: "Example Browser on Example OS",
    });
    expect(screen.queryByRole("textbox")).toBeNull();
    choose("Feature idea");
    expect(written().value).toBe("");
    expect((screen.getByLabelText("Reply email") as HTMLInputElement).value).toBe(
      "stacy@example.test"
    );
  });

  it("preserves values, marks fields, and focuses the error summary", async () => {
    mocks.submitFeedbackAction.mockResolvedValue({
      success: false,
      error: "Check the highlighted fields and try again.",
      fieldErrors: {
        type: "Choose what you need help with.",
        replyEmail: "Enter a valid reply email.",
      },
    });
    render(
      <HelpFeedbackForm
        initialReplyEmail="bad-email"
        initialErrorReference={null}
      />
    );

    choose("Something broke");
    const description = written();
    fireEvent.change(description, { target: { value: "Please help." } });
    fireEvent.click(screen.getByRole("button", { name: "Send" }));

    const alert = await screen.findByRole("alert");
    expect(alert.textContent).toBe("Check the highlighted fields and try again.");
    await waitFor(() => expect(document.activeElement).toBe(alert));
    expect(
      screen.getByRole("group", { description: "Choose what you need help with." })
    ).toBeTruthy();
    expect(screen.getByLabelText("Reply email").getAttribute("aria-invalid")).toBe("true");
    expect(description.value).toBe("Please help.");
    expect((screen.getByLabelText("Reply email") as HTMLInputElement).value).toBe("bad-email");
  });

  it("disables duplicate submission while the action is pending", async () => {
    let resolveSubmission: ((value: { success: true }) => void) | undefined;
    mocks.submitFeedbackAction.mockReturnValue(
      new Promise((resolve) => {
        resolveSubmission = resolve;
      })
    );
    render(
      <HelpFeedbackForm
        initialReplyEmail="mary@example.test"
        initialErrorReference={null}
      />
    );

    choose("Feature idea");
    fireEvent.change(written(), {
      target: { value: "Add a calmer empty state." },
    });
    fireEvent.click(screen.getByRole("button", { name: "Send" }));

    const pendingButton = await screen.findByRole("button", {
      name: "Sending…",
    });
    expect((pendingButton as HTMLButtonElement).disabled).toBe(true);
    fireEvent.click(pendingButton);
    expect(mocks.submitFeedbackAction).toHaveBeenCalledTimes(1);

    await act(async () => {
      resolveSubmission?.({ success: true });
    });
  });

  it("preserves the form when the action request rejects", async () => {
    mocks.submitFeedbackAction.mockRejectedValue(new Error("network failed"));
    render(
      <HelpFeedbackForm
        initialReplyEmail="jeff@example.test"
        initialErrorReference={null}
      />
    );

    choose("Account or data request");
    fireEvent.change(written(), {
      target: { value: "I need help with my account." },
    });
    fireEvent.click(screen.getByRole("button", { name: "Send" }));

    expect((await screen.findByRole("alert")).textContent).toBe(
      "This can’t be sent right now. Try again in a moment."
    );
    expect(written().value).toBe("I need help with my account.");
  });

  it("attaches a validated error reference and clears it only after success", async () => {
    render(
      <HelpFeedbackForm
        initialReplyEmail="stacy@example.test"
        initialErrorReference="CT-S-digest_123"
      />
    );

    expect(
      (screen.getByRole("radio", { name: "Something broke" }) as HTMLInputElement)
        .checked
    ).toBe(true);
    expect(screen.getByText("CT-S-digest_123")).toBeTruthy();

    fireEvent.change(written(), {
      target: { value: "The page stopped while I was saving." },
    });
    fireEvent.click(screen.getByRole("button", { name: "Send" }));

    await screen.findByText("Sent. Any reply will go to stacy@example.test.");
    expect(mocks.submitFeedbackAction).toHaveBeenCalledWith(
      expect.objectContaining({
        type: "BROKE",
        errorReference: "CT-S-digest_123",
      })
    );
    expect(screen.queryByText("CT-S-digest_123")).toBeNull();
    expect(mocks.routerReplace).toHaveBeenCalledWith("/app/settings", {
      scroll: false,
    });
  });

  it("preserves an attached reference when delivery fails", async () => {
    mocks.submitFeedbackAction.mockResolvedValue({
      success: false,
      error: "Feedback could not be sent. Try again.",
    });
    render(
      <HelpFeedbackForm
        initialReplyEmail="stacy@example.test"
        initialErrorReference="CT-C-123e4567-e89b-12d3-a456-426614174000"
      />
    );

    fireEvent.change(written(), {
      target: { value: "The page stopped while I was saving." },
    });
    fireEvent.click(screen.getByRole("button", { name: "Send" }));

    expect((await screen.findByRole("alert")).textContent).toBe(
      "Feedback could not be sent. Try again."
    );
    expect(
      screen.getByText("CT-C-123e4567-e89b-12d3-a456-426614174000")
    ).toBeTruthy();
    expect(mocks.routerReplace).not.toHaveBeenCalled();
  });
});
