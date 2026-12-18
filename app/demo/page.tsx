import { auth } from "@clerk/nextjs/server";
import type { Metadata } from "next";
import { OverviewPlayer } from "@/components/demo/overview-player";
import { LandingHeader } from "@/components/landing/landing-header";
import { SiteFooter } from "@/components/layout/site-footer";

const description =
  "Watch a teacher make up a tag during a lesson and use it across three weeks to see how much help Nina needs to get started.";

export const metadata: Metadata = {
  title: "ClassTrace overview",
  description,
  openGraph: {
    title: "ClassTrace overview",
    description,
    images: [{ url: "/demo/overview-poster.jpg", width: 1600, height: 900 }],
  },
};

const transcript = [
  "Nina can solve the problem. But she'll sit there, pencil in hand, until you get her started.",
  "You're wondering, how much help does she need to take that first step?",
  "In ClassTrace, mention Nina and jot down what happened.",
  "You want to come back to this, so you make up a tag, right there in the note.",
  "Getting started. That's it. There's nothing to set up first.",
  "Tap Capture, and get back to teaching.",
  "Drafts stay in this browser tab. Any left at midnight expire.",
  "When you have a minute, check the student, the date, and the tag.",
  "Simple rules suggest how to file the note. There's no generative AI.",
  "Choose the words you want to keep, then approve and save.",
  "Two weeks later, it's fractions. This time, one reminder is enough.",
  "Start typing the same tag, and there it is.",
  "Then one morning, by the time you reach Nina's desk, she's already started her decimals.",
  "Three different lessons. One question.",
  "Before your meeting, open Explore. Choose Nina, then choose your getting started tag.",
  "Here they are. The day you did the first step together. The day she needed one reminder.",
  "And the day she started on her own.",
  "Print those three examples and bring them to the meeting.",
  "Maybe you're following a reading goal, or trying a new strategy.",
  "You decide what's worth following, the moment you notice it.",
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
        className="bg-night flex-1 text-night-fg outline-none"
      >
        <div className="mx-auto max-w-[1280px] px-4 pb-16 pt-10 md:px-6 lg:px-8 lg:pb-24 lg:pt-12">
          <div className="mx-auto w-[min(100%,70rem,max(24rem,calc((100svh_-_20rem)*16/9)))]">
            <header className="text-center">
              <h1 className="text-balance font-editorial text-[clamp(2.5rem,5.5vw,4.75rem)] leading-[0.95] text-night-fg">
                Meet ClassTrace.
              </h1>
              <p className="mx-auto mt-4 max-w-[56ch] text-balance text-[16px] leading-[1.6] text-night-fg-2 sm:text-[17px]">
                How much help does Nina need to get started? Follow one
                teacher’s question across three different math lessons.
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
