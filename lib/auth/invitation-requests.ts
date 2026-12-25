/**
 * Whether the public pages offer a way to ask for an invitation. Clerk takes the
 * requests, and refuses them unless its own sign-up mode is Waitlist, so the
 * operator says when that is on.
 */
export function takesInvitationRequests(): boolean {
  return process.env.CLASSTRACE_INVITATION_REQUESTS === "open";
}
