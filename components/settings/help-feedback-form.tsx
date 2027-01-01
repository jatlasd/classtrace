"use client";

import { usePathname, useRouter } from "next/navigation";
import {
  type FormEvent,
  useEffect,
  useRef,
  useState,
  useTransition,
} from "react";
import { submitFeedbackAction } from "@/actions/feedback";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import {
  FEEDBACK_TYPE_LABELS,
  type FeedbackFieldErrors,
  type FeedbackType,
} from "@/lib/feedback/feedback-contract";
import { routes } from "@/lib/routes";
import { INPUT_LIMITS } from "@/lib/validation/input-limits";

type HelpFeedbackFormProps = {
  initialReplyEmail: string;
  initialErrorReference: string | null;
};

type FormMessage = {
  tone: "error" | "success";
  text: string;
};

const TYPE_OPTIONS = Object.entries(FEEDBACK_TYPE_LABELS) as Array<
  [FeedbackType, (typeof FEEDBACK_TYPE_LABELS)[FeedbackType]]
>;

const DESCRIPTION_LABELS: Record<FeedbackType, string> = {
  BROKE: "What happened, and what were you trying to do?",
  CONFUSING: "What was confusing, and what did you expect?",
  FEATURE_IDEA: "What would you like to be able to do?",
  ACCOUNT_OR_DATA: "What do you need?",
};

const FEEDBACK_INPUT_CLASS_NAME = "field aria-invalid:ring-2 aria-invalid:ring-danger/20";

