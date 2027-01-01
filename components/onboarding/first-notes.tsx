"use client";

import { ArrowLeft, ArrowUp } from "lucide-react";
import { useUnfinishedCapture } from "@/components/dashboard/use-page-drafts";
import type { CaptureRosterStudent } from "@/lib/students/resolve-capture-students";

/** Each is filed as a different type, so the reading is visibly not fixed. */
const EXAMPLES = [
  { text: "solved three fraction problems without help", tag: "fractions" },
  { text: "was out of seat twice during reading, back on task after one reminder" },
  { text: "used extra time and the word bank on the quiz", tag: "accommodations" },
];

type FirstNotesProps = {
  workspaceId: string;
  rosterStudents: CaptureRosterStudent[];
  draftCount: number;
};

/** Stands where saved evidence will be, until a teacher has saved some. */
export function FirstNotes({
  workspaceId,
  rosterStudents,
  draftCount,
}: FirstNotesProps) {
  const [capture, changeCapture] = useUnfinishedCapture(workspaceId, null);
  const examples = EXAMPLES.map(({ text, tag }, index) => {
    const handle = rosterStudents[index % rosterStudents.length].mentionHandle;
    return {
      handle,
      text,
      tag,
      note: `@${handle} ${text}${tag ? ` #${tag}` : ""}`,
      markup: `@[${handle}](${handle}) ${text}${tag ? ` #[${tag}](${tag})` : ""}`,
    };
  });
  const written = capture.text.trim();
  const hasOwnNote =
    capture.photo !== null ||
    (written.length > 0 && !examples.some(({ note }) => note === written));

  function tryExample({ note, markup }: (typeof examples)[number]): void {
    changeCapture({ text: note, markup });
    const composer = document.getElementById("quick-capture");
    composer?.closest("section")?.scrollIntoView({ block: "center" });
    // A phone keyboard would cover how the note is filed.
    if (!window.matchMedia?.("(pointer: coarse)").matches) {
      composer?.focus({ preventScroll: true });
    }
  }

  return (
    <section aria-labelledby="first-notes-heading" className="min-w-0">
      <h2
        id="first-notes-heading"
        className="font-editorial text-[2rem] leading-tight text-fg sm:text-[2.5rem]"
      >
        {draftCount > 0 ? "Now check it" : "Write your first note"}
      </h2>
      {draftCount > 0 ? (
        <p className="mt-3 max-w-[52ch] text-[17px] leading-relaxed text-fg-2">
          Open your draft to see how ClassTrace filed it. Change anything it
          got wrong. Nothing is saved until you approve it, and then it stays
          here.
        </p>
      ) : hasOwnNote ? (
        <p className="mt-3 max-w-[52ch] text-[17px] leading-relaxed text-fg-2">
          Start with a student’s @ name, then say what happened. Approve it if
          the filing looks right, or save a draft to check first.
        </p>
      ) : (
        <>
          <p className="mt-3 max-w-[52ch] text-[17px] leading-relaxed text-fg-2">
            One sentence, the way you’d tell a colleague. Pick one to see how
            ClassTrace files it, or write your own.
          </p>
          <ul className="mt-6 border-t-2 border-fg">
            {examples.map((example) => (
              <li key={example.note} className="border-b border-line">
                <button
                  type="button"
                  aria-pressed={written === example.note}
                  onClick={() => tryExample(example)}
                  className="focus-ring group -mx-3 flex w-[calc(100%+1.5rem)] items-start gap-4 rounded-lg px-3 py-5 text-left text-lg leading-snug text-fg transition-colors hover:bg-live-soft aria-pressed:bg-live-soft"
                >
                  <span className="min-w-0 flex-1 [overflow-wrap:anywhere]">
                    <span className="font-semibold">@{example.handle}</span>{" "}
                    {example.text}
                    {example.tag ? (
                      <span className="text-fg-3"> #{example.tag}</span>
                    ) : null}
                  </span>
                  <ArrowLeft
                    aria-hidden="true"
                    className="mt-1 size-4.5 shrink-0 text-fg-3 group-hover:text-fg max-lg:hidden"
                  />
                  <ArrowUp
                    aria-hidden="true"
                    className="mt-1 size-4.5 shrink-0 text-fg-3 lg:hidden"
                  />
                </button>
              </li>
            ))}
          </ul>
        </>
      )}
    </section>
  );
}
