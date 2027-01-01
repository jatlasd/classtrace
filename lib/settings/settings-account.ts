import "server-only";

import { currentUser } from "@clerk/nextjs/server";

type SignedInUser = Pick<
  NonNullable<Awaited<ReturnType<typeof currentUser>>>,
  "fullName"
> & {
  primaryEmailAddress: { emailAddress: string } | null;
};

export type SettingsAccount = {
  /** Empty when the account has no name. */
  name: string;
  /** Empty when the account has no email address. */
  email: string;
};

/** Who is signed in, as their sign-in account describes them. */
export async function getSettingsAccount(
  getUser: () => Promise<SignedInUser | null> = currentUser
): Promise<SettingsAccount> {
  const user = await getUser();
  return {
    name: user?.fullName?.trim() ?? "",
    email: user?.primaryEmailAddress?.emailAddress.trim() ?? "",
  };
}
