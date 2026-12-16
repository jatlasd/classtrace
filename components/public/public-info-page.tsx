import type { ReactNode } from "react";
import Link from "next/link";
import { ArrowRight, ArrowUp, ChevronDown } from "lucide-react";
import { PublicHeader } from "@/components/public/public-header";
import { Button } from "@/components/ui/button";
import { SiteFooter } from "@/components/layout/site-footer";

type PageSection = {
  id: string;
  label: string;
};

type PublicInfoPageProps = {
  signedIn: boolean;
  title: string;
  description: string;
  sections: PageSection[];
  children: ReactNode;
  lastUpdated?: string;
};

export function PublicInfoPage({
  signedIn,
  title,
  description,
  sections,
  children,
  lastUpdated,
}: PublicInfoPageProps) {
  const index = (
    <ol className="divide-y divide-line border-t border-line">
      {sections.map((section, i) => (
        <li key={section.id}>
          <a
            href={`#${section.id}`}
            className="focus-ring flex min-h-12 items-baseline gap-3 rounded-sm py-3 text-[15px] font-medium hover:underline"
          >
            <span aria-hidden className="label tabular-nums text-fg-3">
              {String(i + 1).padStart(2, "0")}
            </span>
            {section.label}
          </a>
        </li>
      ))}
    </ol>
  );

  return (
    <div className="flex min-h-dvh flex-col bg-base">
      <PublicHeader showSignIn signedIn={signedIn} />
      <main
        id="main-content"
        tabIndex={-1}
        className="mx-auto w-full max-w-[1100px] flex-1 px-4 py-8 outline-none sm:px-6 lg:px-8 lg:py-14"
      >
        <article className="grid items-start gap-x-16 lg:grid-cols-[15rem_minmax(0,1fr)]">
          <header className="border-b-2 border-fg pb-6 lg:col-start-2">
            <h1 className="font-display-wide text-[clamp(2.25rem,4.5vw,3.5rem)] font-semibold leading-[1.06]">
              {title}
            </h1>
            <p className="mt-4 max-w-[60ch] text-pretty text-lg leading-relaxed text-fg-2">
              {description}
            </p>
            {lastUpdated ? (
              <p className="mt-4 text-sm text-fg-2">Last updated {lastUpdated}</p>
            ) : null}
          </header>
          <nav
            aria-label="On this page"
            className="lg:sticky lg:top-8 lg:col-start-1 lg:row-span-2 lg:row-start-1"
          >
            <div className="hidden lg:block">
              <h2 className="mb-3 font-display text-xl font-semibold">On this page</h2>
              {index}
            </div>
            <details className="group border-b border-line lg:hidden">
              <summary className="focus-ring flex min-h-13 cursor-pointer list-none items-center justify-between rounded-sm text-sm font-semibold">
                On this page
                <ChevronDown className="size-4 group-open:rotate-180" aria-hidden />
              </summary>
              {index}
            </details>
          </nav>
          <div className="min-w-0 space-y-9 pt-8 lg:col-start-2">
            {children}
            <a
              href="#main-content"
              className="focus-ring inline-flex min-h-11 items-center gap-2 rounded-sm text-sm font-semibold hover:underline"
            >
              <ArrowUp className="size-4" aria-hidden /> Back to top
            </a>
          </div>
        </article>
      </main>
      <SiteFooter showAccessLinks signedIn={signedIn} />
    </div>
  );
}

type PublicInfoSectionProps = {
  id: string;
  title: string;
  children: ReactNode;
};

export function PublicInfoSection({ id, title, children }: PublicInfoSectionProps) {
  return (
    <section
      id={id}
      aria-labelledby={id + "-heading"}
      tabIndex={-1}
      className="scroll-mt-8 border-b border-line pb-8 outline-none"
    >
      <h2
        id={id + "-heading"}
        className="font-display text-2xl font-semibold leading-tight sm:text-3xl text-fg"
      >
        {title}
      </h2>
      <div className="mt-4 space-y-4 text-base leading-7 text-fg [overflow-wrap:anywhere] [&_strong]:font-semibold [&_strong]:text-fg [&_ul]:space-y-2 [&_ul]:pl-5 [&_ul]:list-disc">
        {children}
      </div>
    </section>
  );
}

type PublicActionLinkProps = {
  href: string;
  children: ReactNode;
};

export function PublicActionLink({ href, children }: PublicActionLinkProps) {
  return (
    <Button
      asChild
      variant="outline"
      className="h-auto min-h-11 max-w-full rounded-full py-2 whitespace-normal lg:h-auto"
    >
      <Link href={href}>
        {children}
        <ArrowRight aria-hidden />
      </Link>
    </Button>
  );
}

export function PublicNote({ children }: { children: ReactNode }) {
  return (
    <div className="rounded-md border-l-[3px] border-live-bright bg-live-soft/60 px-4 py-4 text-sm leading-6 text-fg sm:px-5">
      {children}
    </div>
  );
}
