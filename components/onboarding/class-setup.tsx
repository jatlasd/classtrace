"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { type FormEvent, useState, useTransition } from "react";
import { createClassWithStudents } from "@/actions/classes";
import { importRosterStudents } from "@/actions/roster";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { parseRosterImport } from "@/lib/import/parse-roster-import";
import { routes } from "@/lib/routes";

const PRACTICE_CLASS = {
  name: "Practice class",
  students: ["Caleb", "Iris", "Jonah", "Mary", "Nina", "Owen"],
};

type ClassSetupProps = {
  /** A class that exists but has nobody in it yet. */
  emptyClass?: { id: string; name: string };
  hasArchive: boolean;
};

type SetupError = { field: "name" | "students"; message: string };

/** What a teacher sees until there is a student to write about. */
export function ClassSetup({ emptyClass, hasArchive }: ClassSetupProps) {
  const router = useRouter();
  const [name, setName] = useState("");
  const [rosterText, setRosterText] = useState("");
  const [error, setError] = useState<SetupError | null>(null);
  const [practiceError, setPracticeError] = useState("");
  const [pending, setPending] = useState<"practice" | "own" | null>(null);
  const [isPending, startTransition] = useTransition();
  const handles = parseRosterImport(rosterText)
    .rows.map((row) => row.mentionHandle)
    .filter(Boolean);
  // An archived student keeps their @ name, so the practice names may be taken.
  const offersPractice = !emptyClass && !hasArchive;

  function openCapture(): void {
    document.getElementById("main-content")?.focus();
    router.push(routes.feed);
    router.refresh();
  }

  function handlePractice(): void {
    setPracticeError("");
    setPending("practice");
    startTransition(async () => {
      const result = await createClassWithStudents({
        name: PRACTICE_CLASS.name,
        rosterText: PRACTICE_CLASS.students.join("\n"),
      });
      if (result.success) openCapture();
      else setPracticeError(result.error);
    });
  }

  function showError({ field, message }: SetupError): void {
    setError({ field, message });
    document
      .getElementById(field === "name" ? "setup-class-name" : "setup-students")
      ?.focus();
  }

  function fieldError(field: SetupError["field"]) {
    return error?.field === field ? (
      <p id="setup-error" role="alert" className="text-sm text-danger [overflow-wrap:anywhere]">
        {error.message}
      </p>
    ) : null;
  }

  function handleSubmit(event: FormEvent<HTMLFormElement>): void {
    event.preventDefault();
    setError(null);
    if (!emptyClass && !name.trim()) {
      showError({ field: "name", message: "Give the class a name." });
      return;
    }
    if (!rosterText.trim()) {
      showError({ field: "students", message: "Add at least one student." });
      return;
    }

    setPending("own");
    startTransition(async () => {
      if (emptyClass) {
        const result = await importRosterStudents({
          classGroupId: emptyClass.id,
          rosterText,
        });
        if (result.success) openCapture();
        else {
          const [row] = result.preview.invalidRows;
          showError({
            field: "students",
            message: row
              ? `Line ${row.rowNumber}: ${row.errors[0]}`
              : result.error,
          });
        }
        return;
      }
      const result = await createClassWithStudents({ name, rosterText });
      if (result.success) openCapture();
      else showError({ field: result.field, message: result.error });
    });
  }

  return (
    <div className="mx-auto w-full max-w-[1100px] px-4 py-7 sm:px-6 sm:py-10 lg:px-8 lg:py-14">
      <h1 className="max-w-[18ch] font-editorial text-[2.5rem] leading-[1.05] text-fg [overflow-wrap:anywhere] sm:text-[3.25rem]">
        {emptyClass ? `Who is in ${emptyClass.name}?` : "Start with a class"}
      </h1>
      <p className="mt-3 max-w-[56ch] text-[17px] leading-relaxed text-fg-2">
        Every note belongs to one student, so ClassTrace needs someone to write
        about. Use made-up students only during the beta.
      </p>

      <div
        className={`mt-8 grid items-start gap-5 lg:mt-10 lg:gap-8 ${offersPractice ? "lg:grid-cols-2" : "max-w-2xl"}`}
      >
        {offersPractice ? (
          <section
            aria-labelledby="practice-class-heading"
            className="rounded-3xl bg-night p-5 text-night-fg sm:p-8"
          >
            <h2
              id="practice-class-heading"
              className="font-display text-2xl font-semibold leading-tight"
            >
              Use our practice class
            </h2>
            <p className="mt-2 max-w-[44ch] text-[15px] leading-relaxed text-night-fg-2">
              Six made-up students, ready for notes. Add your own classes
              whenever you like.
            </p>
            <ul
              aria-label="Practice students"
              className="mt-6 grid grid-cols-3 gap-x-3 gap-y-4"
            >
              {PRACTICE_CLASS.students.map((student) => (
                <li key={student} className="flex items-center gap-2.5">
                  <span
                    aria-hidden="true"
                    className="flex size-9 shrink-0 items-center justify-center rounded-full bg-well text-[15px] font-semibold text-fg max-[360px]:hidden"
                  >
                    {student[0]}
                  </span>
                  <span className="font-semibold">{student}</span>
                </li>
              ))}
            </ul>
            <Button
              type="button"
              size="lg"
              disabled={isPending}
              onClick={handlePractice}
              className="mt-7 w-full rounded-full focus-visible:ring-night-fg focus-visible:ring-offset-fg sm:w-auto"
            >
              {isPending && pending === "practice"
                ? "Setting up…"
                : "Start with the practice class"}
            </Button>
            {practiceError ? (
              <p
                role="alert"
                className="mt-3 rounded-md bg-danger-soft px-3 py-2 text-sm text-danger"
              >
                {practiceError}
              </p>
            ) : null}
          </section>
        ) : null}

        <section
          aria-labelledby={emptyClass ? undefined : "own-class-heading"}
          aria-label={emptyClass ? "Add students" : undefined}
          className="plate rounded-3xl p-5 sm:p-8"
        >
          {emptyClass ? null : (
            <h2
              id="own-class-heading"
              className="font-display text-2xl font-semibold leading-tight"
            >
              {offersPractice ? "Or name your own" : "Name your class"}
            </h2>
          )}
          <form
            onSubmit={handleSubmit}
            noValidate
            className={emptyClass ? "space-y-5" : "mt-5 space-y-5"}
          >
            {emptyClass ? null : (
              <div className="space-y-1.5">
                <label htmlFor="setup-class-name" className="label block text-fg-2">
                  Class name
                </label>
                <input
                  id="setup-class-name"
                  value={name}
                  onChange={(event) => {
                    setName(event.target.value);
                    setError(null);
                  }}
                  placeholder="3rd period reading"
                  autoComplete="off"
                  disabled={isPending}
                  aria-invalid={error?.field === "name"}
                  aria-describedby={
                    error?.field === "name" ? "setup-error" : undefined
                  }
                  className="field"
                />
                {fieldError("name")}
              </div>
            )}
            <div className="space-y-1.5">
              <label htmlFor="setup-students" className="label block text-fg-2">
                Students, one per line
              </label>
              <Textarea
                id="setup-students"
                value={rosterText}
                onChange={(event) => {
                  setRosterText(event.target.value);
                  setError(null);
                }}
                placeholder={"Stacy\nRowan\nTessa"}
                autoComplete="off"
                disabled={isPending}
                aria-invalid={error?.field === "students"}
                aria-describedby={
                  error?.field === "students" ? "setup-error" : "setup-handles"
                }
                className="min-h-32! max-h-64 py-2.5! leading-7"
              />
              <p
                id="setup-handles"
                className="text-[13px] leading-relaxed text-fg-2 [overflow-wrap:anywhere]"
              >
                {handles.length > 0
                  ? `In notes you’ll write ${handles
                      .slice(0, 4)
                      .map((handle) => `@${handle}`)
                      .join(", ")}${handles.length > 4 ? ` and ${handles.length - 4} more` : ""}.`
                  : "Each one gets a short @ name to use in notes."}
              </p>
              {fieldError("students")}
            </div>
            <Button
              type="submit"
              size="lg"
              variant={offersPractice ? "solid" : "default"}
              disabled={isPending}
              className="w-full rounded-full sm:w-auto"
            >
              {isPending && pending === "own"
                ? "Saving…"
                : emptyClass
                  ? "Add students"
                  : "Create class"}
            </Button>
          </form>
        </section>
      </div>

      {hasArchive ? (
        <p className="mt-6 text-[15px] text-fg-2">
          Looking for a class you used before?{" "}
          <Link
            href={`${routes.roster}?view=archived`}
            className="focus-ring rounded-sm font-semibold text-fg underline decoration-line-2 underline-offset-4 hover:decoration-fg"
          >
            Open the archive
          </Link>
        </p>
      ) : null}
    </div>
  );
}
