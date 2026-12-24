"use client";

import { createContext, useContext, useMemo, useRef, useState, type ReactNode } from "react";
import { Moon, Sun } from "lucide-react";
import { ElephantStage } from "./elephant/elephant-stage";
import { gesture, stage } from "./elephant/stage";
import { fileNote, type FiledNote } from "./note-filing";

export const NINA_NOTE = "@nina started the decimal problems on her own before I reached her desk";
export const NINA_TAG = "getting-started";

export type ApprovedNote = { student: string; note: string; tags: string[] };

type LandingVisit = {
  note: string;
  /** The suggested tag, when the visitor keeps it. */
  tag: string | null;
  write: (note: string, tag: string | null) => void;
  filed: FiledNote;
  student: string | null;
  tags: string[];
  /** Why the note cannot be saved yet. */
  problem: string | null;
  approved: ApprovedNote | null;
  approve: () => void;
};

const Visit = createContext<LandingVisit | null>(null);

export function useVisit() {
  const visit = useContext(Visit);
  if (!visit) throw new Error("useVisit needs a LandingVisit above it.");
  return visit;
}

function problemWith({ student, evidenceNote }: FiledNote): string | null {
  switch (student.status) {
    case "no_student_mentioned":
      return "Who is it about? Name one student with @.";
    case "unresolved_student":
      return `There’s no @${student.unresolvedMentions[0]} on this pretend roster. Try @nina, @jeremy or @mary.`;
    case "multiple_students":
      return "That’s more than one student. Each note belongs to one, so write a note for each.";
    default:
      return evidenceNote ? null : "What did you notice? Add a few words after the name.";
  }
}

/** Keeps what the visitor writes, in memory only, so later scenes can use it. */
export function LandingVisit({ className, children }: { className?: string; children: ReactNode }) {
  const root = useRef<HTMLDivElement>(null);
  const [napping, setNapping] = useState(false);
  const [{ note, tag }, setDraft] = useState<{ note: string; tag: string | null }>({ note: NINA_NOTE, tag: NINA_TAG });
  const [approved, setApproved] = useState<ApprovedNote | null>(null);

  const visit = useMemo<LandingVisit>(() => {
    const filed = fileNote(note);
    const problem = problemWith(filed);
    const student = filed.student.status === "resolved_one_student" ? filed.student.student.displayName : null;
    const tags = [...new Set([...filed.tags, ...(tag ? [tag] : [])])];
    return {
      note, tag, filed, student, tags, problem, approved,
      write(nextNote, nextTag) {
        setDraft({ note: nextNote, tag: nextTag });
        setApproved(null);
        stage.label = { text: null, at: 0 };
        stage.wake();
      },
      approve() {
        if (problem || !student) return;
        setApproved({ student, note: filed.evidenceNote, tags });
        stage.label = { text: filed.evidenceNote, at: performance.now() + 850 };
        gesture("cheer");
      },
    };
  }, [note, tag, approved]);

  return (
    <Visit value={visit}>
      <div ref={root} className={className}>
        <ElephantStage root={root} napping={napping} />
        {children}
        <button
          type="button"
          className="nap"
          aria-pressed={napping}
          aria-label="Pause the elephant"
          onClick={() => setNapping(!napping)}
        >
          {napping ? <Sun aria-hidden="true" /> : <Moon aria-hidden="true" />}
          <span aria-hidden="true">{napping ? "Wake it up" : "Let it nap"}</span>
        </button>
      </div>
    </Visit>
  );
}
