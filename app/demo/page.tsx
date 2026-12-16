import { auth } from "@clerk/nextjs/server";
import type { Metadata } from "next";
import { OverviewPlayer } from "@/components/demo/overview-player";
import { LandingHeader } from "@/components/landing/landing-header";
import { SiteFooter } from "@/components/layout/site-footer";

const description =
  "Watch how a teacher captures Nina’s subtraction work, reviews the note and brings three observations to a meeting.";

export const metadata: Metadata = {
  title: "ClassTrace overview",
  description,
  openGraph: {
    title: "ClassTrace overview",
    description,
    images: [{ url: "/demo/subtraction.jpg", width: 1920, height: 1080 }],
  },
};

const transcript = [
  "Nina got this problem right last week, too. The difference? Today, you didn't have to give her a single prompt.",
  "That's the part you want to remember. And you've got a whole class waiting.",
  "In ClassTrace, mention Nina, jot down what you noticed, and tap Capture. Then get back to teaching.",
  "When you have a minute, open your drafts. They're temporary. They stay in this browser and expire at midnight.",
  "ClassTrace uses simple rules to suggest how to file each observation. There's no generative AI.",
  "Check the student. Make the wording as precise as you like. When you hit Save, the note you approved goes into Nina's record, in your own teacher workspace.",
  "A few weeks later, you're getting ready for a meeting. Someone asks, “How much help does Nina need with subtraction?”",
  "In Explore, choose Nina. Set the topic to subtraction, then update the results. There’s the day you walked her through it. Then, just one reminder. And here’s the day she did it on her own.",
  "You can print those examples together, and bring them to the table.",
  "The answer on the page was the same. What changed was how she got there.",
  "ClassTrace.",
];

export default async function DemoPage() {
  const { userId } = await auth();

  return (
    <div className="relative flex min-h-dvh flex-col bg-base">
      <a
        href="#main-content"
        className="fixed left-4 top-3 z-[70] -translate-y-20 rounded-full bg-live-bright px-4 py-2 text-sm font-semibold text-live-fg transition-transform focus:translate-y-0"
      >
        Skip to main content
      </a>
      <LandingHeader signedIn={Boolean(userId)} />
      <main
        id="main-content"
        tabIndex={-1}
        className="night-field flex-1 text-night-fg outline-none"
      >
        <div className="mx-auto max-w-[1280px] px-4 pb-16 pt-10 md:px-6 lg:px-8 lg:pb-24 lg:pt-12">
          <div className="mx-auto w-[min(100%,70rem,max(24rem,calc((100svh_-_20rem)*16/9)))]">
            <header className="text-center">
              <h1 className="text-balance font-display-wide text-[clamp(2.5rem,5.5vw,4.75rem)] font-semibold leading-[0.95] text-night-fg">
                Meet ClassTrace.
              </h1>
              <p className="mx-auto mt-4 max-w-[56ch] text-balance text-[16px] leading-[1.6] text-night-fg-2 sm:text-[17px]">
                Watch how one teacher documents the difference between solving a
                problem with help and solving it independently.
              </p>
            </header>

            <div className="mt-8 lg:mt-10">
              <OverviewPlayer showChapters />
            </div>

            <details className="mt-12 border-t border-white/10 pt-6">
              <summary className="inline-flex min-h-11 cursor-pointer items-center rounded-sm text-[15px] font-semibold text-night-fg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-live-bright focus-visible:ring-offset-2 focus-visible:ring-offset-night">
                Read the transcript
              </summary>
              <div className="mt-4 max-w-[65ch] space-y-3 text-[15px] leading-relaxed text-night-fg-2">
                {transcript.map((line) => (
                  <p key={line}>{line}</p>
                ))}
              </div>
            </details>
          </div>
        </div>
      </main>
      <SiteFooter showAccessLinks signedIn={Boolean(userId)} />
    </div>
  );
}
