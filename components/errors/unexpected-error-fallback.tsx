"use client";

import * as Sentry from "@sentry/nextjs";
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
  )}#feedback`;

  function handleRetry(): void {
    if (retrying) return;
    setRetryState({ error, active: true });
    startTransition(() => unstable_retry());
  }

  return (
    <section
      aria-labelledby="unexpected-error-heading"
      className="mx-auto w-full max-w-[680px] px-4 py-12 sm:px-6 sm:py-20"
    >
      <h1
        id="unexpected-error-heading"
        className="font-editorial text-4xl leading-tight sm:text-5xl"
      >
        This page stopped working
      </h1>
      <p className="mt-4 max-w-[52ch] text-pretty leading-relaxed text-fg-2">
        Try it again first. If you had just saved or changed something, check
        whether it is there before you repeat it. We can’t tell from here.
      </p>
      <div className="mt-6 flex flex-wrap gap-3">
        <Button
          type="button"
          variant="solid"
          className="rounded-full"
          onClick={handleRetry}
          disabled={retrying}
        >
          {retrying ? "Trying again…" : "Try again"}
        </Button>
        <Button asChild variant="outline" className="rounded-full">
          <a href={reportHref}>Report this problem</a>
        </Button>
      </div>
      <p className="mt-6 text-sm text-fg-2">
        Reference for your report:{" "}
        <code className="select-all break-all font-mono font-semibold text-fg">
          {referenceId}
        </code>
      </p>
    </section>
  );
}
