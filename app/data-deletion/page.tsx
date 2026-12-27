import { auth } from "@clerk/nextjs/server";
import type { Metadata } from "next";
import {
  PublicActionLink,
  PublicInfoPage,
  PublicInfoSection,
  PublicNote,
} from "@/components/public/public-info-page";
import { routes } from "@/lib/routes";

export const metadata: Metadata = {
  title: "Account deletion | ClassTrace",
  description:
    "How to request deletion of a ClassTrace teacher account and its workspace data.",
};

const sections = [
  { id: "before-requesting", label: "Before requesting" },
  { id: "how-to-request", label: "How to request" },
  { id: "what-is-deleted", label: "What is deleted" },
  { id: "what-may-remain", label: "What may remain" },
];

export default async function DataDeletionPage() {
  const { userId } = await auth();

  return (
    <PublicInfoPage
      signedIn={Boolean(userId)}
      title="Request account deletion"
      description="You can ask ClassTrace to delete your teacher account and the personal workspace connected to it. Review the scope and export anything you need before sending the request."
      sections={sections}
      lastUpdated="December 26, 2026"
    >
      <PublicNote>
        Account deletion is permanent. It removes the full workspace, not one
        selected student or evidence record, and cannot be undone through
        ClassTrace.
      </PublicNote>

      <PublicInfoSection
        id="before-requesting"
        title="Before you request deletion"
      >
        <p>
          Export anything in your workspace that you want to keep.
          ClassTrace provides a one-student CSV export and printable student
          report. Reports include validated photos; CSV exports contain only a
          Yes/No photo indicator and no image bytes or links. Store exports only
          in a location approved for that information.
        </p>
        <p>
          If you only need to remove one evidence record, student, or class, use
          the archive and permanent-delete controls inside your workspace
          instead of requesting full account deletion.
        </p>
      </PublicInfoSection>

      <PublicInfoSection id="how-to-request" title="How to send the request">
        <ol className="list-decimal space-y-3 pl-5 marker:font-semibold marker:text-fg">
          <li>
            Sign in to the ClassTrace account you want deleted.
          </li>
          <li>
            Open Settings, then find Help and feedback.
          </li>
          <li>
            Choose <strong>Account or data request</strong>.
          </li>
          <li>
            Write <strong>Delete my ClassTrace account</strong>, provide a reply
            email, and do not include student information.
          </li>
        </ol>
        <p>
          The authenticated form attaches the account and workspace identifiers
          needed to locate the correct data. The operator may reply to confirm
          the scope or resolve an account mismatch before performing the
          deletion.
        </p>
        <PublicActionLink href={routes.settings}>
          Open the account request form
        </PublicActionLink>
      </PublicInfoSection>

      <PublicInfoSection id="what-is-deleted" title="What the operator deletes">
        <p>A completed full-account request removes:</p>
        <ul>
          <li>the ClassTrace teacher profile and personal workspace;</li>
          <li>classes and roster students in that workspace;</li>
          <li>drafts you have not approved;</li>
          <li>saved evidence records and their photos; and</li>
          <li>the separate Clerk sign-in account.</li>
        </ul>
        <p>
          The ClassTrace workspace and Clerk account are deleted as separate
          confirmed actions so a partial failure can be seen and safely retried.
        </p>
      </PublicInfoSection>

      <PublicInfoSection id="what-may-remain" title="What may remain after deletion">
        <p>
          A narrow operator audit remains so ClassTrace can show that a deletion
          action occurred. It contains the account identifiers used for the
          operation, aggregate class/student/evidence counts, outcome, and
          timestamps. It does not contain student names, evidence content, or
          raw notes or photo metadata.
        </p>
        <p>
          A browser where you used ClassTrace may still hold your draft code
          and encrypted copies of draft photos and unsaved changes. To remove
          them, sign out on each device before you send the request.
        </p>
        <p>
          A support request may remain in Resend and the operator mailbox under
          those providers&apos; settings. Deleted database records may remain in
          backups until the backups expire. The beta&apos;s backup-retention and
          recovery process is still being finalized and is not represented as
          a completed production policy.
        </p>
        <PublicActionLink href={routes.privacy}>
          Read the full privacy page
        </PublicActionLink>
      </PublicInfoSection>
    </PublicInfoPage>
  );
}
