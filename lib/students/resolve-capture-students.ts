export type CaptureRosterStudent = {
  id: string;
  displayName: string;
  mentionHandle: string;
  classGroupName: string | null;
};

export type CaptureStudentResolution =
  | { status: "no_student_mentioned" }
  | { status: "unresolved_student"; unresolvedMentions: string[] }
  | { status: "multiple_students"; students: CaptureRosterStudent[] }
  | { status: "resolved_one_student"; student: CaptureRosterStudent };

export type StudentMentionRef =
  | { status: "resolved"; student: CaptureRosterStudent }
  | { status: "unresolved"; mention: string };

function normalizeMention(value: string): string {
  return value.replace(/^@/, "").trim().toLowerCase();
}

function indexByHandle(
  roster: CaptureRosterStudent[]
): Map<string, CaptureRosterStudent> {
  return new Map(
    roster.map((student) => [normalizeMention(student.mentionHandle), student])
  );
}

export function resolveStudentMentions(
  mentions: string[],
  roster: CaptureRosterStudent[]
): StudentMentionRef[] {
  const studentsByHandle = indexByHandle(roster);
  const resolvedStudentIds = new Set<string>();
  const refs: StudentMentionRef[] = [];

  for (const mention of mentions) {
    const student = studentsByHandle.get(normalizeMention(mention));
    if (!student) {
      refs.push({ status: "unresolved", mention });
    } else if (!resolvedStudentIds.has(student.id)) {
      resolvedStudentIds.add(student.id);
      refs.push({ status: "resolved", student });
    }
  }

  return refs;
}

export function resolveCaptureStudents(
  mentions: string[],
  roster: CaptureRosterStudent[]
): CaptureStudentResolution {
  if (mentions.length === 0) {
    return { status: "no_student_mentioned" };
  }

  const studentsByHandle = indexByHandle(roster);
  const distinctMentions = new Map<string, string>();
  const resolvedStudents = new Map<string, CaptureRosterStudent>();

  for (const mention of mentions) {
    const normalizedMention = normalizeMention(mention);
    if (!distinctMentions.has(normalizedMention)) {
      distinctMentions.set(normalizedMention, mention);
    }
    const student = studentsByHandle.get(normalizedMention);
    if (!student) {
      continue;
    }
    resolvedStudents.set(student.id, student);
  }

  const students = [...resolvedStudents.values()];

  if (distinctMentions.size > 1) {
    return { status: "multiple_students", students };
  }

  if (students.length === 0) {
    return {
      status: "unresolved_student",
      unresolvedMentions: [...distinctMentions.values()],
    };
  }

  return { status: "resolved_one_student", student: students[0] };
}
