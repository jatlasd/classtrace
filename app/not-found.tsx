import type { Metadata } from "next";
import { MissingPage } from "@/components/errors/missing-page";
import { LandingHeader } from "@/components/landing/landing-header";
import { SiteFooter } from "@/components/layout/site-footer";
import { routes } from "@/lib/routes";

export const metadata: Metadata = {
  title: "Page not found | ClassTrace",
};

export default function PublicNotFound() {
  return (
    <div className="flex min-h-dvh flex-col bg-base">
      <a
        href="#main-content"
        className="fixed left-4 top-3 z-[70] -translate-y-20 rounded-full bg-live-bright px-4 py-2 text-sm font-semibold text-live-fg transition-transform focus:translate-y-0"
      >
        Skip to main content
      </a>
      <LandingHeader />
      <main
        id="main-content"
        tabIndex={-1}
        className="flex flex-1 items-center outline-none"
      >
        <MissingPage
          description="This link may be out of date. Return to the home page or visit Support for help."
          primary={{ href: routes.root, label: "ClassTrace home" }}
          secondary={{ href: routes.support, label: "Support" }}
        />
      </main>
      <SiteFooter showAccessLinks />
    </div>
  );
}
