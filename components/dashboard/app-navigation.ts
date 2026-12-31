import type { LucideIcon } from "lucide-react";
import { PenLine, Search, Settings, Users } from "lucide-react";
import { isStudentProfilePath, routes } from "@/lib/routes";

export type AppNavigationItem = {
  href: string;
  icon: LucideIcon;
  label: string;
  match: "capture" | "explore" | "settings" | "students";
};

export const APP_NAVIGATION_ITEMS: readonly AppNavigationItem[] = [
  {
    label: "Capture",
    href: routes.feed,
    icon: PenLine,
    match: "capture",
  },
  {
    label: "Explore",
    href: routes.explore,
    icon: Search,
    match: "explore",
  },
  {
    label: "Students",
    href: routes.roster,
    icon: Users,
    match: "students",
  },
  {
    label: "Settings",
    href: routes.settings,
    icon: Settings,
    match: "settings",
  },
];

export function isAppNavigationItemActive(
  pathname: string,
  match: AppNavigationItem["match"]
): boolean {
  if (match === "capture") return pathname === routes.feed;
  if (match === "explore") return pathname === routes.explore;
  if (match === "settings") return pathname === routes.settings;

  return pathname === routes.roster || isStudentProfilePath(pathname);
}

/** Names the drafts waiting behind Capture, or leaves the visible label. */
export function appNavigationItemLabel(
  { match }: AppNavigationItem,
  draftCount: number
): string | undefined {
  if (match !== "capture" || draftCount === 0) return undefined;
  return `Capture, ${draftCount} ${draftCount === 1 ? "draft" : "drafts"} to review`;
}

export function formatDraftCount(draftCount: number): string {
  return draftCount > 99 ? "99+" : String(draftCount);
}

export function getAppRouteLabel(pathname: string): string {
  if (pathname === routes.feed) return "Capture";
  if (pathname === routes.explore) return "Explore";
  if (pathname === routes.roster) return "Students";
  if (pathname === routes.settings) return "Settings";
  if (isStudentProfilePath(pathname)) {
    return pathname.endsWith("/report") ? "Student report" : "Student timeline";
  }

  return "Workspace";
}
