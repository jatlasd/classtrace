"use client";

import * as Sentry from "@sentry/nextjs";
import { MessageCircleQuestion, RefreshCw, TriangleAlert } from "lucide-react";
import { useEffect, useMemo, useRef, useState, useTransition } from "react";
import { registerUnexpectedErrorReference } from "@/actions/error-reporting";
import { Button } from "@/components/ui/button";
import {
  createClientErrorReference,
  getServerErrorReference,
  type ErrorBoundaryName,
} from "@/lib/errors/error-reference";
import { routes } from "@/lib/routes";

type UnexpectedErrorFallbackProps = {
  error: Error & { digest?: string };
  unstable_retry: () => void;
  boundary: ErrorBoundaryName;
};

export function UnexpectedErrorFallback({
  error,
  unstable_retry,
  boundary,
}: UnexpectedErrorFallbackProps) {
  const [retryState, setRetryState] = useState<{
    error: Error;
    active: boolean;
  }>(() => ({ error, active: false }));
  const [isPending, startTransition] = useTransition();
  const registeredReference = useRef<string | null>(null);
  const referenceId = useMemo(
    () =>
      getServerErrorReference(error.digest) ?? createClientErrorReference(),
    [error]
  );

  useEffect(() => {
    if (registeredReference.current === referenceId) return;
    registeredReference.current = referenceId;

    if (!getServerErrorReference(error.digest)) {
      Sentry.captureException(error, {
        tags: {
          "classtrace.boundary": boundary,
          "classtrace.error_reference": referenceId,
        },
      });
    }

    void registerUnexpectedErrorReference({ referenceId, boundary }).catch(
      () => undefined
    );
  }, [boundary, error, referenceId]);

  const retrying =
    (retryState.error === error && retryState.active) || isPending;
  const reportHref = `${routes.settings}?errorReference=${encodeURIComponent(
    referenceId
  )}`;

  function handleRetry(): void {
    if (retrying) return;
    setRetryState({ error, active: true });
    startTransition(() => unstable_retry());
  }

  return (
    <div className="mx-auto w-full max-w-[760px] px-4 py-10 sm:px-6 sm:py-14 lg:px-8">
      <section
        aria-labelledby="unexpected-error-heading"
        className="plate p-5 sm:p-8"
      >
        <div className="flex items-center gap-3">
          <span className="flex size-10 shrink-0 items-center justify-center rounded-full bg-danger-soft text-danger">
            <TriangleAlert
              className="size-5"
              strokeWidth={1.75}
              aria-hidden="true"
            />
          </span>
          <div className="min-w-0">
            <h1
              id="unexpected-error-heading"
              className="font-display-wide text-3xl font-semibold leading-tight sm:text-4xl"
            >
              Something went wrong
            </h1>
          </div>
        </div>

        <div className="mt-5 space-y-3 text-[16px] leading-relaxed text-fg-2">
          <p>
            We can&apos;t confirm whether your latest work was saved. Retry, then
            check the page before repeating a save or other change.
          </p>
          <p>
            If the problem continues, report it using the button below. The feedback form will include this reference.
          </p>
        </div>

        <div className="well mt-5 p-4">
          <p className="label text-fg-3">
            Reference ID
          </p>
          <code className="mt-1 block select-all break-all font-mono text-sm font-semibold text-fg">
            {referenceId}
          </code>
        </div>

        <div className="mt-5 flex flex-col gap-2 sm:flex-row sm:items-center">
          <Button
            type="button"
            size="lg"
            className="rounded-full px-4"
            onClick={handleRetry}
            disabled={retrying}
          >
            <RefreshCw aria-hidden="true" />
            {retrying ? "Retrying…" : "Retry"}
          </Button>
          <Button
            asChild
            variant="outline"
            size="lg"
            className="rounded-full px-4"
          >
            <a href={reportHref}>
              <MessageCircleQuestion aria-hidden="true" />
              Report this problem
            </a>
          </Button>
        </div>
      </section>
    </div>
  );
}
