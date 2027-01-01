import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { ClassTraceClerkProvider } from "@/components/auth/class-trace-clerk-provider";
import { BetaAcknowledgementFlow } from "@/components/beta-agreement/beta-acknowledgement-flow";
import { EvidenceTypeMark } from "@/components/evidence/evidence-classification";
import { PublicHeader } from "@/components/public/public-header";
import { SiteFooter } from "@/components/layout/site-footer";
import { getProvisionedCurrentWorkspace } from "@/lib/auth/get-current-workspace";
import { hasAcceptedCurrentBetaAgreement } from "@/lib/beta-agreement/beta-agreement";
import { routes } from "@/lib/routes";

export const metadata: Metadata = {
  title: "Welcome | ClassTrace",
  description:
    "Required acknowledgements for entering the ClassTrace limited beta.",
};

export default async function BetaAcknowledgementsPage() {
  const workspace = await getProvisionedCurrentWorkspace();
  const hasAccepted = await hasAcceptedCurrentBetaAgreement(
    workspace.teacherProfileId
  );

  if (hasAccepted) {
    redirect(routes.app);
  }

  return (
    <ClassTraceClerkProvider>
      <div className="flex min-h-dvh flex-col bg-base">
        <PublicHeader />
        <main
          id="main-content"
          tabIndex={-1}
          className="mx-auto grid w-full max-w-[1240px] flex-1 items-start gap-10 px-4 py-8 outline-none sm:px-6 sm:py-12 lg:grid-cols-[minmax(0,5fr)_minmax(0,6fr)] lg:gap-20 lg:px-8 lg:py-16"
        >
          <div className="lg:sticky lg:top-12">
            <h1 className="font-editorial text-[2.75rem] leading-none text-fg sm:text-[4rem]">
              Welcome to ClassTrace
            </h1>
            <p className="mt-4 max-w-[38ch] text-lg leading-relaxed text-fg-2">
              Write one sentence about a student while it’s fresh. Find it
              again when you need it.
            </p>
            <figure className="mt-7 max-w-md overflow-hidden rounded-3xl bg-night text-night-fg sm:mt-9">
              <blockquote className="px-5 pb-5 pt-6 text-xl leading-snug sm:px-7 sm:pb-6 sm:pt-7 sm:text-2xl sm:leading-snug">
                @nina solved three fraction problems without help #fractions
              </blockquote>
              <figcaption className="flex items-start gap-3.5 border-t border-night-fg/20 px-5 py-4 sm:px-7 sm:py-5">
                <EvidenceTypeMark label="Academic check-in" />
                <span className="text-[15px] leading-relaxed text-night-fg-2">
                  <span className="block font-semibold text-night-fg">
                    Filed to Nina’s page
                  </span>
                  Academic check-in, fractions, independent
                </span>
              </figcaption>
            </figure>
          </div>
          <BetaAcknowledgementFlow />
        </main>
        <SiteFooter />
      </div>
    </ClassTraceClerkProvider>
  );
}
