import Image from "next/image";
import { ArrowUpRight, FileText } from "lucide-react";

export function LandingQuestion() {
  return (
    <section
      id="later"
      aria-labelledby="later-heading"
      className="mx-auto grid max-w-[1280px] items-center gap-9 px-5 py-16 sm:px-8 md:grid-cols-[1.35fr_1fr] md:py-20 lg:gap-16 lg:px-12 lg:py-24"
    >
      <div className="md:order-last">
        <h2
          id="later-heading"
          className="landing-title text-[2.625rem] leading-[1.06] lg:text-[3.375rem]"
        >
          “How much help <em>does Nina need?”</em>
        </h2>
        <p className="mt-5 text-[17px] leading-relaxed text-fg-2">
          When the question comes up at a meeting, you have examples.
          In November, you took the first step together. By December 14,
          Nina had already started before you reached her desk.
        </p>
        <p className="mt-4 text-[17px] leading-relaxed text-fg-2">
          In Explore, choose Nina and <strong>#getting-started</strong> to
          print just those observations. If several students are working on
          this skill, choose the tag on its own and group the results by student.
        </p>
        <a
          href="/landing/getting-started.pdf"
          target="_blank"
          rel="noopener noreferrer"
          className="focus-ring mt-5 inline-flex min-h-11 items-center gap-2 rounded-sm font-semibold underline decoration-line-2 underline-offset-4 hover:decoration-fg"
        >
          <FileText aria-hidden="true" className="size-5" /> View Nina’s sample
          report (PDF)
          <span className="sr-only"> (opens in a new tab)</span>
          <ArrowUpRight aria-hidden="true" className="size-4" />
        </a>
      </div>
      <picture className="overflow-hidden rounded-xl border border-line shadow-lift">
        <source
          media="(max-width: 639px), (min-width: 768px) and (max-width: 1023px)"
          srcSet="/landing/explore-mobile.webp"
          width={780}
          height={1710}
        />
        <Image
          src="/landing/explore-question.webp"
          width={2120}
          height={1240}
          unoptimized
          alt="Explore filtered by student Nina and tag #getting-started shows three matching records and a Print report action."
          className="h-auto w-full"
        />
      </picture>
    </section>
  );
}
