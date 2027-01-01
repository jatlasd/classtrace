import type { ReactElement } from "react";
import { MissingStudent } from "@/components/errors/missing-page";
import { StudentReportPage } from "@/components/students/student-report-page";
import { getCurrentAppWorkspace } from "@/lib/auth/get-current-workspace";
import { queryExploreReportForWorkspace } from "@/lib/evidence/explore-evidence";
import { studentEvidenceQuery } from "@/lib/evidence/explore-evidence-contract";
import { exploreDateContext } from "@/lib/evidence/explore-dates";
import { getStudentEvidenceOverview } from "@/lib/evidence/student-evidence-overview";

export const metadata = { title: "Evidence report | ClassTrace" };

type StudentReportRouteProps = {
  params: Promise<{ studentId: string }>;
};

export default async function StudentReportRoute({
  params,
}: StudentReportRouteProps): Promise<ReactElement> {
  const [{ studentId }, { workspaceId }] = await Promise.all([
    params,
    getCurrentAppWorkspace(),
  ]);
  const query = studentEvidenceQuery(studentId);
  const [overview, report] = await Promise.all([
    getStudentEvidenceOverview(workspaceId, studentId),
    queryExploreReportForWorkspace({
      workspaceId,
      input: { query, dateContext: exploreDateContext(query.date) },
    }),
  ]);

  if (!overview || !report.success) return <MissingStudent />;

  return (
    <StudentReportPage
      key={`${workspaceId}:${overview.student.id}`}
      workspaceId={workspaceId}
      overview={overview}
      initialReport={report}
    />
  );
}
