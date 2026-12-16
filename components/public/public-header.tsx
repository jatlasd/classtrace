import Link from "next/link";
import { BrandLockup } from "@/components/layout/brand-lockup";
import { Button } from "@/components/ui/button";
import { routes } from "@/lib/routes";

export function PublicHeader({
  showSignIn = false,
  signedIn = false,
}: {
  showSignIn?: boolean;
  signedIn?: boolean;
}) {
  return (
    <>
      <a
        href="#main-content"
        className="fixed left-4 top-3 z-[70] -translate-y-20 rounded-full bg-live-bright px-4 py-2 text-sm font-semibold text-live-fg transition-transform focus:translate-y-0"
      >
        Skip to main content
      </a>
      <header className="border-b border-line bg-base">
        <div className="mx-auto flex min-h-18 max-w-[1240px] items-center justify-between gap-2 px-4 sm:px-6 lg:px-8">
          <Link
            href={routes.root}
            className="focus-ring inline-flex min-h-11 items-center rounded-md"
          >
            <BrandLockup className="max-[360px]:text-[16px]! max-sm:gap-1.5 max-sm:text-lg sm:text-[1.625rem]" />
          </Link>
          <nav aria-label="Public" className="flex items-center gap-3 max-[360px]:gap-2 sm:gap-6">
            <Link
              href={routes.support}
              className="focus-ring inline-flex min-h-11 items-center rounded-md text-sm font-medium hover:underline"
            >
              Support
            </Link>
            {showSignIn ? (
              <Button asChild variant="solid" className="rounded-full max-sm:px-3 max-[360px]:text-xs">
                <Link href={signedIn ? routes.app : routes.signIn} prefetch={false}>
                  {signedIn ? "Dashboard" : "Sign in"}
                </Link>
              </Button>
            ) : null}
          </nav>
        </div>
      </header>
    </>
  );
}
