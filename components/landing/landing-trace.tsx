import Image from "next/image";
import { LandingTimeline } from "@/components/landing/landing-timeline";

const examples = [
  ["Reading multisyllabic words", "#long-words"],
  ["Practicing a passage several times", "#repeated-reading"],
  ["Comparing fractions on a number line", "#number-line"],
  ["Following a visual schedule", "#visual-schedule"],
  ["Building a model ecosystem", "#pond-project"],
];

export function LandingTrace() {
  return (
    <>
      <section
        id="how"
        aria-labelledby="how-heading"
        className="mx-auto max-w-[1280px] px-5 py-16 sm:px-8 lg:px-12 lg:py-24"
      >
        <h2
          id="how-heading"
          className="font-editorial text-[2.625rem] leading-[1.05] lg:text-[3.75rem]"
        >
          It starts with one observation.
        </h2>
        <div className="mt-9 grid gap-12 md:grid-cols-2 md:gap-10 lg:mt-14 lg:gap-20">
          <div className="flex flex-col">
            <h3 className="flex items-center gap-3 font-editorial text-2xl lg:text-[1.75rem]">
              <span
                aria-hidden="true"
                className="grid size-8 shrink-0 place-items-center rounded-full bg-fg font-sans text-[16px] font-semibold text-base"
              >
                1
              </span>
              Capture during the lesson
            </h3>
            <p className="mt-4 mb-7 max-w-[48ch] text-[17px] leading-relaxed text-fg-2">
              Mention <strong className="text-fg">@nina</strong> and jot down
              what happened. To follow how much help she needs to begin, type{" "}
              <strong className="text-fg">#getting-started</strong>. You just
              named your first tag. Tap Capture to create a draft.
            </p>
            <Image
              src="/landing/capture-composer.webp"
              unoptimized
              width={940}
              height={656}
              alt="The teacher writes “@nina needed help to start subtraction #getting-started” in the capture box."
              className="mt-auto h-auto w-full rounded-3xl shadow-lift"
            />
          </div>
          <div className="flex flex-col">
            <h3 className="flex items-center gap-3 font-editorial text-2xl lg:text-[1.75rem]">
              <span
                aria-hidden="true"
                className="grid size-8 shrink-0 place-items-center rounded-full bg-fg font-sans text-[16px] font-semibold text-base"
              >
                2
              </span>
              Review before saving
            </h3>
            <p className="mt-4 mb-7 max-w-[48ch] text-[17px] leading-relaxed text-fg-2">
              Check the student, date and tag. Here, you change “needed help”
              to describe exactly what you did together. The tag stays with
              the observation when you choose{" "}
              <strong className="text-fg">Approve and save</strong>.
            </p>
            <picture className="mt-auto block">
              <source
                media="(max-width: 639px)"
                srcSet="/landing/mobile-review.webp"
                width={780}
                height={1078}
              />
              <Image
                src="/landing/review-draft.webp"
                unoptimized
                width={1280}
                height={876}
                alt="Nina’s draft shows #getting-started under Filed as, with options to edit the note or approve and save."
                className="h-auto w-full rounded-3xl shadow-lift"
              />
            </picture>
          </div>
        </div>
      </section>
      <section aria-labelledby="timeline-heading" className="bg-fg text-base">
        <div className="mx-auto grid max-w-[1280px] items-start gap-9 px-5 py-14 sm:px-8 md:grid-cols-[4fr_5fr] lg:gap-20 lg:px-12 lg:py-20">
          <div className="lg:pt-10">
            <h2
              id="timeline-heading"
              className="font-editorial text-[2.625rem] leading-[1.05] lg:text-[3.5rem]"
            >
              You decide what <span className="block">to track.</span>
            </h2>
            <p className="mt-5 max-w-[42ch] text-[17px] leading-relaxed text-well lg:text-lg">
              Two weeks later, Nina starts her fractions work after just one
              reminder. As you write, type <strong>#get</strong> and ClassTrace
              suggests your tag. A week later, you use it again during decimals.
            </p>
            <p className="mt-4 max-w-[42ch] text-[17px] leading-relaxed text-well lg:text-lg">
              Now you have three examples of the same skill across three
              different lessons.
            </p>
            <p className="mt-6 font-semibold">
              Select #getting-started to see those examples together.
            </p>
          </div>
          <LandingTimeline />
        </div>
      </section>
      <section
        aria-labelledby="examples-heading"
        className="mx-auto grid max-w-[1280px] gap-7 px-5 pt-16 sm:px-8 md:grid-cols-2 md:pt-20 lg:gap-16 lg:px-12 lg:pt-24"
      >
        <div>
          <h2
            id="examples-heading"
            className="font-editorial text-[2.625rem] leading-[1.06] lg:text-[3.375rem]"
          >
            What would you track?
          </h2>
          <p className="mt-4 max-w-[45ch] text-[17px] leading-relaxed text-fg-2">
            Use your own words for an individual goal or a strategy you’re
            trying with several students. There’s no list of tags to set up
            first.
          </p>
        </div>
        <dl className="divide-y divide-line-2 border-y border-line-2">
          {examples.map(([example, tag]) => (
            <div
              key={tag}
              className="flex flex-col justify-between gap-x-4 gap-y-1 py-4 text-[17px] sm:flex-row md:flex-col lg:flex-row"
            >
              <dt>{example}</dt>
              <dd className="shrink-0 font-semibold">{tag}</dd>
            </div>
          ))}
        </dl>
      </section>
    </>
  );
}
