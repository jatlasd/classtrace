"use client";

import Link from "next/link";
import { useRef, useState, useTransition, type FormEvent, type ReactNode } from "react";
import {
  acceptCurrentBetaAgreementAction,
  type AcceptCurrentBetaAgreementActionInput,
  type AcceptCurrentBetaAgreementActionResult,
} from "@/actions/beta-agreement";
import { Button } from "@/components/ui/button";
import {
  BETA_AGREEMENT_STEP_IDS,
  type BetaAgreementStepId,
} from "@/lib/beta-agreement/beta-agreement-steps";
import { routes } from "@/lib/routes";

type AgreementStep = {
  id: BetaAgreementStepId;
  title: string;
  content: ReactNode;
  checkboxLabel: string;
};

// The wording is what teachers agreed to. Changing it needs a new agreement
// version. The rule that changes what a teacher does next comes first.
const agreementSteps: readonly AgreementStep[] = [
  {
    id: "fictional-student-information",
    title: "Please do not use real student information",
    content: (
      <>
        <p>For this beta, use made-up students and made-up information only.</p>
        <p>
          Do not enter real names, initials, student IDs, dates of birth,
          disability information, behavior details, academic records, or
          anything else that could identify a real student. Do not photograph
          or upload real student work during this beta.
        </p>
      </>
    ),
    checkboxLabel:
      "I agree to use only fictional or synthetic student information during this beta.",
  },
  {
    id: "independent-project",
    title: "This is an independent project",
    content: (
      <>
        <p>ClassTrace is something I built independently.</p>
        <p>
          It is not run by, connected to, endorsed by, or approved by your
          school, district, employer, or any government agency.
        </p>
      </>
    ),
    checkboxLabel:
      "I understand that ClassTrace is an independent project and is not affiliated with my school or district.",
  },
  {
    id: "invitation-not-approval",
    title: "An invitation is not district approval",
    content: (
      <>
        <p>
          Being invited to test ClassTrace does not mean your school or district
          has approved it.
        </p>
        <p>
          You are still responsible for following your employer’s rules about
          what tools you can use and what information you can enter into them.
        </p>
      </>
    ),
    checkboxLabel:
      "I understand that being invited to ClassTrace does not mean my school or district has approved it.",
  },
  {
    id: "early-beta",
    title: "Things may break",
    content: (
      <>
        <p>ClassTrace is still being tested.</p>
        <p>
          Features may change. Information may not save correctly. The site may
          go down. Bugs may happen.
        </p>
        <p>
          This beta has not been reviewed or approved as an enterprise or
          district system for storing sensitive student information.
        </p>
      </>
    ),
    checkboxLabel:
      "I understand that ClassTrace is an early beta and may not always work as expected.",
  },
  {
    id: "not-system-of-record",
    title: "This is not an official school record system",
    content: (
      <>
        <p>
          ClassTrace is not a gradebook, student information system, IEP
          platform, emergency service, or official records repository.
        </p>
        <p>
          Do not use it as the only place you keep anything your job requires
          you to document or preserve.
        </p>
      </>
    ),
    checkboxLabel:
      "I understand that ClassTrace is not an official system of record.",
  },
  {
    id: "final-agreement",
    title: "Final agreement",
    content: (
      <>
        <p>By entering the beta, I confirm that:</p>
        <ul className="list-disc space-y-2 pl-5">
          <li>I understand the points above.</li>
          <li>I will use only fictional or synthetic student information.</li>
          <li>
            I agree to the{" "}
            <Link
              href={routes.terms}
              target="_blank"
              rel="noopener noreferrer"
              title="Opens in a new tab"
              className="font-medium text-fg underline decoration-line-2 underline-offset-4 transition-colors hover:text-fg"
            >
              ClassTrace Beta Terms
            </Link>
            .
          </li>
          <li>
            I acknowledge the{" "}
            <Link
              href={routes.privacy}
              target="_blank"
              rel="noopener noreferrer"
              title="Opens in a new tab"
              className="font-medium text-fg underline decoration-line-2 underline-offset-4 transition-colors hover:text-fg"
            >
              ClassTrace Privacy Notice
            </Link>
            .
          </li>
          <li>
            I understand that access may be changed or ended while the beta is
            being tested.
          </li>
        </ul>
      </>
    ),
    checkboxLabel:
      "I agree and understand the limits of the ClassTrace beta.",
  },
] as const;

type AcceptanceAction = (
  input: AcceptCurrentBetaAgreementActionInput
) => Promise<AcceptCurrentBetaAgreementActionResult>;

type BetaAcknowledgementFlowProps = {
  acceptanceAction?: AcceptanceAction;
};

