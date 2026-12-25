import type { Metadata } from "next";
import type { ReactElement } from "react";
import { Waitlist } from "@clerk/nextjs";
import { auth } from "@clerk/nextjs/server";
import { redirect } from "next/navigation";
import { AccessFormLoading, AccessPage } from "@/components/auth/access-page";
import { ClassTraceClerkProvider } from "@/components/auth/class-trace-clerk-provider";
import { takesInvitationRequests } from "@/lib/auth/invitation-requests";
import { clerkSignInUrl } from "@/lib/auth-routes";
import { routes } from "@/lib/routes";

export const metadata: Metadata = {
  title: "Request an invitation | ClassTrace",
  description: "Ask to join the invitation-only ClassTrace teacher beta.",
};

export default async function RequestInvitationPage(): Promise<ReactElement> {
  const { userId } = await auth();

  if (userId) {
    redirect(routes.app);
  }
  if (!takesInvitationRequests()) {
    redirect(routes.signUp);
  }

  return (
    <ClassTraceClerkProvider>
      <AccessPage
        title="Request an invitation"
        description="ClassTrace is in a small beta for teachers. Leave the email address you’d want to sign in with. If there’s a place for you, your invitation will arrive there. Clerk, our sign-in service, keeps the address for us."
      >
        <Waitlist fallback={<AccessFormLoading />} signInUrl={clerkSignInUrl} />
      </AccessPage>
    </ClassTraceClerkProvider>
  );
}
