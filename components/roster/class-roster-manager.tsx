"use client";

import { ClipboardList, Settings2, UserPlus } from "lucide-react";
import { useState } from "react";
import { ClassGroupActions } from "@/components/roster/class-group-actions";
import { ManualStudentEntryForm } from "@/components/roster/manual-student-entry-form";
import {
  RosterStudentRow,
  type ActiveClassOption,
} from "@/components/roster/roster-student-row";
import { RosterImportForm } from "@/components/roster/roster-import-form";
import type { ClassRosterStudentDisplay } from "@/lib/classes/class-groups";
import type { ExistingRosterImportStudent } from "@/lib/import/parse-roster-import";
import type { RosterStudentDisplay } from "@/lib/students/roster-students";

type ClassRosterManagerProps = {
  classGroupId: string;
  className: string;
  initialStudents: ClassRosterStudentDisplay[];
  activeClasses: ActiveClassOption[];
  existingImportStudents: ExistingRosterImportStudent[];
};

const tools = [
  { id: "add", label: "Add student", icon: UserPlus },
  { id: "paste", label: "Paste list", icon: ClipboardList },
  { id: "settings", label: "Class settings", icon: Settings2 },
] as const;

export function ClassRosterManager({
  classGroupId,
  className,
  initialStudents,
  activeClasses,
  existingImportStudents,
}: ClassRosterManagerProps) {
  const [students, setStudents] = useState(initialStudents);

  const [panel, setPanel] = useState<(typeof tools)[number]["id"] | null>(
    initialStudents.length ? null : "add"
  );

  function handleStudentCreated(student: RosterStudentDisplay): void {
    const createdStudent: ClassRosterStudentDisplay = {
      id: student.id,
      displayName: student.displayName,
      mentionHandle: student.mentionHandle,
      schoolLocalId: student.schoolLocalId,
      classGroupId,
      createdAt: student.createdAt,
    };

    setStudents((currentStudents) =>
      currentStudents.some((currentStudent) => currentStudent.id === student.id)
        ? currentStudents
        : [...currentStudents, createdStudent]
    );
  }

  return (
    <div className="space-y-6">
      <div>
        <div className="grid grid-cols-3 gap-1 rounded-xl bg-fg p-1.5 sm:flex sm:gap-2">
          {tools.map(({ id, label, icon: Icon }) => (
            <button
              key={id}
              type="button"
              aria-label={id === "add" ? "Add student form" : undefined}
              aria-expanded={panel === id}
              aria-controls={`class-${id}`}
              onClick={() => setPanel(panel === id ? null : id)}
              className="focus-ring flex min-h-14 flex-col items-center justify-center gap-1 rounded-lg px-1 py-2 text-[13px] font-semibold leading-tight text-[color:var(--base)] hover:bg-white/10 aria-expanded:bg-live-bright aria-expanded:text-live-fg sm:min-h-11 sm:flex-row sm:gap-2 sm:px-5 sm:text-[15px] sm:last:ml-auto"
            >
              <Icon aria-hidden className="size-[18px]" />
              {label}
            </button>
          ))}
        </div>
        <div id="class-add" hidden={panel !== "add"} className="plate mt-3 p-4 sm:p-6">
          <ManualStudentEntryForm
            isFirstStudent={!students.length}
            classGroupId={classGroupId}
            className={className}
            onStudentCreated={handleStudentCreated}
          />
        </div>
        <div id="class-paste" hidden={panel !== "paste"} className="plate mt-3 p-4 sm:p-6">
          <h2 className="mb-2 font-display text-2xl font-semibold">Paste several students</h2>
          <RosterImportForm
            existingStudents={existingImportStudents}
            classGroupId={classGroupId}
            className={className}
          />
        </div>
        <div
          id="class-settings"
          hidden={panel !== "settings"}
          className="plate mt-3 p-4 sm:p-6"
        >
          <ClassGroupActions classGroupId={classGroupId} className={className} />
        </div>
      </div>

      {students.length === 0 ? (
        <p className="text-[15px] text-fg-2">No students in this class yet.</p>
      ) : (
        <section>
          <h2 className="flex items-center gap-3 border-b-2 border-fg pb-3 font-display text-2xl font-semibold">
            Students
            <span className="label rounded-full bg-well px-2.5 py-1 tabular-nums">
              {students.length}
            </span>
          </h2>
          <ul className="divide-y divide-line" aria-label={`Students in ${className}`}>
            {students.map((student) => (
              <RosterStudentRow
                key={student.id}
                student={student}
                activeClasses={activeClasses}
                showClassName={false}
              />
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}
