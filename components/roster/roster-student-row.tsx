"use client";

import Link from "next/link";
import { StudentInitial } from "@/components/students/student-initial";
import { ChevronDown } from "lucide-react";
import { useRef, useState } from "react";
import { RosterStudentEditForm } from "@/components/roster/roster-student-edit-form";
import { RosterStudentRowActions } from "@/components/roster/roster-student-row-actions";
import { Button } from "@/components/ui/button";
import type { ClassRosterStudentDisplay } from "@/lib/classes/class-groups";
import { routes } from "@/lib/routes";
import type { RosterStudentDisplay } from "@/lib/students/roster-students";

export type ActiveClassOption = {
  id: string;
  name: string;
};

export function RosterStudentRow({
  student,
  activeClasses,
  showClassName,
}: {
  student: RosterStudentDisplay | ClassRosterStudentDisplay;
  activeClasses: ActiveClassOption[];
  showClassName: boolean;
}) {
  const manageRef = useRef<HTMLButtonElement>(null);
  const [isManaging, setIsManaging] = useState(false);
  const classGroupId = "classGroupId" in student ? student.classGroupId : null;
  const classGroupName =
    "classGroupName" in student ? student.classGroupName : null;
  const schoolLocalId = student.schoolLocalId;
  const managementId = `roster-student-manage-${student.id}`;

  const metaParts = [`@${student.mentionHandle}`];
  if (showClassName) {
    metaParts.push(classGroupName || "Needs class");
  }
  if (schoolLocalId) {
    metaParts.push(`ID ${schoolLocalId}`);
  }

  return (
    <li className="min-w-0">
      <div className="flex items-center gap-2 py-3">
        <Link
          href={routes.student(student.id)}
          aria-label={`Open ${student.displayName} timeline`}
          className="-m-1.5 flex min-w-0 flex-1 items-center gap-3 rounded-sm p-1.5 outline-none transition-colors hover:bg-well focus-visible:ring-2 focus-visible:ring-live-bright focus-visible:ring-offset-2 focus-visible:ring-offset-base"
        >
          <StudentInitial name={student.displayName} />
          <span className="min-w-0">
            <span className="block break-words font-display text-xl font-semibold leading-tight text-fg [overflow-wrap:anywhere]">
              {student.displayName}
            </span>
            <span className="mt-0.5 block break-words text-[13px] text-fg-2 [overflow-wrap:anywhere]">
              {metaParts.join(" · ")}
            </span>
          </span>
        </Link>
        <Button
          type="button"
          variant="ghost"
          size="sm"
          ref={manageRef}
          className="min-h-11 rounded-full aria-expanded:bg-well lg:min-h-9"
          onClick={() => setIsManaging((current) => !current)}
          aria-expanded={isManaging}
          aria-controls={managementId}
          aria-label={`Manage student ${student.displayName}`}
        >
          Manage
          <ChevronDown aria-hidden className={isManaging ? "rotate-180" : ""} />
        </Button>
      </div>
      {isManaging ? (
        <div
          id={managementId}
          className="plate mb-4 space-y-4 p-4 sm:p-5"
        >
          <RosterStudentEditForm
            student={{
              id: student.id,
              displayName: student.displayName,
              mentionHandle: student.mentionHandle,
              schoolLocalId,
              classGroupId,
            }}
            activeClasses={activeClasses}
            onClose={() => {
              setIsManaging(false);
              manageRef.current?.focus();
            }}
          />
          <RosterStudentRowActions
            studentId={student.id}
            studentDisplayName={student.displayName}
          />
        </div>
      ) : null}
    </li>
  );
}
