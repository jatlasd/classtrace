"use client";

import { LogOut } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useSignOut } from "@/components/auth/use-sign-out";
import { getAppRouteLabel } from "@/components/dashboard/app-navigation";
import { AppPrimaryNavigation } from "@/components/dashboard/app-primary-navigation";
import { AppShellDrawer } from "@/components/dashboard/app-shell-drawer";
import { useDraftSync, usePageDrafts } from "@/components/dashboard/use-page-drafts";
import { BrandLockup } from "@/components/layout/brand-lockup";
import { StudentQuickJump } from "@/components/students/student-quick-jump";
import { routes } from "@/lib/routes";

function routeContextFor(pathname: string): string | null {
  if (pathname === routes.feed) return "Saved evidence";
  if (pathname === routes.explore) return "Saved evidence";
  if (pathname === routes.roster) return "All classes";
  if (pathname === routes.settings) return "Account";
  if (pathname.endsWith("/report")) return "Printable evidence";
  if (pathname.startsWith(`${routes.studentsPrefix}/`)) return "Evidence";
  return null;
}

type AppShellNavigationProps = {
  workspaceId: string;
};

export function AppShellNavigation({ workspaceId }: AppShellNavigationProps) {
  const pathname = usePathname();
  const { isSigningOut, requestSignOut, notice } = useSignOut();
  const draftCount = usePageDrafts(workspaceId).drafts.length;
  useDraftSync(workspaceId);

  const isFeed = pathname === routes.feed;
  const routeContext = routeContextFor(pathname);

  return (
    <div className={`app-shell-navigation sticky top-0 z-50 ${isFeed ? "app-shell-feed-navigation" : ""}`}>
      <header className="border-b border-line bg-base/95 pt-[env(safe-area-inset-top)]">
        <div className="mx-auto flex min-h-14 max-w-[1240px] items-center justify-between gap-4 px-4 sm:px-6 lg:min-h-16 lg:px-8">
          <div className="flex min-w-0 items-center gap-4 lg:gap-6">
            <Link
              href={routes.feed}
              aria-label="ClassTrace capture"
              className="flex min-h-11 min-w-11 shrink-0 items-center rounded-md outline-none focus-visible:ring-2 focus-visible:ring-fg focus-visible:ring-offset-4 focus-visible:ring-offset-base"
            >
              <BrandLockup size="sm" />
            </Link>
            {!isFeed ? (
              <span className="label truncate text-fg-3 lg:hidden">
                {getAppRouteLabel(pathname)}
              </span>
            ) : null}
            <AppPrimaryNavigation pathname={pathname} draftCount={draftCount} />
          </div>

          <div className="flex shrink-0 items-center gap-2">
            <div className="hidden w-52 lg:block xl:w-64">
              <StudentQuickJump label="Student quick-jump" showLabel={false} />
            </div>
            <button
              type="button"
              disabled={isSigningOut}
              onClick={requestSignOut}
              className="hidden h-9 shrink-0 items-center gap-2 whitespace-nowrap rounded-full px-3 text-[13px] font-medium text-fg-3 outline-none transition-colors hover:bg-plate hover:text-fg focus-visible:ring-2 focus-visible:ring-fg focus-visible:ring-offset-2 focus-visible:ring-offset-base disabled:cursor-wait disabled:opacity-60 lg:inline-flex"
            >
              <LogOut aria-hidden="true" className="size-3.5" strokeWidth={2} />
              <span>{isSigningOut ? "Signing out…" : "Sign out"}</span>
            </button>
            <AppShellDrawer
              draftCount={draftCount}
              pathname={pathname}
              isSigningOut={isSigningOut}
              signOutNotice={notice}
              onSignOut={requestSignOut}
            />
          </div>
        </div>
        {notice ? (
          <div className="mx-auto hidden max-w-[1240px] px-8 pb-3 lg:block">
            {notice}
          </div>
        ) : null}
      </header>

      {!isFeed && routeContext ? (
        <p className="app-shell-route-header sr-only">
          {getAppRouteLabel(pathname)} <span>{routeContext}</span>
        </p>
      ) : null}
    </div>
  );
}
