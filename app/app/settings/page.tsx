import { ArrowRight, Download } from "lucide-react";
import Link from "next/link";
import { DraftCodeSettings } from "@/components/settings/draft-code-settings";
import { HelpFeedbackForm } from "@/components/settings/help-feedback-form";
import { SettingsSignOutAction } from "@/components/settings/settings-sign-out-action";
import { Button } from "@/components/ui/button";
import { getCurrentAppWorkspace } from "@/lib/auth/get-current-workspace";
import { normalizeErrorReference } from "@/lib/errors/error-reference";
import { routes } from "@/lib/routes";
import { getSettingsPageData } from "@/lib/settings/settings-page-data";

export const metadata = { title: "Settings | ClassTrace" };

type SettingsPageProps = {
  searchParams: Promise<{
    errorReference?: string | string[];
    exportError?: string | string[];
  }>;
};

export default async function SettingsPage({ searchParams }: SettingsPageProps) {
  const [workspace, settings, query] = await Promise.all([
    getCurrentAppWorkspace(),
    getSettingsPageData(),
    searchParams,
  ]);
  const initialErrorReference = normalizeErrorReference(query.errorReference);

  return (
    <div className="mx-auto w-full max-w-[1100px] px-4 py-6 sm:px-6 lg:px-8 lg:py-10">
      <h1 className="font-editorial text-[36px] leading-tight sm:text-[46px]">
        Settings
      </h1>
      <nav
        aria-label="Settings sections"
        className="mt-2 flex flex-wrap gap-x-5 border-y border-line text-sm font-semibold lg:hidden"
      >
        <a className="focus-ring inline-flex min-h-11 items-center" href="#draft-code">
          Draft code
        </a>
        <a className="focus-ring inline-flex min-h-11 items-center" href="#export">
          Export
        </a>
        <a className="focus-ring inline-flex min-h-11 items-center" href="#resources">
          Resources
        </a>
        <a className="focus-ring inline-flex min-h-11 items-center" href="#feedback">
          Feedback
        </a>
      </nav>

      <div className="mt-6 grid items-start gap-9 lg:grid-cols-[minmax(0,1fr)_20rem] lg:gap-12">
        <aside className="min-w-0 space-y-8 lg:col-start-2" aria-label="Account details and resources">
          <section id="account" className="scroll-mt-4 lg:scroll-mt-20">
            <h2 className="border-b-2 border-fg pb-3 font-display text-2xl font-semibold">
              Account and workspace
            </h2>
            <dl className="divide-y divide-line border-b border-line">
              {[
                ["Signed in as", settings.accountName],
                ["Email", settings.accountEmail],
                ["Workspace", settings.workspaceName],
                ["Teacher profile", settings.teacherDisplayName],
              ].map(([label, value]) => (
                <div
                  key={label}
                  className="grid grid-cols-[7rem_minmax(0,1fr)] items-baseline gap-3 py-3"
                >
                  <dt className="label text-fg-2">{label}</dt>
                  <dd className="text-sm font-medium [overflow-wrap:anywhere]">{value}</dd>
                </div>
              ))}
            </dl>
            <p className="my-3 text-sm leading-relaxed text-fg-2">
              Your account provider manages sign-in. Signing out removes your
              draft code, draft photos and unsaved changes from this device.
              Drafts saved to your account stay for you to finish.
            </p>
            <SettingsSignOutAction />
          </section>

          <section
            id="draft-code"
            aria-labelledby="draft-code-heading"
            className="scroll-mt-4 lg:scroll-mt-20"
          >
            <h2
              id="draft-code-heading"
              className="border-b-2 border-fg pb-3 font-display text-2xl font-semibold"
            >
              Draft code
            </h2>
            <DraftCodeSettings workspaceId={workspace.workspaceId} />
          </section>

          <section id="export" aria-labelledby="export-heading" className="scroll-mt-4 lg:scroll-mt-20">
            <h2 id="export-heading" className="border-b-2 border-fg pb-3 font-display text-2xl font-semibold">
              Export workspace
            </h2>
            <p className="mt-3 text-sm leading-relaxed text-fg-2">
              Download all classes, students and saved evidence, including archived
              classes and students. The ZIP contains spreadsheets (CSV), JSON and
              saved photos. Drafts are excluded.
            </p>
            <p id="export-privacy" className="my-3 text-sm font-medium leading-relaxed">
              This ZIP is unencrypted and contains every student name, note and
              photo in your workspace. Save it only in an approved location.
            </p>
            {query.exportError === "1" && (
              <p role="alert" className="mb-3 text-sm text-danger">
                We couldn’t prepare your workspace export. Please try again.
              </p>
            )}
            <form method="post" action={routes.workspaceExport}>
              <Button type="submit" variant="outline" className="rounded-full" aria-describedby="export-privacy">
                <Download aria-hidden />
                Download workspace ZIP
              </Button>
            </form>
          </section>

          <section id="resources" className="scroll-mt-4 lg:scroll-mt-20">
            <h2 className="border-b-2 border-fg pb-3 font-display text-2xl font-semibold">
              Resources
            </h2>
            <nav aria-label="Privacy and account information">
              <ul className="divide-y divide-line">
                {[
                  { label: "Privacy", href: routes.privacy },
                  { label: "Beta terms", href: routes.terms },
                  { label: "Support", href: routes.support },
                  { label: "Account deletion", href: routes.dataDeletion },
                ].map((item) => (
                  <li key={item.href}>
                    <Link
                      href={item.href}
                      className="focus-ring flex min-h-12 items-center justify-between gap-4 rounded-sm text-[15px] font-medium hover:underline"
                    >
                      {item.label}
                      <ArrowRight className="size-4 text-fg-2" aria-hidden />
                    </Link>
                  </li>
                ))}
              </ul>
            </nav>
          </section>
        </aside>

        <section
          id="feedback"
          aria-labelledby="help-feedback-heading"
          className="plate min-w-0 scroll-mt-4 p-5 sm:p-7 lg:col-start-1 lg:row-start-1 lg:scroll-mt-20"
        >
          <h2 id="help-feedback-heading" className="font-display text-2xl font-semibold">
            Help and feedback
          </h2>
          <p className="mt-1 mb-5 text-[15px] leading-relaxed text-fg-2">
            Report a problem, ask a question or request a change to your account.
          </p>
          <HelpFeedbackForm
            initialReplyEmail={settings.replyEmail}
            initialErrorReference={initialErrorReference}
          />
        </section>
      </div>
    </div>
  );
}
