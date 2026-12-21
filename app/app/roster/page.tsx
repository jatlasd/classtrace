import Link from "next/link";
import { Archive, ArrowLeft, ArrowRight, ChevronDown, PenLine, Plus } from "lucide-react";
import { MissingPage } from "@/components/errors/missing-page";
import { StudentInitial } from "@/components/students/student-initial";
import { RelativeDay } from "@/components/evidence/relative-day";
import { ArchivedRosterStudentActions } from "@/components/roster/archived-roster-student-actions";
import { ArchivedClassGroupActions } from "@/components/roster/archived-class-group-actions";
import { ClassRosterManager } from "@/components/roster/class-roster-manager";
import { ClassGroupForm } from "@/components/roster/class-group-form";
import {
  RosterStudentRow,
  type ActiveClassOption,
} from "@/components/roster/roster-student-row";
import { Button } from "@/components/ui/button";
import { getCurrentAppWorkspace } from "@/lib/auth/get-current-workspace";
import {
  getClassRosterReadinessForWorkspace,
  listActiveClassGroupsForWorkspace,
  listActiveRosterStudentsForClass,
  listArchivedClassGroupsForWorkspace,
  type ClassGroupDisplay,
  type ClassRosterStudentDisplay,
} from "@/lib/classes/class-groups";
import {
  listArchivedRosterStudentsForWorkspace,
  type ArchivedRosterStudentDisplay,
} from "@/lib/students/archived-roster-students";
import { listExistingRosterImportStudentsForWorkspace } from "@/lib/import/roster-import";
import { type ExistingRosterImportStudent } from "@/lib/import/parse-roster-import";
import { routes } from "@/lib/routes";
import {
  listStudentEvidenceActivityForWorkspace,
  type StudentEvidenceActivity,
} from "@/lib/students/student-evidence-activity";
import {
  listActiveRosterStudentsForWorkspace,
  type RosterStudentDisplay,
} from "@/lib/students/roster-students";

type RosterPageProps = {
  searchParams?: Promise<{ classId?: string | string[]; view?: string | string[] }>;
};

function getSingleParam(value: string | string[] | undefined): string | undefined {
  return Array.isArray(value) ? value[0] : value;
}

export const metadata = { title: "Students | ClassTrace" };

function classHref(classGroupId: string): string {
  return `${routes.roster}?classId=${classGroupId}`;
}

