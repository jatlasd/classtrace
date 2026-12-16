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
      <h1 className="font-display-wide text-4xl font-semibold leading-tight sm:text-5xl">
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
      title="Student not found on your roster."
      description="Choose an active student to see their timeline and report."
      primary={{ href: routes.roster, label: "Back to roster" }}
    />
  );
}
