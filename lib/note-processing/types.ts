import type { NoteSegment } from "./tokenize-note";

export type Confidence = "low" | "medium" | "high";

export type NoteFieldKey =
  | "skill"
  | "performance"
  | "supports"
  | "behavior"
  | "communication"
  | "severity"
  | "context"
  | "evidenceQuality";

/**
 * What in the capture led to a value: the teacher's own words, a hashtag, or
 * a number as ClassTrace read it.
 */
export type MatchSource = { kind: "words" | "tag" | "number"; text: string };

export type MatchResult = {
  value: string;
  confidence: Confidence;
  sources: MatchSource[];
};

export type ParsedNote = {
  rawNote: string;
  mentions: string[];
  tags: string[];
  cleanText: string;
};

export type DataPoint =
  | { kind: "ratio"; correct: number; total: number; trials: boolean }
  | { kind: "percent"; value: number }
  | { kind: "rate"; value: number }
  | { kind: "count"; value?: number; unit: string }
  | { kind: "duration"; value: number }
  | { kind: "trend"; from: number; to: number };

/** One word as the teacher typed it, with the tokens the matchers read. */
export type NoteWord = { text: string; tokens: string[] };

export type NoteAnalysis = {
  parsed: ParsedNote;
  words: NoteWord[];
  segments: NoteSegment[];
  dataPoints: DataPoint[];
};

export type NoteDraft = {
  parsed: ParsedNote;
  applicableFields: NoteFieldKey[];
  noteType: MatchResult;
  domain: MatchResult;
  skill: MatchResult;
  performance: MatchResult;
  context: MatchResult;
  supports: MatchResult[];
  behavior: MatchResult[];
  communication: MatchResult;
  severity: MatchResult;
  evidenceQuality: MatchResult;
  suggestedFollowUps: string[];
  needsTeacherValidation: boolean;
};
