import { redirect } from "next/navigation";
import { getCurrentAppWorkspace } from "@/lib/auth/get-current-workspace";
import { getActiveRosterForWorkspace } from "@/lib/students/roster-students";
import { routes } from "@/lib/routes";

export default async function AppEntryPage() {
  const workspace = await getCurrentAppWorkspace();
  const { readyForCapture } = await getActiveRosterForWorkspace(
    workspace.workspaceId
  );

  redirect(readyForCapture ? routes.feed : routes.roster);
}
