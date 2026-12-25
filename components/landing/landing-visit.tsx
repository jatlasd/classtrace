"use client";

import { createContext, useContext, useMemo, useRef, useState, type ReactNode } from "react";
import { Moon, Sun } from "lucide-react";
import { ElephantStage } from "./elephant/elephant-stage";
import { gesture, stage } from "./elephant/stage";
import { fileNote, type FiledNote, type FoundWords } from "./note-filing";

export const NINA_NOTE = "@nina waited for me to do the first step of the subtraction problem with her";
export const NINA_TAG = "getting-started";

type Draft = {
  note: string;
  /** Whether the visitor keeps the suggested tag. */
  tagged: boolean;
  /** The evidence type, once the visitor has changed it. */
  type: string | null;
  /** Suggestions the visitor took off, by name. */
  removed: readonly string[];
};
const FIRST_DRAFT: Draft = { note: NINA_NOTE, tagged: true, type: null, removed: [] };

export type SavedNote = { student: string; note: string; type: string; details: string[]; tags: string[] };

/** Everything the rules suggest for a draft, less what the visitor changed or took off. */
export function readDraft({ note, tagged, type, removed }: Draft) {
  const filed = fileNote(note);
  const found = filed.found.flatMap(({ words, filed: fields }): FoundWords[] => {
    const kept = fields.filter(({ field, value }) => field !== "Evidence type" && !removed.includes(value));
    return kept.length ? [{ words, filed: kept }] : [];
  });
  return {
    found,
    problem: problemWith(filed),
    /** The words that decided the evidence type. */
    because: filed.found.find(({ filed: fields }) => fields.some(({ field }) => field === "Evidence type"))?.words,
    saves: {
      student: filed.student.status === "resolved_one_student" ? filed.student.student.displayName : null,
      note: filed.evidenceNote,
      type: type ?? filed.evidenceType,
      details: [...new Set(found.flatMap(({ filed: fields }) => fields).filter(({ field }) => field !== "Your tag").map(({ value }) => value))],
      tags: [...new Set([...filed.tags, ...(tagged ? [NINA_TAG] : [])])],
    },
  };
}

type LandingVisit = {
  draft: Draft;
  read: ReturnType<typeof readDraft>;
  /** Anything the visitor changes makes it a draft again. */
  change: (draft: Partial<Draft>) => void;
  /** The note the visitor approved, about anybody. */
  approved: SavedNote | null;
  approve: () => void;
  /** Everything the visitor has saved, which is one note unless they went back for Nina's. */
  saved: readonly SavedNote[];
  /** The one saved about Nina, and whether its tag is on it. */
  nina: SavedNote | null;
  ninaTagged: boolean;
  /** Saves Nina's note after all, or adds the tag it was saved without. Real life has no such thing. */
  goBack: () => void;
  wentBack: boolean;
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

const isNinas = (saved: SavedNote | null): saved is SavedNote => saved?.student === "Nina";

/** Puts a note on the elephant's side, where it writes itself after `wait`. */
function wear(text: string | null, wait = 0) {
  stage.label = { text, at: performance.now() + wait };
  stage.wake();
}

/** Keeps what the visitor writes, in memory only, so later scenes can use it. */
export function LandingVisit({ className, children }: { className?: string; children: ReactNode }) {
  const root = useRef<HTMLDivElement>(null);
  const [napping, setNapping] = useState(false);
  const [draft, setDraft] = useState(FIRST_DRAFT);
  const [approved, setApproved] = useState<SavedNote | null>(null);
  /** Nina's note, when the visitor's own was about somebody else or never finished. */
  const [late, setLate] = useState<SavedNote | null>(null);
  const [wentBack, setWentBack] = useState(false);

  const visit = useMemo<LandingVisit>(() => {
    const read = readDraft(draft);
    const nina = late ?? (isNinas(approved) ? approved : null);
    const ninaTagged = Boolean(nina?.tags.includes(NINA_TAG));
    const complete = read.problem ? null : (read.saves as SavedNote);
    return {
      draft, read, approved, nina, ninaTagged, wentBack,
      saved: [approved, late].filter((note) => note !== null),
      change(changes) {
        setDraft({ ...draft, ...("note" in changes ? { type: null, removed: [] } : null), ...changes });
        setApproved(null);
        setLate(null);
        setWentBack(false);
        wear(null);
      },
      approve() {
        if (!complete) return;
        setApproved(complete);
        wear(complete.note, 850);
        gesture("cheer");
      },
      goBack() {
        if (ninaTagged) return;
        setWentBack(true);
        gesture("cheer");
        if (nina) {
          setApproved({ ...nina, tags: [...nina.tags, NINA_TAG] });
          stage.wake();
          return;
        }
        const own = !approved && isNinas(complete);
        const note = own ? complete : (readDraft(FIRST_DRAFT).saves as SavedNote);
        const tags = [...new Set([...note.tags, NINA_TAG])];
        (own ? setApproved : setLate)({ ...note, tags });
        wear(note.note, 300);
      },
    };
  }, [draft, approved, late, wentBack]);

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
