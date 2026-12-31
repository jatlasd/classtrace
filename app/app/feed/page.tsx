import { redirect } from "next/navigation";
import { EvidenceFeed } from "@/components/dashboard/evidence-feed";
import { getCurrentAppWorkspace } from "@/lib/auth/get-current-workspace";
import { listActiveClassGroupsForWorkspace } from "@/lib/classes/class-groups";
import { isDraftIdentifier } from "@/lib/drafts/draft-sync";
import { getEvidenceFeedPageForWorkspace } from "@/lib/evidence/evidence-feed-records";
import { listExistingEvidenceTagsForWorkspace } from "@/lib/evidence/explore-evidence";
import { routes } from "@/lib/routes";
import { getActiveRosterForWorkspace } from "@/lib/students/roster-students";

type FeedPageProps = {
  searchParams?: Promise<{
    draft?: string | string[];
  }>;
};

export default async function FeedPage({ searchParams }: FeedPageProps) {
  const workspace = await getCurrentAppWorkspace();
  const { draft } = searchParams ? await searchParams : {};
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

  return (
    <EvidenceFeed
      key={workspace.workspaceId}
      workspaceId={workspace.workspaceId}
      workspaceCreatedAt={workspace.workspaceCreatedAt.toISOString()}
      rosterStudents={rosterStudents}
      classGroups={classGroups}
      initialFeed={evidencePage}
      requestedDraftId={isDraftIdentifier(draft) ? draft : undefined}
      tagSuggestions={tagSuggestions}
    />
  );
}
