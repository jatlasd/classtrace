import Link from "next/link";
import {
  APP_NAVIGATION_ITEMS,
  appNavigationItemLabel,
  formatDraftCount,
  isAppNavigationItemActive,
} from "@/components/dashboard/app-navigation";

type AppTabBarProps = {
  draftCount?: number;
  pathname: string;
};

/** Phone and tablet navigation. Its height is `--app-tab-bar` in globals.css. */
export function AppTabBar({ draftCount = 0, pathname }: AppTabBarProps) {
  return (
    <nav
      aria-label="Primary"
      className="fixed inset-x-0 bottom-0 z-50 border-t border-line bg-base pr-[env(safe-area-inset-right)] pb-[env(safe-area-inset-bottom)] pl-[env(safe-area-inset-left)] lg:hidden print:hidden"
    >
      <ul className="mx-auto grid h-14 max-w-lg grid-cols-4">
        {APP_NAVIGATION_ITEMS.map((item) => {
          const active = isAppNavigationItemActive(pathname, item.match);
          const showsCount = item.match === "capture" && draftCount > 0;

          return (
            <li key={item.href}>
              <Link
                href={item.href}
                aria-label={appNavigationItemLabel(item, draftCount)}
                aria-current={active ? "page" : undefined}
                onClick={() => {
                  // A link to the open page goes nowhere, so it returns to the top.
                  if (pathname === item.href) window.scrollTo({ top: 0 });
                }}
                className={`flex h-full flex-col items-center justify-center gap-0.5 rounded-md text-xs font-semibold outline-none transition-colors focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-fg ${
                  active ? "text-fg" : "text-fg-2"
                }`}
              >
                <span
                  className={`relative flex h-7 w-14 items-center justify-center rounded-full ${
                    active ? "bg-well" : ""
                  }`}
                >
                  <item.icon
                    aria-hidden="true"
                    className="size-5"
                    strokeWidth={active ? 2.2 : 1.8}
                  />
                  {showsCount ? (
                    <span
                      aria-hidden="true"
                      className="absolute -top-0.5 left-8 inline-flex min-w-4.5 items-center justify-center rounded-full bg-fg px-1 py-0.5 text-[11px] leading-none tabular-nums text-night-fg ring-2 ring-base"
                    >
                      {formatDraftCount(draftCount)}
                    </span>
                  ) : null}
                </span>
                {item.label}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
