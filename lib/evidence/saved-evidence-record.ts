/** Columns every saved-evidence view reads. Queries add their own scoping and order. */
export const savedEvidenceSelect = {
  id: true,
  evidenceDate: true,
  evidenceNote: true,
  summary: true,
  evidenceType: true,
  topic: true,
  performance: true,
  behavior: true,
  tags: true,
  followUpNeeded: true,
  followUpNotes: true,
  validatedAt: true,
  createdAt: true,
  photo: { select: { id: true, width: true, height: true } },
} as const;

/** For views that mix students, such as Feed and Explore. */
export const studentSavedEvidenceSelect = {
  ...savedEvidenceSelect,
  rosterStudentId: true,
  rosterStudent: {
    select: { id: true, displayName: true, mentionHandle: true },
  },
  classGroup: { select: { name: true } },
} as const;

export type SavedEvidenceFromDatabase = {
  id: string;
  evidenceDate: Date;
  evidenceNote: string | null;
  summary: string | null;
  evidenceType: string | null;
  topic: string | null;
  performance: string | null;
  behavior: string | null;
  tags: string[];
  followUpNeeded: boolean;
  followUpNotes: string | null;
  validatedAt: Date;
  createdAt: Date;
  photo?: { id: string; width: number; height: number } | null;
};

export type StudentSavedEvidenceFromDatabase = SavedEvidenceFromDatabase & {
  rosterStudentId: string;
  rosterStudent: { id: string; displayName: string; mentionHandle: string };
  classGroup: { name: string } | null;
};

export type SavedEvidenceRecord = {
  id: string;
  evidenceDate: string;
  evidenceNote?: string;
  summary?: string;
  evidenceType?: string;
  hasPhoto: boolean;
  photoWidth?: number;
  photoHeight?: number;
  topic?: string;
  performance?: string;
  behavior?: string;
  tags: string[];
  followUpNeeded: boolean;
  followUpNotes?: string;
  validatedAt: string;
  createdAt: string;
};

export type StudentSavedEvidenceRecord = SavedEvidenceRecord & {
  rosterStudentId: string;
  studentDisplayName: string;
  studentMentionHandle: string;
  classGroupName?: string;
};

/** Trims text fields and omits the blank ones, so clients never receive empty keys. */
export function presentText<Key extends string>(
  fields: Record<Key, string | null | undefined>
): Partial<Record<Key, string>> {
  const present: Partial<Record<Key, string>> = {};
  for (const key in fields) {
    const text = fields[key]?.trim();
    if (text) present[key] = text;
  }
  return present;
}

export function toSavedEvidenceRecord(record: SavedEvidenceFromDatabase): SavedEvidenceRecord {
  return {
    id: record.id,
    evidenceDate: record.evidenceDate.toISOString(),
    hasPhoto: Boolean(record.photo),
    ...(record.photo
      ? { photoWidth: record.photo.width, photoHeight: record.photo.height }
      : {}),
    tags: [...record.tags],
    followUpNeeded: record.followUpNeeded,
    validatedAt: record.validatedAt.toISOString(),
    createdAt: record.createdAt.toISOString(),
    ...presentText({
      evidenceNote: record.evidenceNote,
      summary: record.summary,
      evidenceType: record.evidenceType,
      topic: record.topic,
      performance: record.performance,
      behavior: record.behavior,
      followUpNotes: record.followUpNotes,
    }),
  };
}

export function toStudentSavedEvidenceRecord(
  record: StudentSavedEvidenceFromDatabase
): StudentSavedEvidenceRecord {
  return {
    ...toSavedEvidenceRecord(record),
    rosterStudentId: record.rosterStudentId,
    studentDisplayName: record.rosterStudent.displayName,
    studentMentionHandle: record.rosterStudent.mentionHandle,
    ...presentText({ classGroupName: record.classGroup?.name }),
  };
}
