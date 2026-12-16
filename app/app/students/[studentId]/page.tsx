import { MissingStudent } from "@/components/errors/missing-page";
import type { ReactElement } from "react";
import { StudentTimelinePage } from "@/components/students/student-timeline-page";
import { getCurrentAppWorkspace } from "@/lib/auth/get-current-workspace";
import { getStudentTimelineRecordsForWorkspace } from "@/lib/evidence/student-timeline-records";

export const metadata = { title: "Student timeline | ClassTrace" };

type StudentProfilePageProps = {
  params: Promise<{ studentId: string }>;
};

export default async function StudentProfilePage({
  params,
}: StudentProfilePageProps): Promise<ReactElement> {
  const [{ studentId }, workspace] = await Promise.all([
    params,
    getCurrentAppWorkspace(),
  ]);
  const timeline = await getStudentTimelineRecordsForWorkspace(
    workspace.workspaceId,
    studentId,
    { page: 1, query: "", tags: [] }
  );

  if (!timeline) {
    return <MissingStudent />;
  }

  return (
    <StudentTimelinePage
      key={`${workspace.workspaceId}:${timeline.student.id}`}
      workspaceId={workspace.workspaceId}
      initialTimeline={timeline}
    />
  );
}
