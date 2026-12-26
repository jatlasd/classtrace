import { routes } from "@/lib/routes";

export const clerkSignInUrl = routes.signIn;
export const clerkSignUpUrl = routes.signUp;
export const clerkAfterSignInUrl = routes.app;
export const clerkAfterSignUpUrl = routes.app;
export const protectedRoutePatterns = [
  routes.app,
  `${routes.app}/(.*)`,
  routes.betaAcknowledgements,
  routes.operator,
  `${routes.operator}/(.*)`,
] as const;