const checkboxId = (id: BetaAgreementStepId) => `agree-${id}`;

/** Every condition on one page, so a teacher sees the whole agreement at once. */
export function BetaAcknowledgementFlow({
  acceptanceAction = acceptCurrentBetaAgreementAction,
}: BetaAcknowledgementFlowProps) {
  const [agreedIds, setAgreedIds] = useState<ReadonlySet<BetaAgreementStepId>>(
    () => new Set()
  );
  const [error, setError] = useState("");
  const [missedId, setMissedId] = useState<BetaAgreementStepId | null>(null);
  const [isPending, startTransition] = useTransition();
  const errorRef = useRef<HTMLParagraphElement>(null);

  function setAgreed(id: BetaAgreementStepId, isAgreed: boolean): void {
    setError("");
    setMissedId(null);
    setAgreedIds((current) => {
      const next = new Set(current);
      if (isAgreed) next.add(id);
      else next.delete(id);
      return next;
    });
  }

  function handleSubmit(event: FormEvent<HTMLFormElement>): void {
    event.preventDefault();
    if (isPending) return;

    const missed = agreementSteps.find(({ id }) => !agreedIds.has(id));
    if (missed) {
      setMissedId(missed.id);
      document.getElementById(checkboxId(missed.id))?.focus();
      return;
    }

    setError("");
    startTransition(async () => {
      const result = await acceptanceAction({
        acknowledgedStepIds: BETA_AGREEMENT_STEP_IDS.filter((id) =>
          agreedIds.has(id)
        ),
      });
      if (result.success) return;
      setError(result.error);
      // After React has shown it.
      requestAnimationFrame(() => errorRef.current?.focus());
    });
  }

  return (
    <form
      onSubmit={handleSubmit}
      noValidate
      aria-labelledby="beta-agreement-heading"
    >
      <h2
        id="beta-agreement-heading"
        className="font-display text-2xl font-semibold leading-tight text-fg"
      >
        Before you start
      </h2>
      <p className="mt-2 max-w-[60ch] text-[15px] leading-relaxed text-fg-2">
        ClassTrace is an early beta, so there are six things to agree to first.
      </p>

      <ol className="mt-6 border-t-2 border-fg">
        {agreementSteps.map(({ id, title, content, checkboxLabel }) => {
          const isMissed = missedId === id;
          return (
            <li key={id} className="border-b border-line py-6">
              <h3 className="font-display text-lg font-semibold leading-snug text-fg">
                {title}
              </h3>
              <div
                id={`${checkboxId(id)}-details`}
                className="mt-2 max-w-[62ch] space-y-2 text-[15px] leading-relaxed text-fg-2"
              >
                {content}
              </div>
              <label className="-mx-3 mt-3 flex cursor-pointer items-start gap-3 rounded-lg px-3 py-3 text-[15px] font-semibold leading-6 text-fg transition-colors hover:bg-live-soft has-checked:bg-live-soft">
                <input
                  id={checkboxId(id)}
                  type="checkbox"
                  checked={agreedIds.has(id)}
                  disabled={isPending}
                  onChange={(event) => setAgreed(id, event.target.checked)}
                  aria-invalid={isMissed}
                  aria-describedby={`${checkboxId(id)}-details${isMissed ? ` ${checkboxId(id)}-error` : ""}`}
                  className="mt-0.5 size-5 shrink-0 rounded accent-[var(--fg)] outline-none focus-visible:ring-2 focus-visible:ring-fg focus-visible:ring-offset-2 focus-visible:ring-offset-base disabled:cursor-not-allowed"
                />
                <span>{checkboxLabel}</span>
              </label>
              {isMissed ? (
                <p
                  id={`${checkboxId(id)}-error`}
                  role="alert"
                  className="mt-1 text-sm font-medium text-danger"
                >
                  Check this box to continue.
                </p>
              ) : null}
            </li>
          );
        })}
      </ol>

      {error ? (
        <p
          ref={errorRef}
          role="alert"
          tabIndex={-1}
          className="focus-ring mt-5 rounded-md bg-danger-soft px-4 py-3 text-sm text-danger"
        >
          {error}
        </p>
      ) : null}

      <div className="mt-6 flex flex-wrap items-center gap-x-5 gap-y-3">
        <Button
          type="submit"
          size="lg"
          disabled={isPending}
          className="rounded-full max-sm:w-full"
        >
          {isPending ? "Saving…" : "Agree and enter ClassTrace"}
        </Button>
        <p className="text-sm tabular-nums text-fg-2">
          {agreedIds.size} of {agreementSteps.length} checked
        </p>
      </div>
    </form>
  );
}
