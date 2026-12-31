import Link from "next/link";
import { Plus } from "lucide-react";
import { routes } from "@/lib/routes";

const questions = [
  [
    "Who is ClassTrace for?",
    "ClassTrace is for teachers who need specific examples of student work over time. That includes special education teachers, interventionists and case managers preparing for progress meetings.",
  ],
  [
    "Do I have to use tags?",
    "No. Every observation you approve goes on the student’s timeline. When there’s something you want to follow, type # and a name of your own in the note. You can also add or change tags during review.",
  ],
  [
    "Can one observation count toward two goals?",
    "Yes. A note about starting work with a visual schedule could carry both #getting-started and #visual-schedule. You can find it under either tag. The observation stays on one student’s timeline.",
  ],
  [
    "Can I capture just a photo?",
    "Yes. Take a photo or choose one from your library. You can save one photo, a note or both after confirming the student and reviewing the draft. Don’t photograph real student work during the beta.",
  ],
  [
    "What happens to unfinished drafts?",
    "They wait for seven days, so you can capture on your phone and finish on your laptop, photo included. Your browser encrypts each draft before saving it to your account, and you enter a draft code once on each device you add. After seven days, a draft you haven’t approved expires.",
  ],
  [
    "Can I use ClassTrace at my school?",
    "Not with real students. The invitation-only beta is for made-up students and made-up information only. Follow your school’s rules about the tools you use, and keep official records in your school’s required system.",
  ],
];

export function LandingBoundaries() {
  return (
    <>
      <section
        id="boundaries"
        aria-labelledby="privacy-heading"
        className="bg-well"
      >
        <div className="mx-auto max-w-[1280px] px-5 py-14 sm:px-8 lg:px-12 lg:py-20">
          <h2
            id="privacy-heading"
            className="font-editorial text-[2.625rem] leading-[1.05] lg:text-[3.375rem]"
          >
            You decide what goes on record.
          </h2>
          <div className="mt-8 grid gap-7 border-t border-line-2 pt-7 md:grid-cols-3 lg:gap-14">
            <div>
              <h3 className="font-editorial text-xl lg:text-2xl">
                Your words stay yours
              </h3>
              <p className="mt-2 leading-relaxed text-fg-2">
                You approve every record for one student. ClassTrace saves your
                note exactly as approved, then deletes the draft and its
                original text.
              </p>
            </div>
            <div>
              <h3 className="font-editorial text-xl lg:text-2xl">
                No generative AI
              </h3>
              <p className="mt-2 leading-relaxed text-fg-2">
                Fixed rules recognize words and tags to suggest how to file a
                draft. You can change those suggestions. Your notes and photos
                stay out of language models.
              </p>
            </div>
            <div>
              <h3 className="font-editorial text-xl lg:text-2xl">
                One teacher, one workspace
              </h3>
              <p className="mt-2 leading-relaxed text-fg-2">
                Your roster and evidence stay in your own teacher workspace.
                Other teachers can’t browse your students or read their records.
              </p>
            </div>
          </div>
        </div>
      </section>
      <section
        id="questions"
        aria-labelledby="questions-heading"
        className="mx-auto max-w-[1280px] px-5 sm:px-8 lg:px-12"
      >
        <div className="grid gap-8 py-14 md:grid-cols-[2fr_3fr] md:py-20 lg:gap-20 lg:py-24">
          <div>
            <h2
              id="questions-heading"
              className="font-editorial text-[2.625rem] leading-[1.05] lg:text-[3.375rem]"
            >
              Common questions
            </h2>
            <p className="mt-3 flex gap-6 font-medium">
              <Link
                className="focus-ring inline-flex min-h-11 items-center underline underline-offset-4"
                href={routes.privacy}
              >
                Privacy
              </Link>
              <Link
                className="focus-ring inline-flex min-h-11 items-center underline underline-offset-4"
                href={routes.terms}
              >
                Beta terms
              </Link>
            </p>
          </div>
          <div className="divide-y divide-line-2 border-b border-line-2">
            {questions.map(([question, answer]) => (
              <details key={question} className="group">
                <summary className="focus-ring flex cursor-pointer list-none items-center justify-between gap-4 rounded-sm py-5 text-lg font-semibold hover:text-fg-2 lg:text-xl [&::-webkit-details-marker]:hidden">
                  {question}
                  <Plus
                    aria-hidden="true"
                    className="size-5 shrink-0 transition-transform group-open:rotate-45"
                  />
                </summary>
                <p className="max-w-[60ch] pb-6 leading-relaxed text-fg-2">
                  {answer}
                </p>
              </details>
            ))}
          </div>
        </div>
      </section>
    </>
  );
}
