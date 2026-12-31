import { MissingStudent } from "@/components/errors/missing-page";
import type { ReactElement } from "react";
import { StudentReportPage } from "@/components/students/student-report-page";
import { getCurrentAppWorkspace } from "@/lib/auth/get-current-workspace";
import { getStudentReportRecordsForWorkspace } from "@/lib/evidence/student-report-records";
import { getStudentCaptureSettings } from "@/lib/students/student-capture-settings";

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
  const [report, capture] = await Promise.all([
    getStudentReportRecordsForWorkspace(workspace.workspaceId, studentId, { query: "", tags: [] }),
    getStudentCaptureSettings(workspace.workspaceId),
  ]);

  if (!report) {
    return <MissingStudent />;
  }

  return (
    <StudentReportPage
      key={`${workspace.workspaceId}:${report.student.id}`}
      workspaceId={workspace.workspaceId}
      initialReport={report}
      capture={capture}
    />
  );
}
