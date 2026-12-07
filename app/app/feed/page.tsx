import { redirect } from "next/navigation";
import { EvidenceFeed } from "@/components/dashboard/evidence-feed";
import { getCurrentAppWorkspace } from "@/lib/auth/get-current-workspace";
import {
  getClassRosterReadinessForWorkspace,
  listActiveClassGroupsForWorkspace,
} from "@/lib/classes/class-groups";
import { getEvidenceFeedPageForWorkspace } from "@/lib/evidence/evidence-feed-records";
import { listExistingEvidenceTagsForWorkspace } from "@/lib/evidence/explore-evidence";
import { routes } from "@/lib/routes";
import { listActiveRosterStudentsForWorkspace } from "@/lib/students/roster-students";
import { INPUT_LIMITS } from "@/lib/validation/input-limits";

type FeedPageProps = {
  searchParams?: Promise<{
    student?: string | string[];
  }>;
};

function singleParam(value: string | string[] | undefined): string {
  return Array.isArray(value) ? (value[0] ?? "") : (value ?? "");
}

export default async function FeedPage({ searchParams }: FeedPageProps) {
  const workspace = await getCurrentAppWorkspace();
  const resolvedSearchParams = searchParams ? await searchParams : {};
  const requestedStudentId = singleParam(resolvedSearchParams.student).trim();
  const [
    classRosterReadiness,
    classGroups,
    activeStudents,
    evidencePage,
    tagSuggestions,
  ] =
    await Promise.all([
      getClassRosterReadinessForWorkspace(workspace.workspaceId),
      listActiveClassGroupsForWorkspace(workspace.workspaceId).then((groups) =>
        groups.map((group) => ({ id: group.id, name: group.name }))
      ),
      listActiveRosterStudentsForWorkspace(workspace.workspaceId),
      getEvidenceFeedPageForWorkspace(workspace.workspaceId, {
        page: 1,
        query: "",
      }),
      listExistingEvidenceTagsForWorkspace(workspace.workspaceId),
    ]);

  const rosterStudents = activeStudents
    .filter(
      (student): student is typeof student & { classGroupName: string } =>
        student.hasActiveClass && student.classGroupName !== null
    )
    .map((student) => ({
      id: student.id,
      displayName: student.displayName,
      mentionHandle: student.mentionHandle,
      classGroupName: student.classGroupName,
    }));
  const initialCaptureStudent =
    requestedStudentId && requestedStudentId.length <= INPUT_LIMITS.identifier
      ? rosterStudents.find((student) => student.id === requestedStudentId)
      : undefined;
  const initialCaptureStudentError =
    requestedStudentId && !initialCaptureStudent
      ? "That student is not available for capture. Mention an active student instead."
      : undefined;

  if (!classRosterReadiness.readyForClassFirstRoster) {
    redirect(routes.roster);
  }

  return (
    <EvidenceFeed
      key={workspace.workspaceId}
      workspaceId={workspace.workspaceId}
      workspaceCreatedAt={workspace.workspaceCreatedAt.toISOString()}
      rosterStudents={rosterStudents}
      classGroups={classGroups}
      initialFeed={evidencePage}
      initialCaptureStudent={initialCaptureStudent}
      initialCaptureStudentError={initialCaptureStudentError}
      tagSuggestions={tagSuggestions}
    />
  );
}
