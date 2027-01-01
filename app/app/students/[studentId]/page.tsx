import type { ReactElement } from "react";
import { MissingStudent } from "@/components/errors/missing-page";
import { StudentTimelinePage } from "@/components/students/student-timeline-page";
import { getCurrentAppWorkspace } from "@/lib/auth/get-current-workspace";
import { queryExploreEvidenceForWorkspace } from "@/lib/evidence/explore-evidence";
import { studentEvidenceQuery } from "@/lib/evidence/explore-evidence-contract";
import { exploreDateContext } from "@/lib/evidence/explore-dates";
import { getStudentEvidenceOverview } from "@/lib/evidence/student-evidence-overview";
import { getStudentCaptureSettings } from "@/lib/students/student-capture-settings";

export const metadata = { title: "Student timeline | ClassTrace" };

type StudentProfilePageProps = {
  params: Promise<{ studentId: string }>;
};

export default async function StudentProfilePage({
  params,
}: StudentProfilePageProps): Promise<ReactElement> {
  const [{ studentId }, { workspaceId }] = await Promise.all([
    params,
    getCurrentAppWorkspace(),
  ]);
  const query = studentEvidenceQuery(studentId);
  const [overview, evidence, capture] = await Promise.all([
    getStudentEvidenceOverview(workspaceId, studentId),
    queryExploreEvidenceForWorkspace({
      workspaceId,
      input: { query, page: 1, dateContext: exploreDateContext(query.date) },
    }),
    getStudentCaptureSettings(workspaceId),
  ]);

  if (!overview || !evidence.success) return <MissingStudent />;

  return (
    <StudentTimelinePage
      key={`${workspaceId}:${overview.student.id}`}
      workspaceId={workspaceId}
      overview={overview}
      initialResults={evidence.results}
      capture={capture}
    />
  );
}
