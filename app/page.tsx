import { auth } from "@clerk/nextjs/server";
import type { Metadata } from "next";
import { Newsreader } from "next/font/google";
import { LandingBoundaries } from "@/components/landing/landing-boundaries";
import { LandingHeader } from "@/components/landing/landing-header";
import { LandingInvitation } from "@/components/landing/landing-invitation";
import { LandingOpening } from "@/components/landing/landing-opening";
import { LandingQuestion } from "@/components/landing/landing-question";
import { LandingTrace } from "@/components/landing/landing-trace";
import { SiteFooter } from "@/components/layout/site-footer";

const newsreader = Newsreader({
  variable: "--font-newsreader",
  subsets: ["latin"],
  style: ["normal", "italic"],
  axes: ["opsz"],
});

export const metadata: Metadata = {
  title: "ClassTrace | Student evidence for teachers",
  description:
    "Capture a classroom observation, review it, and find it on a student’s timeline when it’s time to meet. Invitation-only beta for teachers.",
};

export default async function Home() {
  const { userId } = await auth();

  return (
    <div className={`${newsreader.variable} flex min-h-dvh flex-col bg-base`}>
      <a
        href="#main-content"
        className="fixed left-4 top-3 z-50 -translate-y-20 rounded-full bg-live-bright px-4 py-2 text-sm font-semibold text-live-fg focus:translate-y-0"
      >
        Skip to main content
      </a>
      <LandingHeader signedIn={Boolean(userId)} />
      <main id="main-content" tabIndex={-1} className="flex-1 outline-none">
        <LandingOpening />
        <LandingTrace />
        <LandingQuestion />
        <LandingBoundaries />
        {!userId && <LandingInvitation />}
      </main>
      <SiteFooter showAccessLinks signedIn={Boolean(userId)} />
    </div>
  );
}
