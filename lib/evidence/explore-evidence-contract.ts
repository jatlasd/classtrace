import type { StudentSavedEvidenceRecord } from "@/lib/evidence/saved-evidence-record";

export const EXPLORE_QUERY_VERSION = 3 as const;

export const EXPLORE_EVIDENCE_PAGE_SIZE = 25;
export const EXPLORE_STUDENT_PAGE_SIZE = 20;
export const EXPLORE_SUPPORTING_PAGE_SIZE = 10;
export const MAX_EXPLORE_PAGE = 10_000;
export const EXPLORE_REPORT_MAX_RECORDS = 300;

export type ExploreResultView = "evidence" | "students";
/** Whether a record needs every chosen tag, or any one of them. */
export type ExploreTagMatch = "all" | "any";

export type ExploreDateCondition =
  | { rule: "all" }
  | { rule: "range"; startDate: string; endDate: string }
  | { rule: "last7" }
  | { rule: "last30" }
  | { rule: "thisMonth" };

export type ExploreEvidenceQuery = {
  version: typeof EXPLORE_QUERY_VERSION;
  resultView: ExploreResultView;
  /** Words to find in the note, filing, student or class. */
  text: string;
  studentIds: string[];
  tags: string[];
  tagMatch: ExploreTagMatch;
  evidenceTypes: string[];
  topics: string[];
  date: ExploreDateCondition;
  classIds: string[];
  withPhoto: boolean;
  withFollowUp: boolean;
};

export type ExploreDateExecutionContext = {
  currentOffsetMinutes: number;
  startOffsetMinutes: number;
  endOffsetMinutes: number;
};

export type ExploreQueryRequest = {
  query: ExploreEvidenceQuery;
  page: number;
  dateContext: ExploreDateExecutionContext;
};

export type ExploreReportRequest = {
  query: ExploreEvidenceQuery;
  dateContext: ExploreDateExecutionContext;
};

export type ExploreSupportingEvidenceRequest = {
  query: ExploreEvidenceQuery;
  studentId: string;
  page: number;
  dateContext: ExploreDateExecutionContext;
};

export type ExploreResultCounts = {
  evidence: number;
  students: number;
};

export type ExploreEvidenceResults = {
  view: "evidence";
  counts: ExploreResultCounts;
  records: StudentSavedEvidenceRecord[];
  page: number;
  hasNewer: boolean;
  hasOlder: boolean;
};

export type ExploreStudentGroup = {
  id: string;
  displayName: string;
  mentionHandle: string;
  classGroupName?: string;
  matchingEvidenceCount: number;
};

export type ExploreStudentResults = {
  view: "students";
  counts: ExploreResultCounts;
  students: ExploreStudentGroup[];
  page: number;
  hasNewer: boolean;
  hasOlder: boolean;
};

export type ExploreQueryResults =
  | ExploreEvidenceResults
  | ExploreStudentResults;

export type ExploreQueryActionResult =
  | { success: true; results: ExploreQueryResults }
  | { success: false; error: string };

export type ExploreReportActionResult =
  | {
      success: true;
      records: StudentSavedEvidenceRecord[];
      totalCount: number;
    }
  | { success: false; error: string };

export type ExploreSupportingEvidenceActionResult =
  | {
      success: true;
      studentId: string;
      records: StudentSavedEvidenceRecord[];
      page: number;
      hasNewer: boolean;
      hasOlder: boolean;
    }
  | { success: false; error: string };

export type ExploreStudentOption = {
  id: string;
  label: string;
  description: string;
};

export type ExploreClassOption = {
  id: string;
  label: string;
  description?: string;
};

/** Something evidence was filed under, and how often where that is known. */
export type ExploreFilingOption = {
  id: string;
  label: string;
  description?: string;
};

export type ExploreEvidenceOptions = {
  students: ExploreStudentOption[];
  classes: ExploreClassOption[];
  tags: ExploreFilingOption[];
  topics: ExploreFilingOption[];
  /** Every type when this is left out. */
  types?: ExploreFilingOption[];
  /** How many records have each. Left out when that is not known. */
  counts?: { withFollowUp: number; withPhoto: number };
};

export const DEFAULT_EXPLORE_QUERY: ExploreEvidenceQuery = {
  version: EXPLORE_QUERY_VERSION,
  resultView: "evidence",
  text: "",
  studentIds: [],
  tags: [],
  tagMatch: "all",
  evidenceTypes: [],
  topics: [],
  date: { rule: "all" },
  classIds: [],
  withPhoto: false,
  withFollowUp: false,
};

/** Everything saved about one student. */
export const studentEvidenceQuery = (
  studentId: string
): ExploreEvidenceQuery => ({
  ...DEFAULT_EXPLORE_QUERY,
  studentIds: [studentId],
});
