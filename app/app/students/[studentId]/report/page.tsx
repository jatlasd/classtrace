import { MissingStudent } from "@/components/errors/missing-page";
import type { ReactElement } from "react";
import { StudentReportPage } from "@/components/students/student-report-page";
import { getCurrentAppWorkspace } from "@/lib/auth/get-current-workspace";
import { getStudentReportRecordsForWorkspace } from "@/lib/evidence/student-report-records";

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
    return <MissingStudent />;
  }

  return (
    <StudentReportPage
      key={`${workspace.workspaceId}:${report.student.id}`}
      workspaceId={workspace.workspaceId}
      initialReport={report}
    />
  );
}
