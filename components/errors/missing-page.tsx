import Link from "next/link";
import { Button } from "@/components/ui/button";
import { routes } from "@/lib/routes";

type MissingPageProps = {
  title?: string;
  description: string;
  primary: { href: string; label: string };
  secondary?: { href: string; label: string };
};

export function MissingPage({
  title = "Page not found",
  description,
  primary,
  secondary,
}: MissingPageProps) {
  return (
    <section className="mx-auto w-full max-w-[680px] px-4 py-12 text-center sm:px-6 sm:py-20">
      <h1 className="font-editorial text-4xl leading-tight sm:text-5xl">
        {title}
      </h1>
      <p className="mx-auto mt-4 max-w-[46ch] text-pretty leading-relaxed text-fg-2">
        {description}
      </p>
      <div className="mt-6 flex flex-wrap justify-center gap-3">
        <Button asChild variant="solid" className="rounded-full">
          <Link href={primary.href}>{primary.label}</Link>
        </Button>
        {secondary ? (
          <Button asChild variant="outline" className="rounded-full">
            <Link href={secondary.href}>{secondary.label}</Link>
          </Button>
        ) : null}
      </div>
    </section>
  );
}

export function MissingStudent() {
  return (
    <MissingPage
      title="Student not found"
      description="They may have been archived or deleted. Students you archived can be restored from the Archive."
      primary={{ href: routes.roster, label: "Go to Students" }}
      secondary={{ href: `${routes.roster}?view=archived`, label: "Open Archive" }}
    />
  );
}
