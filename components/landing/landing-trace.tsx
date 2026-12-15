import Image from "next/image";

const observations = [
  [
    "Nov 23",
    "We worked through decimal subtraction together, one step at a time.",
  ],
  ["Dec 7", "Solved the subtraction problem after one reminder to regroup."],
  ["Dec 14", "Solved the subtraction problem without a prompt."],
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
          className="landing-title text-[2.625rem] leading-[1.05] lg:text-[3.75rem]"
        >
          A quick note now. <em>A closer look later.</em>
        </h2>
        <div className="mt-9 grid gap-12 md:grid-cols-2 md:gap-10 lg:mt-14 lg:gap-20">
          <div className="flex flex-col">
            <h3 className="flex items-center gap-3 font-display text-2xl font-semibold lg:text-[1.75rem]">
              <span
                aria-hidden="true"
                className="grid size-8 shrink-0 place-items-center rounded-full bg-live-bright text-[16px] text-live-fg"
              >
                1
              </span>
              Capture during the lesson
            </h3>
            <p className="mt-4 mb-7 max-w-[48ch] text-[17px] leading-relaxed text-fg-2">
              Type <strong className="text-fg">@</strong> to pick a student and
              jot down what you noticed. Add a tag like{" "}
              <strong className="text-fg">#math</strong> or take a photo of the
              work. Tap Capture to start a draft and get back to teaching.
            </p>
            <Image
              src="/landing/capture-composer.webp"
              unoptimized
              width={904}
              height={656}
              alt="The teacher writes “@nina solved the subtraction problem independently #math” in the capture box."
              className="mt-auto h-auto w-full rounded-3xl shadow-lift"
            />
          </div>
          <div className="flex flex-col">
            <h3 className="flex items-center gap-3 font-display text-2xl font-semibold lg:text-[1.75rem]">
              <span
                aria-hidden="true"
                className="grid size-8 shrink-0 place-items-center rounded-full bg-fg text-[16px] text-base"
              >
                2
              </span>
              Review before saving
            </h3>
            <p className="mt-4 mb-7 max-w-[48ch] text-[17px] leading-relaxed text-fg-2">
              ClassTrace suggests a topic and how the student did. Check the
              student, date and wording. Here, Nina’s teacher changes
              “independently” to “without a prompt” before choosing{" "}
              <strong className="text-fg">Approve and save</strong>.
            </p>
            <picture className="mt-auto block">
              <source
                media="(max-width: 639px)"
                srcSet="/landing/mobile-review.webp"
                width={860}
                height={1080}
              />
              <Image
                src="/landing/review-draft.webp"
                unoptimized
                width={1280}
                height={876}
                alt="Nina’s draft suggests an academic check-in about subtraction and marks her work as independent."
                className="h-auto w-full rounded-3xl shadow-lift"
              />
            </picture>
          </div>
        </div>
      </section>
      <section aria-labelledby="timeline-heading" className="bg-fg text-base">
        <div className="mx-auto grid max-w-[1280px] items-center gap-10 px-5 py-14 sm:px-8 md:grid-cols-2 lg:gap-24 lg:px-12 lg:py-24">
          <div>
            <h2
              id="timeline-heading"
              className="landing-title text-[2.625rem] leading-[1.05] lg:text-[3.5rem]"
            >
              Nina’s timeline, <em className="block">week by week.</em>
            </h2>
            <p className="mt-5 max-w-[46ch] text-[17px] leading-relaxed text-well">
              Each approved note or photo joins that student’s timeline. Look
              back at Nina’s subtraction work and you can trace the support she
              needed across three lessons.
            </p>
            <ol className="mt-8 divide-y divide-base/20 border-y border-base/20">
              {observations.map(([date, note]) => (
                <li
                  key={date}
                  className="grid grid-cols-[4rem_1fr] gap-3 py-4 lg:grid-cols-[5rem_1fr]"
                >
                  <span className="pt-0.5 text-sm font-semibold text-night-fg-2">
                    {date}
                  </span>
                  <q className="leading-relaxed lg:text-lg">{note}</q>
                </li>
              ))}
            </ol>
          </div>
          <picture>
            <source
              media="(max-width: 639px), (min-width: 768px) and (max-width: 1023px)"
              srcSet="/landing/mobile-trace.webp"
              width={960}
              height={1366}
            />
            <Image
              src="/landing/student-trace.webp"
              width={1600}
              height={1560}
              unoptimized
              className="h-auto w-full rounded-xl"
              alt="Nina’s timeline includes the approved note from December 14 and controls to search, filter, print a report or export CSV."
            />
          </picture>
        </div>
      </section>
    </>
  );
}
