import Link from "next/link";
import { Archive, ArrowLeft } from "lucide-react";
import { MissingPage } from "@/components/errors/missing-page";
import { ClassSetup } from "@/components/onboarding/class-setup";
import { ArchivedRosterStudentActions } from "@/components/roster/archived-roster-student-actions";
import { ArchivedClassGroupActions } from "@/components/roster/archived-class-group-actions";
import { ClassHeading } from "@/components/roster/class-heading";
import { ClassRosterManager } from "@/components/roster/class-roster-manager";
import { NewClass } from "@/components/roster/new-class";
import {
  RosterStudentRow,
  type ActiveClassOption,
} from "@/components/roster/roster-student-row";
import { StudentsOverview } from "@/components/roster/students-overview";
import { getCurrentAppWorkspace } from "@/lib/auth/get-current-workspace";
import {
  listActiveClassGroupsForWorkspace,
  listArchivedClassGroupsForWorkspace,
  type ClassGroupDisplay,
} from "@/lib/classes/class-groups";
import { routes } from "@/lib/routes";
import {
  listArchivedRosterStudentsForWorkspace,
  type ArchivedRosterStudentDisplay,
} from "@/lib/students/archived-roster-students";
import { getActiveRosterForWorkspace } from "@/lib/students/roster-students";
import {
  listStudentEvidenceActivityForWorkspace,
  type StudentEvidenceActivity,
} from "@/lib/students/student-evidence-activity";

type RosterPageProps = {
  searchParams?: Promise<{ classId?: string | string[]; view?: string | string[] }>;
};

function getSingleParam(value: string | string[] | undefined): string | undefined {
  return Array.isArray(value) ? value[0] : value;
}

export const metadata = { title: "Students | ClassTrace" };

const TITLE_CLASS_NAME =
  "font-editorial text-[36px] leading-tight [overflow-wrap:anywhere] sm:text-[46px]";

function SectionLabel({ title, description }: { title: string; description?: string }) {
  return (
    <div>
      <h2 className="font-display text-2xl font-semibold text-fg">{title}</h2>
      {description ? (
        <p className="mt-1 max-w-prose text-sm leading-relaxed text-fg-2">{description}</p>
      ) : null}
    </div>
  );
}

function ArchivedStudentRow({
  student,
  activeClasses,
}: {
  student: ArchivedRosterStudentDisplay;
  activeClasses: ActiveClassOption[];
}) {
  const metaParts = [`@${student.mentionHandle}`];
  if (student.schoolLocalId) {
    metaParts.push(`local ID ${student.schoolLocalId}`);
  }
  if (student.classGroupName) {
    metaParts.push(`was in ${student.classGroupName}`);
  }

  return (
    <li className="border-b border-line last:border-b-0">
      <div className="flex flex-wrap items-end justify-between gap-x-6 gap-y-3 px-4 py-3.5 sm:px-5">
        <div className="min-w-0 flex-1 basis-56">
          <p className="break-words font-display text-lg font-semibold leading-tight [overflow-wrap:anywhere]">
            {student.displayName}
          </p>
          <p className="mt-0.5 break-words text-[13px] text-fg-2 [overflow-wrap:anywhere]">
            {metaParts.join(", ")}
          </p>
        </div>
        <ArchivedRosterStudentActions
          studentId={student.id}
          studentDisplayName={student.displayName}
          activeClasses={activeClasses}
          defaultClassGroupId={student.hasActiveClass ? student.classGroupId : null}
        />
      </div>
    </li>
  );
}

function ArchiveView({
  archivedClasses,
  archivedStudents,
  activeClasses,
}: {
  archivedClasses: ClassGroupDisplay[];
  archivedStudents: ArchivedRosterStudentDisplay[];
  activeClasses: ActiveClassOption[];
}) {
  if (archivedClasses.length === 0 && archivedStudents.length === 0) {
    return (
      <p className="max-w-prose text-[15px] leading-relaxed text-fg-2">
        Nothing is archived. Classes and students you archive are kept here,
        with their saved evidence, until you restore them.
      </p>
    );
  }

  return (
    <div className="space-y-9">
      {archivedStudents.length > 0 ? (
        <section className="space-y-3">
          <SectionLabel
            title="Students"
            description="A restored student comes back with all their saved evidence."
          />
          <ul className="plate overflow-hidden">
            {archivedStudents.map((student) => (
              <ArchivedStudentRow
                key={student.id}
                student={student}
                activeClasses={activeClasses}
              />
            ))}
          </ul>
        </section>
      ) : null}
      {archivedClasses.length > 0 ? (
        <section className="space-y-3">
          <SectionLabel
            title="Classes"
            description="Restore a class to add students to it again."
          />
          <ul className="plate overflow-hidden">
            {archivedClasses.map((classGroup) => (
              <li
                key={classGroup.id}
                className="flex flex-wrap items-center justify-between gap-3 border-b border-line px-4 py-3.5 last:border-b-0 sm:px-5"
              >
                <p className="min-w-0 font-display text-lg font-semibold leading-tight [overflow-wrap:anywhere]">
                  {classGroup.name}
                </p>
                <ArchivedClassGroupActions
                  classGroupId={classGroup.id}
                  className={classGroup.name}
                />
              </li>
            ))}
          </ul>
        </section>
      ) : null}
    </div>
  );
}

