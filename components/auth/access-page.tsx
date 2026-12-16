import type { ReactNode } from "react";
import { SiteFooter } from "@/components/layout/site-footer";
import { PublicHeader } from "@/components/public/public-header";

export function AccessFormLoading() {
  return (
    <div role="status" className="plate w-full max-w-sm p-6 text-center">
      <p className="font-display text-xl font-semibold">Loading your form…</p>
      <p className="mt-2 text-sm leading-relaxed text-fg-2">
        If the form doesn’t appear, check your connection and reload this page.
      </p>
    </div>
  );
}

export function AccessPage({
  title,
  description,
  children,
}: {
  title: ReactNode;
  description: string;
  children: ReactNode;
}) {
  return (
    <div className="flex min-h-dvh flex-col bg-base">
      <PublicHeader />
      <main
        id="main-content"
        tabIndex={-1}
        className="mx-auto grid w-full max-w-[1040px] flex-1 content-center items-center justify-items-center gap-6 px-4 py-8 outline-none sm:px-6 lg:grid-cols-2 lg:gap-16 lg:px-8 lg:py-16"
      >
        <header className="max-w-md text-center lg:text-left">
          <h1 className="font-display-wide text-[clamp(2rem,4.25vw,3.375rem)] font-semibold leading-[1.04]">
            {title}
          </h1>
          <p className="mt-4 max-w-[42ch] text-pretty text-[15px] leading-relaxed text-fg-2 sm:text-lg">
            {description}
          </p>
        </header>
        <div className="flex w-full min-w-0 justify-center">{children}</div>
      </main>
      <SiteFooter />
    </div>
  );
}
