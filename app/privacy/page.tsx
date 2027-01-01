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
  title: "Privacy | ClassTrace",
  description:
    "How the ClassTrace beta handles teacher accounts, roster information, drafts, saved evidence, and support requests.",
};

const sections = [
  { id: "short-version", label: "The short version" },
  { id: "what-we-handle", label: "What we handle" },
  { id: "drafts-and-evidence", label: "Drafts and saved evidence" },
  { id: "workspace-export", label: "Workspace export" },
  { id: "service-providers", label: "Service providers" },
  { id: "retention-and-deletion", label: "Retention and deletion" },
  { id: "teacher-responsibilities", label: "Teacher responsibilities" },
];

export default async function PrivacyPage() {
  const { userId } = await auth();

  return (
    <PublicInfoPage
      signedIn={Boolean(userId)}
      title="Privacy, in plain language"
      description="ClassTrace is a small teacher-first beta. This page describes what the product handles today, what it deliberately does not collect, and where its privacy limits still are."
      sections={sections}
      lastUpdated="January 1, 2027"
    >
      <PublicInfoSection id="short-version" title="The short version">
        <ul>
          <li>
            This beta is for made-up students and made-up information only. Do
            not enter or upload anything about a real student.
          </li>
          <li>
            Nothing becomes a permanent record until you review and approve it.
          </li>
          <li>
            Until then, a draft waits for up to seven days so you can finish it
            on another device. Your browser encrypts it first, including any
            photo, with a draft code that is not sent to ClassTrace. Approving
            or deleting a draft erases it, including your original wording.
            Only what you approve is kept: the Evidence note, its details, and
            at most one photo.
          </li>
          <li>
            Your workspace belongs to your account. No school, district, or
            other teacher can see it.
          </li>
          <li>
            No advertising, analytics, session replay, or generative AI.
            ClassTrace does not sell teacher or student information.
          </li>
          <li>
            A few providers help run the beta: Clerk for sign-in, hosting and
            database providers, Sentry for scrubbed error reports, and Resend
            for support messages.
          </li>
          <li>
            You can delete records yourself or ask for your whole account to be
            deleted.
          </li>
        </ul>
      </PublicInfoSection>

      <PublicNote>
        ClassTrace does not claim FERPA compliance, district approval, legal
        de-identification, or production safety. Being invited to the beta does
        not mean your school or district has approved it.
      </PublicNote>

      <PublicInfoSection id="what-we-handle" title="What ClassTrace handles">
        <p>To provide the beta, ClassTrace handles:</p>
        <ul>
          <li>
            account information from Clerk, including your account identifier,
            name, email address, and sign-in session;
          </li>
          <li>your teacher profile and personal workspace name;</li>
          <li>
            classes and roster entries you create, including student display
            names, mention handles, and optional school-local IDs;
          </li>
          <li>
            encrypted drafts you have not approved yet, for up to seven days,
            with when each was captured, its approximate size, and whether it
            has a photo;
          </li>
          <li>
            evidence notes, one optional validated photo per record, and the
            structured details you review and save; and
          </li>
          <li>
            basic record dates, archive state, and the relationships needed to
            keep each record inside your workspace.
          </li>
        </ul>
        <p>
          ClassTrace does not include advertising, analytics, session replay,
          audio, video, arbitrary file uploads, image analysis, or generative
          AI. It does not sell teacher or student information.
        </p>
      </PublicInfoSection>

      <PublicInfoSection
        id="drafts-and-evidence"
        title="Drafts and saved evidence are different"
      >
        <p>
          Before you capture, a note exists only on the page. When you capture,
          your browser encrypts a <strong>draft</strong> and saves it to your
          account. The draft holds the note exactly as you typed it, the student
          you chose, any photo, and the changes you make during review, so you
          can capture on one device and finish on another. If you capture one
          note for several students, each gets a separate draft with the same
          note and photo, without the other students’ @ names. Photos are resized
          and stripped of embedded metadata before they are encrypted.
        </p>
        <p>
          When a note or photo is ready as it is, you can approve it without
          making a draft. Your browser then sends ClassTrace the evidence you
          approved. If it cannot confirm the save, it keeps your work as a
          draft.
        </p>
        <p>
          The first browser you use makes a <strong>draft code</strong>. You
          type it once in each other browser where you review drafts. The code
          is not sent to ClassTrace. Without it, ClassTrace can see that a draft
          exists, when it was captured, roughly how large it is, and whether it
          has a photo, but not what it says or who it is about. ClassTrace also
          cannot recover a lost code. If none of your browsers has it, you can
          start over, which deletes the drafts waiting on your account.
        </p>
        <p>
          This protection has limits. ClassTrace publishes the web app that does
          the encrypting, so it depends on that app working as described, and it
          has not had an independent security review. It does not protect drafts
          from someone using your unlocked device or from software your school
          installs on it. A student you add while reviewing a draft is saved to
          your roster right away.
        </p>
        <p>
          A draft lasts seven days from when you capture it, and editing does
          not extend that. Approving or deleting it erases its contents right
          away. An empty entry remains until the seven days end, so another
          device cannot bring the draft back. After seven days no one can open
          the draft. ClassTrace then removes it from the database the next time
          any teacher opens their drafts, not at a set time.
        </p>
        <p>
          When you delete a student, this browser tries to delete loaded drafts
          about that student alone. Check other devices for newer or offline
          drafts. The timing of those deletions can suggest a connection. A draft
          this browser cannot open stays encrypted
          until you delete it or it expires.
        </p>
        <p>
          So that a lost connection or closed page does not lose your work,
          this browser keeps your draft code, and encrypted copies of draft
          photos and of changes that have not reached your account. It removes
          the copies once they are no longer needed. After seven days ClassTrace
          stops using them, and removes any that are left the next time you open
          it in that browser. Signing out removes all of this, including the
          draft code, so sign out when you finish on a shared device. If your
          browser blocks this storage, ClassTrace asks you to keep the page
          open.
        </p>
        <p>
          Your original wording is never copied into saved evidence, reports,
          exports, timelines, analytics, or application logs. A permanent
          evidence record is created only after you review and approve the
          Evidence note or approve a photo.
        </p>
      </PublicInfoSection>

      <PublicInfoSection id="workspace-export" title="Exporting your workspace">
        <p>
          In Settings, you can download a ZIP of your own workspace. It includes
          your classes, students, saved evidence, and photos, including archived
          classes and students. It does not include drafts or your original
          wording. ClassTrace does not keep a copy of the ZIP.
        </p>
        <p>
          The ZIP is unencrypted and contains every student name, note, and
          photo in your workspace. Once you download it, you are responsible for
          storing it only in a location approved for that information.
        </p>
      </PublicInfoSection>

      <PublicInfoSection id="service-providers" title="Who else processes data">
        <p>
          ClassTrace relies on service providers to operate the beta. Clerk
          handles authentication and account sessions. Hosting and database
          providers process application requests and stored workspace data.
          Their own terms and operational retention may apply to information
          they process for ClassTrace.
        </p>
        <p>
          Sentry receives privacy-scrubbed application errors and sampled
          performance traces so the operator can diagnose failures. ClassTrace
          removes user identity, request contents, concrete URLs, cookies,
          headers, query parameters, teacher-entered text, and photo data before
          sending these events. Session replay and Sentry log shipping are
          disabled. Sentry may retain the resulting limited diagnostic data
          under its own settings.
        </p>
        <p>
          ClassTrace hosts its own overview video on the home and demo pages.
          The video uses fictional students only and plays when you choose to
          start it.
        </p>
        <p>
          When you submit Help and Feedback, ClassTrace sends your selected
          category, description, reply email, limited diagnostic context, and
          account/workspace identifiers through Resend to the ClassTrace
          operator mailbox. The feedback text is not saved in the ClassTrace
          database, but Resend and the mailbox provider may retain it under
          their own settings. Do not include student information in a support
          message.
        </p>
      </PublicInfoSection>

      <PublicInfoSection
        id="retention-and-deletion"
        title="Retention and deletion"
      >
        <p>
          ClassTrace keeps saved workspace data until you permanently delete
          individual records or request deletion of the account. Deleting an
          evidence record also deletes its photo. Archived data
          remains stored until it is permanently deleted. The beta does not yet
          publish a separate inactivity-based retention schedule. Unapproved
          drafts are the exception, and expire after seven days.
        </p>
        <p>
          A completed account-deletion request removes the ClassTrace teacher
          profile, workspace, classes, roster students, drafts, evidence
          records, and evidence photos, followed separately by the Clerk
          sign-in account. A narrow operator audit can remain after deletion. It records account identifiers,
          aggregate item counts, action outcome, and timestamps. It does not
          record student names, evidence content, or raw notes. Copies of
          deleted information, including encrypted drafts, may also remain in provider
          backups until those backups expire; the beta backup-retention
          process is still being finalized.
        </p>
        <PublicActionLink href={routes.dataDeletion}>
          Read the deletion request steps
        </PublicActionLink>
      </PublicInfoSection>

      <PublicInfoSection
        id="teacher-responsibilities"
        title="Your responsibilities as a teacher"
      >
        <p>
          During this beta, use made-up students and made-up information only.
          Do not enter real names, initials, student IDs, academic records, or
          anything else that could identify a real student, and do not
          photograph or upload real student work. Follow your school&apos;s or
          district&apos;s rules about the tools you use, limit entries to
          what is needed for student evidence, and review everything before
          saving it. Before saving a photo, check the visible image for real
          people, names, or identifying classroom details; removing embedded
          metadata cannot remove information visible inside the picture. Do not
          use the product for emergencies or as the only copy of
          a record your role requires you to preserve elsewhere.
        </p>
        <PublicActionLink href={routes.support}>
          Ask a privacy or account question
        </PublicActionLink>
      </PublicInfoSection>
    </PublicInfoPage>
  );
}
