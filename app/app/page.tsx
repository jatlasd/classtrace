import { redirect } from "next/navigation";
import { getCurrentAppWorkspace } from "@/lib/auth/get-current-workspace";
import { routes } from "@/lib/routes";

export default async function AppEntryPage() {
  await getCurrentAppWorkspace();
  redirect(routes.feed);
}
