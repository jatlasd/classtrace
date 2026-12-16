import Link from "next/link";
import { ArrowUpRight } from "lucide-react";
import { BrandLockup } from "@/components/layout/brand-lockup";
import { Button } from "@/components/ui/button";
import { routes } from "@/lib/routes";

const sectionLink =
  "focus-ring inline-flex min-h-11 items-center rounded-sm hover:underline underline-offset-4";

export function LandingHeader({ signedIn = false }: { signedIn?: boolean }) {
  return (
    <header className="bg-base">
      <div className="mx-auto flex h-18 max-w-[1280px] items-center lg:grid lg:grid-cols-[1fr_auto_1fr] justify-between gap-2 px-4 sm:px-8 md:h-21 lg:px-12">
        <Link
          href={routes.root}
          className="focus-ring inline-flex min-h-11 items-center justify-self-start rounded-md"
        >
          <BrandLockup className="max-[360px]:text-[16px]! max-sm:gap-1.5 max-sm:text-lg sm:text-[1.625rem] sm:[&_[data-slot=brand-mark]]:size-7" />
        </Link>
        <nav
          aria-label="Landing"
          className="hidden gap-6 text-[15px] font-medium min-[900px]:flex lg:gap-10"
        >
          <a href={`${routes.root}#how`} className={sectionLink}>
            How it works
          </a>
          <a href={`${routes.root}#later`} className={sectionLink}>
            Explore evidence
          </a>
          <a href={`${routes.root}#questions`} className={sectionLink}>
            FAQs
          </a>
        </nav>
        <div className="flex shrink-0 items-center justify-self-end gap-3 whitespace-nowrap text-sm font-semibold max-[360px]:gap-2 max-[360px]:text-xs sm:gap-6 sm:text-[15px]">
          {signedIn ? (
            <Button asChild variant="solid" className="rounded-full">
              <Link href={routes.app} prefetch={false}>
                Dashboard <ArrowUpRight aria-hidden="true" />
              </Link>
            </Button>
          ) : (
            <>
              <Link href={routes.signIn} prefetch={false} className={sectionLink}>
                Sign in
              </Link>
              <Button
                asChild
                variant="solid"
                className="rounded-full px-3 max-[360px]:px-2 max-[360px]:text-xs sm:px-5 lg:h-11 lg:px-5"
              >
                <Link href={routes.signUp} prefetch={false}>
                  Invited sign-up{" "}
                  <ArrowUpRight aria-hidden="true" className="hidden sm:block" />
                </Link>
              </Button>
            </>
          )}
        </div>
      </div>
    </header>
  );
}