export default async function RosterPage({ searchParams }: RosterPageProps) {
  const workspace = await getCurrentAppWorkspace();
  const resolvedSearchParams = searchParams ? await searchParams : {};
  const selectedClassId = getSingleParam(resolvedSearchParams.classId);
  const view = getSingleParam(resolvedSearchParams.view);
  const showArchive = view === "archived";
  const overviewRequested = !selectedClassId && !showArchive;
  const [
    activeClasses,
    archivedClasses,
    { students: activeStudents },
    archivedStudents,
    evidenceActivity,
  ] = await Promise.all([
    listActiveClassGroupsForWorkspace(workspace.workspaceId),
    listArchivedClassGroupsForWorkspace(workspace.workspaceId),
    getActiveRosterForWorkspace(workspace.workspaceId),
    listArchivedRosterStudentsForWorkspace(workspace.workspaceId),
    overviewRequested
      ? listStudentEvidenceActivityForWorkspace(workspace.workspaceId)
      : Promise.resolve(new Map<string, StudentEvidenceActivity>()),
  ]);
  const activeClassOptions = activeClasses.map((classGroup) => ({
    id: classGroup.id,
    name: classGroup.name,
  }));
  const selectedClass =
    selectedClassId && !showArchive
      ? (activeClasses.find((classGroup) => classGroup.id === selectedClassId) ?? null)
      : null;
  const unassignedStudents = activeStudents.filter((student) => !student.hasActiveClass);
  const selectedClassMissing = Boolean(selectedClassId && !selectedClass);
  if (selectedClassMissing && !showArchive) {
    return (
      <MissingPage
        title="This class could not be opened."
        description="Return to your active classes and choose another class."
        primary={{ href: routes.roster, label: "Back to students" }}
      />
    );
  }
  const hasArchive = archivedClasses.length > 0 || archivedStudents.length > 0;
  if (
    overviewRequested &&
    activeClasses.length === 0 &&
    activeStudents.length === 0
  ) {
    return <ClassSetup hasArchive={hasArchive} />;
  }

  const backToStudents = (
    <Link
      href={routes.roster}
      className="focus-ring mb-2 inline-flex min-h-11 items-center gap-2 rounded-md text-sm font-medium text-fg-2 hover:underline"
    >
      <ArrowLeft aria-hidden className="size-4" /> Students
    </Link>
  );

  return (
    <div className="mx-auto w-full max-w-[1100px] px-4 py-6 sm:px-6 lg:px-8 lg:py-10">
      {showArchive ? (
        <>
          <header className="mb-6">
            {backToStudents}
            <h1 className={TITLE_CLASS_NAME}>Archive</h1>
          </header>
          <ArchiveView
            archivedClasses={archivedClasses}
            archivedStudents={archivedStudents}
            activeClasses={activeClassOptions}
          />
        </>
      ) : selectedClass ? (
        <>
          <header className="mb-7">
            {backToStudents}
            <ClassHeading
              key={selectedClass.id}
              id={selectedClass.id}
              name={selectedClass.name}
            />
          </header>
          <ClassRosterManager
            key={selectedClass.id}
            classGroupId={selectedClass.id}
            className={selectedClass.name}
            students={activeStudents.filter(
              (student) =>
                student.hasActiveClass && student.classGroupId === selectedClass.id
            )}
            activeClasses={activeClassOptions}
            existingStudents={[...activeStudents, ...archivedStudents].map(
              ({ mentionHandle, schoolLocalId }) => ({ mentionHandle, schoolLocalId })
            )}
          />
        </>
      ) : (
        <>
          <header className="mb-1 flex flex-wrap items-center justify-between gap-3">
            <h1 className={TITLE_CLASS_NAME}>Students</h1>
            <NewClass />
          </header>
          {unassignedStudents.length > 0 ? (
            <section className="mb-8 mt-3 rounded-2xl bg-live-soft px-4 pb-2 pt-4 sm:px-5">
              <SectionLabel
                title="These students need a class"
                description="Edit each one to choose a class. Capture opens again once everyone has one."
              />
              <ul className="mt-2 divide-y divide-line">
                {unassignedStudents.map((student) => (
                  <RosterStudentRow
                    key={student.id}
                    student={student}
                    activeClasses={activeClassOptions}
                    showClassName
                  />
                ))}
              </ul>
            </section>
          ) : null}
          <StudentsOverview
            classes={activeClassOptions}
            students={activeStudents.flatMap(
              ({ id, displayName, mentionHandle, classGroupId, hasActiveClass }) =>
                hasActiveClass && classGroupId
                  ? [
                      {
                        id,
                        displayName,
                        mentionHandle,
                        classGroupId,
                        activity: evidenceActivity.get(id),
                      },
                    ]
                  : []
            )}
          />
          {hasArchive ? (
            <Link
              href={`${routes.roster}?view=archived`}
              className="focus-ring mt-8 inline-flex min-h-11 items-center gap-2 rounded-md text-sm font-medium text-fg-2 hover:underline"
            >
              <Archive aria-hidden className="size-4" />
              Archived classes and students
            </Link>
          ) : null}
        </>
      )}
    </div>
  );
}