function archiveHref(): string {
  return `${routes.roster}?view=archived`;
}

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
    metaParts.push(`ID ${student.schoolLocalId}`);
  }
  metaParts.push(
    student.classGroupName ? `Was in ${student.classGroupName}` : "Needs active class"
  );

  return (
    <li className="border-b border-line last:border-b-0">
      <div className="flex flex-wrap items-end justify-between gap-x-6 gap-y-3 px-4 py-3.5 sm:px-5">
        <div className="min-w-0 flex-1 basis-56">
          <p className="break-words font-display text-lg font-semibold leading-tight text-fg-2 [overflow-wrap:anywhere]">
            {student.displayName}
          </p>
          <p className="mt-0.5 break-words text-[13px] text-fg-2 [overflow-wrap:anywhere]">
            {metaParts.join(" · ")}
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

const STALE_OBSERVATION_DAYS = 14;

function StudentsOverview({
  workspaceId,
  activeClasses,
  activeStudents,
  evidenceActivity,
  hasArchive,
}: {
  workspaceId: string;
  activeClasses: ClassGroupDisplay[];
  activeStudents: RosterStudentDisplay[];
  evidenceActivity: Map<string, StudentEvidenceActivity>;
  hasArchive: boolean;
}) {
  const archiveLink = hasArchive ? (
    <Link
      href={archiveHref()}
      className="focus-ring inline-flex min-h-11 items-center gap-2 rounded-md text-sm font-medium text-fg-2 hover:underline"
    >
      <Archive aria-hidden className="size-4" />
      View archive
    </Link>
  ) : null;

  if (activeClasses.length === 0) {
    return (
      <section className="plate max-w-2xl p-5 sm:p-8">
        <h2 className="font-display text-2xl font-semibold">Start with one class</h2>
        <p className="mt-2 max-w-[52ch] text-[15px] leading-relaxed text-fg-2">
          Give your class a name, then add students one at a time or paste a list. Use fictional
          students only during the beta.
        </p>
        <div className="mt-5 max-w-md">
          <ClassGroupForm workspaceId={workspaceId} />
          {archiveLink}
        </div>
      </section>
    );
  }

  const groups = activeClasses.map((group) => ({
    ...group,
    students: activeStudents.filter(
      (student) => student.classGroupId === group.id && student.hasActiveClass
    ),
  }));
  const index = (
    <ul className="divide-y divide-line">
      {groups.map(({ id, name, students }) => (
        <li key={id}>
          <a
            href={`#class-${id}`}
            className="focus-ring flex min-h-12 items-center justify-between gap-3 rounded-md py-2 text-[15px] font-medium hover:underline"
          >
            <span className="[overflow-wrap:anywhere]">{name}</span>
            <span className="label tabular-nums text-fg-2">
              {students.length}
              <span className="sr-only"> students</span>
            </span>
          </a>
        </li>
      ))}
    </ul>
  );

  return (
    <div className="grid items-start gap-6 lg:grid-cols-[16rem_minmax(0,1fr)] lg:gap-12">
      <nav
        aria-label="Classes"
        className="min-w-0 lg:sticky lg:top-24 lg:max-h-[calc(100dvh-7rem)] lg:overflow-y-auto lg:px-1"
      >
        <div className="hidden lg:block">
          <h2 className="flex min-h-[46px] items-center border-b-2 border-fg pb-2 font-display text-2xl font-semibold">
            Classes
          </h2>
          {index}
        </div>
        <div className="flex flex-wrap items-start justify-between gap-x-4 border-y border-line lg:block lg:border-b-0 lg:pt-2">
          {groups.length > 1 ? (
            <details className="group basis-full border-b border-line lg:hidden">
              <summary className="focus-ring flex min-h-12 cursor-pointer list-none items-center justify-between rounded-md text-sm font-semibold">
                Jump to class
                <ChevronDown aria-hidden className="size-4 group-open:rotate-180" />
              </summary>
              {index}
            </details>
          ) : null}
          <details className="group min-w-0 open:basis-full">
            <summary className="focus-ring flex min-h-11 w-fit cursor-pointer list-none items-center gap-2 rounded-md text-sm font-semibold">
              <Plus aria-hidden className="size-4 group-open:rotate-45" />
              New class
            </summary>
            <div className="max-w-sm pb-4">
              <ClassGroupForm workspaceId={workspaceId} />
            </div>
          </details>
          {archiveLink}
        </div>
        {activeStudents.length > 0 ? (
          <p className="mt-3 text-[13px] leading-relaxed text-fg-2">
            Last observation dates appear in bold after two weeks.
          </p>
        ) : null}
      </nav>
      <div className="min-w-0 space-y-9">
        {groups.map(({ id, name, students }) => (
          <section key={id} aria-labelledby={`class-${id}`}>
            <div className="flex items-center justify-between gap-x-3 border-b-2 border-fg pb-2">
              <h2
                id={`class-${id}`}
                tabIndex={-1}
                className="scroll-mt-24 font-display text-2xl font-semibold leading-tight outline-none [overflow-wrap:anywhere]"
              >
                {name}
              </h2>
              <Button
                asChild
                variant="ghost"
                size="sm"
                className="min-h-11 rounded-full px-1 lg:min-h-9"
              >
                <Link href={classHref(id)} aria-label={`Manage class ${name}`}>
                  <span>
                    Manage<span className="max-sm:hidden"> class</span>
                  </span>{" "}
                  <ArrowRight aria-hidden />
                </Link>
              </Button>
            </div>
            {students.length === 0 ? (
              <p className="mt-4 text-[15px] text-fg-2">
                No students yet.{" "}
                <Link
                  href={classHref(id)}
                  className="focus-ring font-semibold text-fg underline underline-offset-4"
                >
                  Add the first one
                </Link>
              </p>
            ) : (
              <>
                <div className="hidden grid-cols-[minmax(0,1fr)_9rem_8rem_1rem] gap-x-3 border-b border-line py-2 text-[13px] font-medium text-fg-2 sm:grid">
                  <span>Student</span>
                  <span>Saved observations</span>
                  <span className="text-right">Last observation</span>
                </div>
                <ul className="divide-y divide-line">
                  {students.map((student) => {
                    const activity = evidenceActivity.get(student.id);
                    const count = activity?.evidenceCount ?? 0;
                    return (
                      <li key={student.id}>
                        <Link
                          href={routes.student(student.id)}
                          className="focus-ring group -mx-2 grid grid-cols-[auto_minmax(0,1fr)_auto_auto] items-center gap-x-2 sm:gap-x-3 rounded-lg px-2 py-3 hover:bg-well sm:grid-cols-[auto_minmax(0,1fr)_9rem_8rem_auto]"
                        >
                          <span className="row-span-2 sm:row-span-1">
                            <StudentInitial name={student.displayName} />
                          </span>
                          <span className="row-span-2 min-w-0 [overflow-wrap:anywhere] sm:row-span-1">
                            <span className="block font-display text-xl font-semibold leading-tight">
                              {student.displayName}
                            </span>
                            <span className="block text-[13px] text-fg-2">
                              @{student.mentionHandle}
                            </span>
                          </span>
                          <span className="max-w-36 text-right text-xs min-[375px]:max-sm:max-w-44 min-[375px]:max-sm:text-[13px] tabular-nums text-fg-2 sm:max-w-none sm:text-left sm:text-sm">
                            {count}{" "}
                            <span className="sm:sr-only">
                              saved {count === 1 ? "observation" : "observations"}
                            </span>
                          </span>
                          <span className="col-start-3 max-w-36 text-right text-xs min-[375px]:max-sm:max-w-44 min-[375px]:max-sm:text-[13px] text-fg-2 sm:col-auto sm:max-w-none sm:text-sm">
                            {activity?.lastEvidenceDate ? (
                              <>
                                <span className="sm:sr-only">Last noted{" "}</span>
                                <RelativeDay
                                  value={activity.lastEvidenceDate}
                                  staleAfterDays={STALE_OBSERVATION_DAYS}
                                  staleClassName="font-semibold text-live"
                                />
                              </>
                            ) : (
                              <span className="hidden sm:inline">None yet</span>
                            )}
                          </span>
                          <ArrowRight
                            aria-hidden
                            className="col-start-4 row-span-2 row-start-1 size-4 text-fg-3 group-hover:text-fg sm:col-auto sm:row-auto"
                          />
                        </Link>
                      </li>
                    );
                  })}
                </ul>
              </>
            )}
          </section>
        ))}
      </div>
    </div>
  );
}

function ArchivedClassesView({ archivedClasses }: { archivedClasses: ClassGroupDisplay[] }) {
  return (
    <section className="space-y-4">
      <SectionLabel
        title="Archived classes"
        description="Restore a class to add students to it again."
      />
      {archivedClasses.length === 0 ? (
        <p className="px-1 text-sm leading-relaxed text-fg-2">No archived classes yet.</p>
      ) : (
        <ul className="plate overflow-hidden">
          {archivedClasses.map((classGroup) => (
            <li
              key={classGroup.id}
              className="border-b border-line px-4 py-3.5 last:border-b-0 sm:px-5"
            >
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <p className="break-words font-display text-lg font-semibold leading-tight text-fg-2 [overflow-wrap:anywhere]">
                    {classGroup.name}
                  </p>
                  <p className="mt-0.5 text-[13px] text-fg-2">Archived class</p>
                </div>
                <ArchivedClassGroupActions
                  classGroupId={classGroup.id}
                  className={classGroup.name}
                />
              </div>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

function OpenClassView({
  classGroup,
  students,
  activeClasses,
  existingImportStudents,
  canContinueToFeed,
}: {
  classGroup: ClassGroupDisplay;
  students: ClassRosterStudentDisplay[];
  activeClasses: ActiveClassOption[];
  existingImportStudents: ExistingRosterImportStudent[];
  canContinueToFeed: boolean;
}) {
  const rosterRevision = JSON.stringify(
    students.map((student) => ({
      id: student.id,
      displayName: student.displayName,
      mentionHandle: student.mentionHandle,
      schoolLocalId: student.schoolLocalId,
      classGroupId: student.classGroupId,
    }))
  );

  return (
    <section className="space-y-5">
      {!canContinueToFeed && students.length > 0 ? (
        <p className="max-w-prose rounded-md border-l-2 border-live-bright bg-live-soft px-3 py-2 text-sm leading-relaxed text-fg-2">
          Finish assigning every active student to an active class before opening Capture.
        </p>
      ) : null}

      <ClassRosterManager
        key={`${classGroup.id}:${rosterRevision}`}
        classGroupId={classGroup.id}
        className={classGroup.name}
        initialStudents={students}
        activeClasses={activeClasses}
        existingImportStudents={existingImportStudents}
      />
    </section>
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
    activeStudents,
    archivedStudents,
    classReadiness,
    evidenceActivity,
  ] = await Promise.all([
    listActiveClassGroupsForWorkspace(workspace.workspaceId),
    listArchivedClassGroupsForWorkspace(workspace.workspaceId),
    listActiveRosterStudentsForWorkspace(workspace.workspaceId),
    listArchivedRosterStudentsForWorkspace(workspace.workspaceId),
    getClassRosterReadinessForWorkspace(workspace.workspaceId),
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
  const [selectedClassStudents, existingImportStudents] = selectedClass
    ? await Promise.all([
        listActiveRosterStudentsForClass({
          workspaceId: workspace.workspaceId,
          classGroupId: selectedClass.id,
        }),
        listExistingRosterImportStudentsForWorkspace(workspace.workspaceId),
      ])
    : [null, []];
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
  const readyForCapture = classReadiness.readyForClassFirstRoster;
  const hasArchive = archivedClasses.length > 0 || archivedStudents.length > 0;
  const count = activeStudents.length;

  return (
    <div className="mx-auto w-full max-w-[1100px] px-4 py-6 sm:px-6 lg:px-8 lg:py-10">
      <header className="mb-6">
        {!overviewRequested ? (
          <Link
            href={routes.roster}
            className="focus-ring mb-2 inline-flex min-h-11 items-center gap-2 rounded-md text-sm font-medium text-fg-2 hover:underline"
          >
            <ArrowLeft aria-hidden className="size-4" /> Students
          </Link>
        ) : null}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h1 className="font-editorial text-[36px] leading-tight [overflow-wrap:anywhere] sm:text-[46px]">
            {showArchive ? "Archive" : (selectedClass?.name ?? "Students")}
          </h1>
          {overviewRequested && readyForCapture ? (
            <Button asChild className="rounded-full">
              <Link href={routes.feed}>
                <PenLine aria-hidden />
                Capture
              </Link>
            </Button>
          ) : null}
        </div>
        {overviewRequested && activeClasses.length > 0 ? (
          <p className="mt-1 text-[15px] text-fg-2">
            {count === 0
              ? "Add a student to a class to start capturing evidence."
              : `${count} active ${count === 1 ? "student" : "students"} · ${activeClasses.length} ${activeClasses.length === 1 ? "class" : "classes"}`}
          </p>
        ) : null}
      </header>

      {showArchive ? (
        <div className="space-y-9">
          <ArchivedClassesView archivedClasses={archivedClasses} />
          {archivedStudents.length > 0 ? (
            <section className="space-y-3">
              <SectionLabel
                title="Archived students"
                description="Restore a student when they return. Their saved evidence stays attached to the same record."
              />
              <ul className="plate overflow-hidden">
                {archivedStudents.map((student) => (
                  <ArchivedStudentRow
                    key={student.id}
                    student={student}
                    activeClasses={activeClassOptions}
                  />
                ))}
              </ul>
            </section>
          ) : null}
        </div>
      ) : selectedClass ? (
        <OpenClassView
          classGroup={selectedClass}
          students={selectedClassStudents ?? []}
          activeClasses={activeClassOptions}
          existingImportStudents={existingImportStudents}
          canContinueToFeed={readyForCapture}
        />
      ) : (
        <div className="space-y-12">
          {unassignedStudents.length > 0 ? (
            <section className="space-y-3 rounded-lg border-l-2 border-live-bright pl-4">
              <SectionLabel
                title="Needs class"
                description="Assign these students to an active class before capture is ready."
              />
              <ul className="divide-y divide-line">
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
            workspaceId={workspace.workspaceId}
            activeClasses={activeClasses}
            activeStudents={activeStudents}
            evidenceActivity={evidenceActivity}
            hasArchive={hasArchive}
          />
        </div>
      )}
    </div>
  );
}
