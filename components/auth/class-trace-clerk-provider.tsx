import { ClerkProvider } from "@clerk/nextjs";
import type { ReactNode } from "react";
import {
  clerkAfterSignInUrl,
  clerkAfterSignUpUrl,
  clerkSignInUrl,
  clerkSignUpUrl,
} from "@/lib/auth-routes";
import { routes } from "@/lib/routes";

export function ClassTraceClerkProvider({
  children,
}: {
  children: ReactNode;
}) {
  return (
    <ClerkProvider
      appearance={{
        variables: {
          colorPrimary: "#073f40",
          colorBackground: "#ffffff",
          colorForeground: "#073f40",
          colorMutedForeground: "#325959",
          colorInput: "#ffffff",
          colorInputForeground: "#073f40",
          colorBorder: "rgb(7 63 64 / 0.3)",
          colorRing: "#073f40",
          colorDanger: "#b4123f",
          colorSuccess: "#1f6b4a",
          colorWarning: "#073f40",
          borderRadius: "0.75rem",
          fontFamily: "var(--ui-font)",
        },
        elements: {
          rootBox: "max-w-full",
          cardBox: "max-w-full border border-line rounded-2xl shadow-lift",
          logoBox: "hidden",
          headerTitle: "font-editorial text-2xl",
          formButtonPrimary: "rounded-full",
        },
      }}
      signInUrl={clerkSignInUrl}
      signUpUrl={clerkSignUpUrl}
      waitlistUrl={routes.requestInvitation}
      signInFallbackRedirectUrl={clerkAfterSignInUrl}
      signUpFallbackRedirectUrl={clerkAfterSignUpUrl}
    >
      {children}
    </ClerkProvider>
  );
}
