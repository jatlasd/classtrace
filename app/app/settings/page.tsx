import { Download } from "lucide-react";
import Link from "next/link";
import type { ReactNode } from "react";
import { DraftCodeSettings } from "@/components/settings/draft-code-settings";
import { HelpFeedbackForm } from "@/components/settings/help-feedback-form";
import { SettingsAccountHeader } from "@/components/settings/settings-account-header";
import { Button } from "@/components/ui/button";
import { getCurrentAppWorkspace } from "@/lib/auth/get-current-workspace";
import { normalizeErrorReference } from "@/lib/errors/error-reference";
import { routes } from "@/lib/routes";
import { getSettingsAccount } from "@/lib/settings/settings-account";

export const metadata = { title: "Settings | ClassTrace" };

type SettingsPageProps = {
  searchParams: Promise<{
    errorReference?: string | string[];
    exportError?: string | string[];
  }>;
};

/** What the section is for on the left, and what to do about it on the right. */
function SettingsSection({
  id,
  title,
  children,
}: {
  id: string;
  title: string;
  children: ReactNode;
}) {
  return (
    <section
      id={id}
      aria-labelledby={`${id}-heading`}
      className="grid scroll-mt-4 gap-x-12 gap-y-3 border-t border-line py-7 lg:scroll-mt-20 lg:grid-cols-[14rem_minmax(0,40rem)] lg:py-9"
    >
      <h2
        id={`${id}-heading`}
        className="font-display text-2xl font-semibold leading-tight"
      >
        {title}
      </h2>
      <div className="min-w-0">{children}</div>
    </section>
  );
}

export default async function SettingsPage({ searchParams }: SettingsPageProps) {
  const [workspace, account, query] = await Promise.all([
    getCurrentAppWorkspace(),
    getSettingsAccount(),
    searchParams,
  ]);

  return (
    <div className="mx-auto w-full max-w-[1100px] px-4 py-6 sm:px-6 lg:px-8 lg:py-10">
      <SettingsAccountHeader name={account.name} email={account.email} />

      <div className="mt-6 lg:mt-9">
        <SettingsSection id="draft-code" title="Draft code">
          <DraftCodeSettings workspaceId={workspace.workspaceId} />
        </SettingsSection>

        <SettingsSection id="export" title="Your data">
          <p className="text-[15px] leading-relaxed">
            Take a copy of every class, student, saved note and photo, archived
            ones included. It comes as one ZIP file with spreadsheets and
            photos inside. Drafts are left out.
          </p>
          <p
            id="export-privacy"
            className="mt-2 text-[15px] leading-relaxed text-fg-2"
          >
            The file is not encrypted, so anyone who opens it can read all of
            it. Keep it only where your school allows student information.
          </p>
          {query.exportError === "1" ? (
            <p role="alert" className="mt-3 text-sm font-medium text-danger">
              We couldn’t prepare your download. Please try again.
            </p>
          ) : null}
          <div className="mt-4 flex flex-wrap items-center gap-x-5 gap-y-1">
            <form method="post" action={routes.workspaceExport}>
              <Button
                type="submit"
                variant="outline"
                className="rounded-full"
                aria-describedby="export-privacy"
              >
                <Download aria-hidden />
                Download everything
              </Button>
            </form>
            <Link
              href={routes.dataDeletion}
              className="focus-ring inline-flex min-h-11 items-center rounded-sm text-sm font-semibold underline decoration-line-2 underline-offset-4 hover:decoration-fg"
            >
              Delete your account
            </Link>
          </div>
        </SettingsSection>

        <SettingsSection id="feedback" title="Help and feedback">
          <HelpFeedbackForm
            initialReplyEmail={account.email}
            initialErrorReference={normalizeErrorReference(query.errorReference)}
          />
        </SettingsSection>
      </div>
    </div>
  );
}
