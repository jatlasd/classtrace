import { redirect } from "next/navigation";
import { EvidenceFeed } from "@/components/dashboard/evidence-feed";
import { getCurrentAppWorkspace } from "@/lib/auth/get-current-workspace";
import { listActiveClassGroupsForWorkspace } from "@/lib/classes/class-groups";
import { getEvidenceFeedPageForWorkspace } from "@/lib/evidence/evidence-feed-records";
import { listExistingEvidenceTagsForWorkspace } from "@/lib/evidence/explore-evidence";
import { routes } from "@/lib/routes";
import { getActiveRosterForWorkspace } from "@/lib/students/roster-students";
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
    classGroups,
    { students: activeStudents, readyForCapture },
    evidencePage,
    tagSuggestions,
  ] = await Promise.all([
    listActiveClassGroupsForWorkspace(workspace.workspaceId).then((groups) =>
      groups.map((group) => ({ id: group.id, name: group.name }))
    ),
    getActiveRosterForWorkspace(workspace.workspaceId),
    getEvidenceFeedPageForWorkspace(workspace.workspaceId, {
      page: 1,
      query: "",
    }),
    listExistingEvidenceTagsForWorkspace(workspace.workspaceId),
  ]);

  if (!readyForCapture) redirect(routes.roster);

  const rosterStudents = activeStudents.map(
    ({ id, displayName, mentionHandle, classGroupName }) => ({
      id,
      displayName,
      mentionHandle,
      classGroupName,
    })
  );
  const initialCaptureStudent =
    requestedStudentId && requestedStudentId.length <= INPUT_LIMITS.identifier
      ? rosterStudents.find((student) => student.id === requestedStudentId)
      : undefined;
  const initialCaptureStudentError =
    requestedStudentId && !initialCaptureStudent
      ? "That student is not available for capture. Mention an active student instead."
      : undefined;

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
