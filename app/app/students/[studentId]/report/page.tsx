import Link from "next/link";
import type { ReactElement } from "react";
import { StudentReportPage } from "@/components/students/student-report-page";
import { Button } from "@/components/ui/button";
import { getCurrentAppWorkspace } from "@/lib/auth/get-current-workspace";
import { getStudentReportRecordsForWorkspace } from "@/lib/evidence/student-report-records";
import { routes } from "@/lib/routes";

type StudentReportRouteProps = {
  params: Promise<{ studentId: string }>;
};

export default async function StudentReportRoute({
  params,
}: StudentReportRouteProps): Promise<ReactElement> {
  const [{ studentId }, workspace] = await Promise.all([
    params,
    getCurrentAppWorkspace(),
  ]);
  const report = await getStudentReportRecordsForWorkspace(
    workspace.workspaceId,
    studentId,
    { query: "", tags: [] }
  );

  if (!report) {
    return (
      <div className="mx-auto w-full max-w-[860px] px-4 py-7 sm:px-6 lg:px-8">
        <section className="plate p-6">
          <h1 className="font-display text-3xl font-semibold leading-none tracking-[-0.01em] text-fg">
            Student not found on your roster.
          </h1>
          <p className="mt-2 text-sm leading-relaxed text-fg-2">
            Choose an active roster student before opening a report.
          </p>
          <Button asChild variant="outline" size="sm" className="mt-4">
            <Link href={routes.roster}>Back to roster</Link>
          </Button>
        </section>
      </div>
    );
  }

  return (
    <StudentReportPage
      key={`${workspace.workspaceId}:${report.student.id}`}
      workspaceId={workspace.workspaceId}
      initialReport={report}
    />
  );
}
