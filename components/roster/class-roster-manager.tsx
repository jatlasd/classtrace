import { AddStudentsForm } from "@/components/roster/add-students-form";
import {
  RosterStudentRow,
  type ActiveClassOption,
} from "@/components/roster/roster-student-row";
import type { ExistingRosterImportStudent } from "@/lib/import/parse-roster-import";
import type { RosterStudentDisplay } from "@/lib/students/roster-students";

type ClassRosterManagerProps = {
  classGroupId: string;
  className: string;
  students: RosterStudentDisplay[];
  activeClasses: ActiveClassOption[];
  existingStudents: ExistingRosterImportStudent[];
};

export function ClassRosterManager({
  classGroupId,
  className,
  students,
  activeClasses,
  existingStudents,
}: ClassRosterManagerProps) {
  return (
    <div className="grid items-start gap-8 lg:grid-cols-[minmax(0,1fr)_22rem] lg:gap-12">
      <div className="lg:sticky lg:top-24 lg:order-last">
        <AddStudentsForm
          classGroupId={classGroupId}
          existingStudents={existingStudents}
        />
      </div>
      <section aria-labelledby="class-students-heading" className="min-w-0">
        <h2
          id="class-students-heading"
          className="border-b-2 border-fg pb-2 font-display text-2xl font-semibold"
        >
          {students.length === 0
            ? "Nobody here yet"
            : `${students.length} ${students.length === 1 ? "student" : "students"}`}
        </h2>
        {students.length > 0 ? (
          <ul
            className="divide-y divide-line"
            aria-label={`Students in ${className}`}
          >
            {students.map((student) => (
              <RosterStudentRow
                key={student.id}
                student={student}
                activeClasses={activeClasses}
                showClassName={false}
              />
            ))}
          </ul>
        ) : null}
      </section>
    </div>
  );
}
