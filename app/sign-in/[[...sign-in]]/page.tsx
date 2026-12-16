import type { Metadata } from "next";
import type { ReactElement } from "react";
import { SignIn } from "@clerk/nextjs";
import { auth } from "@clerk/nextjs/server";
import { redirect } from "next/navigation";
import {
  clerkAfterSignInUrl,
  clerkSignInUrl,
  clerkSignUpUrl,
} from "@/lib/auth-routes";
import { AccessFormLoading, AccessPage } from "@/components/auth/access-page";
import { ClassTraceClerkProvider } from "@/components/auth/class-trace-clerk-provider";
import { routes } from "@/lib/routes";

export const metadata: Metadata = {
  title: "Sign in | ClassTrace",
  description: "Sign in to your private ClassTrace teacher workspace.",
};

export default async function SignInPage(): Promise<ReactElement> {
  const { userId } = await auth();

  if (userId) {
    redirect(routes.app);
  }

  return (
    <ClassTraceClerkProvider>
      <AccessPage
        title="Your teacher workspace"
        description="Sign in with the email address that received your invitation. If you haven’t set up your account yet, open the link in that email first."
      >
        <SignIn
          fallback={<AccessFormLoading />}
          path={clerkSignInUrl}
          routing="path"
          signUpUrl={clerkSignUpUrl}
          fallbackRedirectUrl={clerkAfterSignInUrl}
        />
      </AccessPage>
    </ClassTraceClerkProvider>
  );
}
