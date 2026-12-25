import { auth } from "@clerk/nextjs/server";
import type { Metadata } from "next";
import { heavy, plain } from "@/components/landing/landing-fonts";
import { LandingHeader } from "@/components/landing/landing-header";
import { LandingVisit } from "@/components/landing/landing-visit";
import { SceneAsk } from "@/components/landing/scene-ask";
import { SceneEnd } from "@/components/landing/scene-end";
import { SceneFeed } from "@/components/landing/scene-feed";
import { SceneHero } from "@/components/landing/scene-hero";
import { SceneHide } from "@/components/landing/scene-hide";
import { SceneInterrupted } from "@/components/landing/scene-interrupted";
import { SceneNods } from "@/components/landing/scene-nods";
import { SceneTrace } from "@/components/landing/scene-trace";
import { SiteFooter } from "@/components/layout/site-footer";
import { takesInvitationRequests } from "@/lib/auth/invitation-requests";
import "@/components/landing/landing.css";

export const metadata: Metadata = {
  title: "ClassTrace | Student evidence for teachers",
  description:
    "Capture classroom observations and use your own tags to follow student goals, skills and strategies over time. Invitation-only beta for teachers.",
};

export default async function Home() {
  const { userId } = await auth();

  return (
    <LandingVisit className={`landing ${heavy.variable} ${plain.variable}`}>
      <a href="#main-content" className="landing-skip">
        Skip to main content
      </a>
      <LandingHeader signedIn={Boolean(userId)} />
      <main id="main-content" tabIndex={-1} className="flex-1 outline-none">
        <SceneHero />
        <SceneInterrupted />
        <SceneFeed />
        <SceneHide />
        <SceneTrace />
        <SceneAsk />
        <SceneNods />
        <SceneEnd signedIn={Boolean(userId)} takesRequests={takesInvitationRequests()} />
      </main>
      <SiteFooter showAccessLinks signedIn={Boolean(userId)} />
    </LandingVisit>
  );
}