export function HelpFeedbackForm({
  initialReplyEmail,
  initialErrorReference,
}: HelpFeedbackFormProps) {
  const pathname = usePathname();
  const router = useRouter();
  const [type, setType] = useState<FeedbackType | "">(
    initialErrorReference ? "BROKE" : ""
  );
  const [description, setDescription] = useState("");
  const [replyEmail, setReplyEmail] = useState(initialReplyEmail);
  const [errorReference, setErrorReference] = useState(
    initialErrorReference
  );
  const [fieldErrors, setFieldErrors] = useState<FeedbackFieldErrors>({});
  const [message, setMessage] = useState<FormMessage | null>(null);
  const [isPending, startTransition] = useTransition();
  const errorSummaryRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (message?.tone === "error") {
      errorSummaryRef.current?.focus();
    }
  }, [message]);

  function clearFieldError(field: keyof FeedbackFieldErrors): void {
    setFieldErrors((current) => {
      if (!current[field]) return current;
      const next = { ...current };
      delete next[field];
      return next;
    });
    setMessage(null);
  }

  function handleSubmit(event: FormEvent<HTMLFormElement>): void {
    event.preventDefault();
    if (isPending) return;

    setFieldErrors({});
    setMessage(null);

    const browserAndDevice =
      typeof navigator === "undefined" || !navigator.userAgent.trim()
        ? "Unavailable"
        : navigator.userAgent;

    startTransition(async () => {
      let result: Awaited<ReturnType<typeof submitFeedbackAction>>;
      try {
        result = await submitFeedbackAction({
          type,
          description,
          replyEmail,
          currentRoute: pathname,
          browserAndDevice,
          ...(errorReference ? { errorReference } : {}),
        });
      } catch {
        setMessage({
          tone: "error",
          text: "This can’t be sent right now. Try again in a moment.",
        });
        return;
      }

      if (!result.success) {
        setFieldErrors(result.fieldErrors ?? {});
        setMessage({ tone: "error", text: result.error });
        return;
      }

      setType("");
      setDescription("");
      if (errorReference) {
        setErrorReference(null);
        router.replace(routes.settings, { scroll: false });
      }
      setMessage({
        tone: "success",
        text: `Sent. Any reply will go to ${replyEmail.trim()}.`,
      });
    });
  }

  const typeErrorId = fieldErrors.type ? "feedback-type-error" : undefined;
  const descriptionErrorId = fieldErrors.description
    ? "feedback-description-error"
    : undefined;
  const replyEmailErrorId = fieldErrors.replyEmail
    ? "feedback-reply-email-error"
    : undefined;

  return (
    <form className="space-y-5" onSubmit={handleSubmit} noValidate>
      <fieldset aria-describedby={typeErrorId} disabled={isPending}>
        <legend className="text-[15px] leading-relaxed">
          What is this about?
        </legend>
        <div className="mt-3 flex flex-wrap gap-2">
          {TYPE_OPTIONS.map(([value, label]) => (
            <label
              key={value}
              className="flex min-h-11 cursor-pointer items-center rounded-full border border-line-2 bg-plate px-4 text-sm font-semibold transition-colors hover:bg-well has-checked:border-fg has-checked:bg-fg has-checked:text-night-fg has-focus-visible:ring-2 has-focus-visible:ring-fg has-focus-visible:ring-offset-2 has-focus-visible:ring-offset-base"
            >
              <input
                type="radio"
                name="feedbackType"
                value={value}
                checked={type === value}
                onChange={() => {
                  setType(value);
                  clearFieldError("type");
                }}
                className="sr-only"
              />
              {label}
            </label>
          ))}
        </div>
        {fieldErrors.type ? (
          <p id="feedback-type-error" className="mt-2 text-sm text-danger">
            {fieldErrors.type}
          </p>
        ) : null}
      </fieldset>

      {type ? (
        <>
          <div className="space-y-1.5">
            <label
              htmlFor="feedback-description"
              className="label block text-fg-2"
            >
              {DESCRIPTION_LABELS[type]}
            </label>
            <Textarea
              id="feedback-description"
              name="description"
              value={description}
              onChange={(event) => {
                setDescription(event.target.value);
                clearFieldError("description");
              }}
              className="min-h-32! resize-y py-3!"
              aria-invalid={Boolean(fieldErrors.description)}
              aria-describedby={[
                "feedback-privacy-guidance",
                descriptionErrorId,
              ]
                .filter(Boolean)
                .join(" ")}
              maxLength={INPUT_LIMITS.feedbackDescription}
              disabled={isPending}
              required
            />
            {fieldErrors.description ? (
              <p
                id="feedback-description-error"
                className="text-sm text-danger"
              >
                {fieldErrors.description}
              </p>
            ) : null}
            <p
              id="feedback-privacy-guidance"
              className="text-[13px] leading-relaxed text-fg-2"
            >
              Leave out student names, notes and anything else about a student.
              Your browser and device type are sent too.
            </p>
          </div>

          {errorReference ? (
            <p className="text-sm leading-relaxed">
              Error reference{" "}
              <code className="select-all break-all rounded-sm bg-well px-1.5 py-0.5 font-mono font-semibold">
                {errorReference}
              </code>{" "}
              goes with this, so we can find what went wrong.
            </p>
          ) : null}

          <div className="max-w-sm space-y-1.5">
            <label htmlFor="feedback-reply-email" className="label block text-fg-2">
              Reply email
            </label>
            <input
              id="feedback-reply-email"
              name="replyEmail"
              type="email"
              autoComplete="email"
              value={replyEmail}
              onChange={(event) => {
                setReplyEmail(event.target.value);
                clearFieldError("replyEmail");
              }}
              className={FEEDBACK_INPUT_CLASS_NAME}
              aria-invalid={Boolean(fieldErrors.replyEmail)}
              aria-describedby={replyEmailErrorId}
              maxLength={INPUT_LIMITS.accountEmail}
              disabled={isPending}
              required
            />
            {fieldErrors.replyEmail ? (
              <p id="feedback-reply-email-error" className="text-sm text-danger">
                {fieldErrors.replyEmail}
              </p>
            ) : null}
          </div>
        </>
      ) : null}

      {message ? (
        <div
          ref={message.tone === "error" ? errorSummaryRef : undefined}
          role={message.tone === "error" ? "alert" : "status"}
          tabIndex={message.tone === "error" ? -1 : undefined}
          className={
            message.tone === "error"
              ? "focus-ring rounded-md bg-danger-soft px-3 py-2 text-sm text-danger"
              : "rounded-md bg-live-soft px-3 py-2 text-sm font-medium"
          }
        >
          {message.text}
        </div>
      ) : null}

      {type ? (
        <Button
          type="submit"
          variant="solid"
          className="h-11 rounded-full px-7 max-sm:w-full"
          disabled={isPending}
        >
          {isPending ? "Sending…" : "Send"}
        </Button>
      ) : null}
    </form>
  );
}
