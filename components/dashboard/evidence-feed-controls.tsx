import Link from "next/link";
import { useId, useState, type FormEvent, type ReactNode } from "react";
import { LoaderCircle, Search } from "lucide-react";
import { Button } from "@/components/ui/button";
import { routes } from "@/lib/routes";
import { INPUT_LIMITS } from "@/lib/validation/input-limits";

export function EvidenceSearchControl({
  query,
  isPending,
  onSearch,
}: {
  query: string;
  isPending?: boolean;
  onSearch: (query: string) => void;
}) {
  const searchId = useId();
  const [draftQuery, setDraftQuery] = useState(query);

  function handleSubmit(event: FormEvent<HTMLFormElement>): void {
    event.preventDefault();
    const normalized = draftQuery.trim().slice(0, INPUT_LIMITS.evidenceSearch);
    setDraftQuery(normalized);
    onSearch(normalized);
  }

  return (
    <form
      onSubmit={handleSubmit}
      role="search"
      className="relative min-w-0 sm:w-[46%]"
    >
      <label htmlFor={searchId} className="sr-only">
        Search all saved evidence
      </label>
      <input
        id={searchId}
        type="search"
        autoComplete="off"
        maxLength={INPUT_LIMITS.evidenceSearch}
        value={draftQuery}
        onChange={(event) => setDraftQuery(event.target.value)}
        placeholder="Search saved evidence"
        className="field rounded-full! bg-plate! pr-12! pl-4! lg:text-sm!"
      />
      <Button
        type="submit"
        variant="ghost"
        size="icon"
        aria-label={isPending ? "Searching…" : "Search"}
        className="absolute top-0 right-0 rounded-full hover:bg-well"
        disabled={isPending}
      >
        {isPending ? (
          <LoaderCircle aria-hidden="true" className="size-4 animate-spin" />
        ) : (
          <Search aria-hidden="true" className="size-4.5" />
        )}
      </Button>
    </form>
  );
}

export function FeedEmptyState({
  title,
  body,
  action,
}: {
  title: string;
  body: string;
  action?: ReactNode;
}) {
  return (
    <div className="rounded-lg border border-dashed border-line-2 px-6 py-12 text-center sm:px-10">
      <h3 className="font-display text-[1.6rem] font-semibold text-fg">
        {title}
      </h3>
      <p className="mx-auto mt-2 max-w-md text-sm leading-relaxed text-fg-2">
        {body}
      </p>
      {action ? <div className="mt-5">{action}</div> : null}
    </div>
  );
}

export function RosterRequiredState() {
  return (
    <section className="plate p-6 sm:p-8">
      <h2 className="font-display text-[2rem] font-semibold leading-none text-fg">
        Add one student before capturing evidence
      </h2>
      <p className="mt-3 max-w-prose text-sm leading-relaxed text-fg-2">
        Captures need one student from your roster. Start with a name and
        handle, then come back here for your first student-specific capture.
      </p>
      <Button asChild className="mt-5 rounded-full">
        <Link href={routes.roster}>Set up roster</Link>
      </Button>
    </section>
  );
}
