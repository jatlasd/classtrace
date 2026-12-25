import type { Metadata } from "next";
import type { ReactElement } from "react";
import { SignUp } from "@clerk/nextjs";
import { auth } from "@clerk/nextjs/server";
import Link from "next/link";
import { ArrowRight, Play } from "lucide-react";
import { redirect } from "next/navigation";
import { clerkAfterSignUpUrl, clerkSignInUrl, clerkSignUpUrl } from "@/lib/auth-routes";
import { AccessFormLoading, AccessPage } from "@/components/auth/access-page";
import { ClassTraceClerkProvider } from "@/components/auth/class-trace-clerk-provider";
import { Button } from "@/components/ui/button";
import { takesInvitationRequests } from "@/lib/auth/invitation-requests";
import { routes } from "@/lib/routes";

export const metadata: Metadata = {
  title: "Invitation sign-up | ClassTrace",
  description: "Complete sign-up for the invitation-only ClassTrace teacher beta.",
};

type SignUpPageProps = {
  params: Promise<{ "sign-up"?: string[] }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
};

export default async function SignUpPage({
  params,
  searchParams,
}: SignUpPageProps): Promise<ReactElement> {
  const { userId } = await auth();

  if (userId) {
    redirect(routes.app);
  }

  const [{ "sign-up": step }, query] = await Promise.all([params, searchParams]);
  // Clerk invitation links carry a ticket; later sign-up steps use sub-paths.
  const hasInvitation = typeof query.__clerk_ticket === "string" || Boolean(step?.length);

  if (!hasInvitation) {
    return (
      <AccessPage
        title={
          <>
            ClassTrace is <span className="whitespace-nowrap">invitation-only</span> right now
          </>
        }
        description="To create your workspace, open the link in your invitation email. If you can’t find it, contact the person who invited you."
      >
        <section className="plate w-full max-w-sm p-5 sm:p-7">
          <h2 className="font-display text-2xl font-semibold">Already have an account?</h2>
          <Button asChild variant="solid" className="mt-5 w-full rounded-full">
            <Link href={routes.signIn} prefetch={false}>
              Sign in <ArrowRight aria-hidden />
            </Link>
          </Button>
          {takesInvitationRequests() && (
            <Button asChild variant="outline" className="mt-3 w-full rounded-full">
              <Link href={routes.requestInvitation} prefetch={false}>
                Request an invitation
              </Link>
            </Button>
          )}
          <Button
            asChild
            variant="link"
            className="mt-2 h-auto min-h-11 w-full px-0 text-center whitespace-normal lg:h-auto"
          >
            <Link href={routes.demo}>
              <Play aria-hidden /> Watch the ClassTrace overview
            </Link>
          </Button>
        </section>
      </AccessPage>
    );
  }

  return (
    <ClassTraceClerkProvider>
      <AccessPage
        title="Complete your ClassTrace sign-up"
        description="Use the email address that received your invitation to set up your teacher workspace."
      >
        <SignUp
          fallback={<AccessFormLoading />}
          path={clerkSignUpUrl}
          routing="path"
          signInUrl={clerkSignInUrl}
          fallbackRedirectUrl={clerkAfterSignUpUrl}
        />
      </AccessPage>
    </ClassTraceClerkProvider>
  );
}
