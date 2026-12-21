"use client";

import { useState, useTransition } from "react";
import {
  cancelInvitationAction,
  changeMembershipAction,
  createDistrictAction,
  deleteDistrictDataAction,
  districtDetailsAction,
  districtHistoryAction,
  districtLifecycleAction,
  inviteTeacherAction,
  lookupTeacherAction,
  renameDistrictAction,
  reviewDistrictAction,
} from "@/actions/districts";
import { Button } from "@/components/ui/button";
import type { DistrictMutation, DistrictReview, listDistricts } from "@/lib/operator/districts";
import type { districtDetails, districtHistory, lookupTeacher } from "@/lib/operator/district-teachers";
import { routes } from "@/lib/routes";
import { INPUT_LIMITS } from "@/lib/validation/input-limits";

type Details = Awaited<ReturnType<typeof districtDetails>>;
type History = Awaited<ReturnType<typeof districtHistory>>;
type Teacher = Awaited<ReturnType<typeof lookupTeacher>>;
type District = { id: string; name: string };
type Result = { success: false; error: string } | { success: true; revoked?: boolean };
type Apply = (operation: () => Promise<Result>, message: string) => void;

const heading = "font-display text-lg font-semibold";
const summary = "focus-ring cursor-pointer py-3 font-semibold";
const entry = "field mt-2";
const date = (value: Date) => new Date(value).toLocaleDateString();

export function DistrictOperations({ districts }: { districts: Awaited<ReturnType<typeof listDistricts>> }) {
  const [id, select] = useState("");
  const [details, setDetails] = useState<Details>();
  const [review, setReview] = useState<DistrictReview>();
  const [history, setHistory] = useState<History>();
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const [pending, start] = useTransition();
  const [version, setVersion] = useState(0);

  function run(task: () => Promise<void>) {
    setMessage("");
    setError("");
    setReview(undefined);
    start(async () => {
      try {
        await task();
      } catch {
        setError("Outcome unknown. Refresh the district before retrying.");
      }
    });
  }

  async function load(districtId: string) {
    setDetails(undefined);
    setHistory(undefined);
    if (!districtId) return;
    const result = await districtDetailsAction(districtId);
    if (!result.success) return setError(result.error);
    setDetails(result.details);
    setVersion((current) => current + 1);
  }

  const apply: Apply = (operation, text) =>
    run(async () => {
      const result = await operation();
      if (!result.success) return setError(result.error);
      setMessage(text);
      if (result.revoked === false) {
        setError(
          "District enrollment was canceled. Check pending sign-up links in Clerk because revocation could not be confirmed."
        );
      }
      await load(id);
    });

  const current = details && { id, name: details.name };
  return (
    <fieldset
      disabled={pending}
      className="min-w-0 space-y-5 text-sm leading-relaxed [overflow-wrap:anywhere]"
    >
      <details className="border-y border-line py-1">
        <summary className={summary}>Create district</summary>
        <NameForm
          label="New district name"
          submit="Create district"
          onSubmit={(name) =>
            run(async () => {
              const result = await createDistrictAction(name);
              if (!result.success) return setError(result.error);
              select(result.district.id);
              await load(result.district.id);
              setMessage("District created. Add teachers below.");
            })
          }
        />
      </details>
      <div className="flex items-end gap-2">
        <label className="label min-w-0 flex-1">
          District
          <select
            className={entry}
            value={id}
            onChange={(event) => {
              const next = event.target.value;
              select(next);
              run(() => load(next));
            }}
          >
            <option value="">Choose a district</option>
            {districts.map((item) => (
              <option key={item.id} value={item.id}>
                {item.name}
                {item.terminatedAt ? " · Terminated" : item.archivedAt ? " · Archived" : ""}
              </option>
            ))}
          </select>
        </label>
        {id && (
          <Button variant="outline" onClick={() => run(() => load(id))}>
            Refresh
          </Button>
        )}
      </div>
      {error && (
        <p role="alert" className="text-danger">
          {error}
        </p>
      )}
      <p role="status" className="empty:hidden">
        {pending ? "Processing request…" : message}
      </p>
      {details && current && (
        <section key={version} className="space-y-5">
          <header>
            <p className="label text-fg-2">
              {details.terminatedAt ? "Terminated" : details.archivedAt ? "Archived" : "Active"}
            </p>
            <h2 className="mt-1 font-display text-2xl font-semibold">{details.name}</h2>
            {!details.terminatedAt && (
              <details>
                <summary className={summary}>Rename district</summary>
                <NameForm
                  label="Updated name"
                  submit="Save name"
                  onSubmit={(name) =>
                    apply(() => renameDistrictAction(id, details.name, name), "District renamed.")
                  }
                />
              </details>
            )}
          </header>
          {details.terminatedAt ? (
            <p>
              Terminated on {date(details.terminatedAt)}. All district workspaces were removed. Only district
              identity and audit history remain.
            </p>
          ) : (
            <>
              {details.archivedAt ? (
                <p>
                  Archived on {date(details.archivedAt)}. Teachers no longer have access. Retained records are
                  available for export or deletion.
                </p>
              ) : (
                <TeacherAssignment district={current} apply={apply} />
              )}
              {details.invitations.length > 0 && (
                <section>
                  <h3 className={heading}>Pending invitations</h3>
                  <ul className="divide-y divide-line">
                    {details.invitations.map((invite) => (
                      <li key={invite.id} className="flex flex-wrap items-center justify-between gap-2 py-2">
                        <span>
                          {invite.email} · Expires {date(invite.expiresAt)}
                        </span>
                        <Button
                          variant="outline"
                          onClick={() =>
                            apply(() => cancelInvitationAction(id, invite.id), "Invitation canceled.")
                          }
                        >
                          Cancel invitation
                        </Button>
                      </li>
                    ))}
                  </ul>
                </section>
              )}
              <MemberList
                destinations={districts.filter(
                  (item) => item.id !== id && !item.archivedAt && !item.terminatedAt
                )}
                district={current}
                members={details.members}
                apply={apply}
              />
              <div className="space-y-3 border-t border-line pt-5">
                <h3 className={heading}>Data and district status</h3>
                <p>
                  Review all active and retained workspaces before export, deletion or a change of status.
                </p>
                <Button
                  variant="solid"
                  onClick={() =>
                    run(async () => {
                      const result = await reviewDistrictAction(id);
                      if (!result.success) return setError(result.error);
                      setDetails(result.details);
                      setReview(result.review);
                      setHistory(undefined);
                    })
                  }
                >
                  Review district data
                </Button>
              </div>
              {review && (
                <ReviewedOperations
                  key={review.previewId}
                  review={review}
                  archived={!!details.archivedAt}
                  apply={apply}
                />
              )}
            </>
          )}
          <section className="space-y-3 border-t border-line pt-5">
            <h3 className={heading}>Audit history</h3>
            <Button
              variant="outline"
              onClick={() =>
                run(async () => {
                  const result = await districtHistoryAction(id, history?.next);
                  if (!result.success) return setError(result.error);
                  setHistory({
                    ...result.history,
                    entries: [...(history?.next ? history.entries : []), ...result.history.entries],
                  });
                })
              }
            >
              {history?.next ? "Show older activity" : history ? "Refresh activity" : "View activity"}
            </Button>
            {history && (
              <ol className="divide-y divide-line">
                {history.entries.map((row) => (
                  <li key={row.id} className="space-y-1 py-3">
                    <strong>
                      {actionLabels[row.action]} · {row.outcome.toLowerCase()}
                    </strong>
                    <p>
                      {new Date(row.createdAt).toLocaleString()} · {row.operator}
                    </p>
                    {row.districtName && row.districtName !== details.name && (
                      <p>District at the time · {row.districtName}</p>
                    )}
                    {row.teacher && <p>Teacher · {row.teacher}</p>}
                    {row.workspaceCount > 0 && (
                      <p className="text-fg-2">
                        {row.workspaceCount} workspace(s)
                        {!row.teacher && (
                          <>
                            {" "}
                            · <Counts counts={row} />
                          </>
                        )}
                      </p>
                    )}
                  </li>
                ))}
              </ol>
            )}
          </section>
        </section>
      )}
    </fieldset>
  );
}

const actionLabels = {
  CREATE: "District created",
  LINK: "Assignment",
  UNLINK: "Assignment ended",
  PREVIEW: "Review",
  EXPORT: "Export",
  DELETE_DATA: "Data deletion",
  RENAME: "Rename",
  ARCHIVE: "Archive",
  RESTORE: "Restore",
  TERMINATE: "Termination",
  INVITE: "Invitation",
  CANCEL_INVITE: "Invitation canceled",
  ACCEPT_INVITE: "Invitation accepted",
};

function NameForm({
  label,
  submit,
  onSubmit,
}: {
  label: string;
  submit: string;
  onSubmit: (name: string) => void;
}) {
  return (
    <form
      className="space-y-3 py-3"
      onSubmit={(event) => {
        event.preventDefault();
        onSubmit(String(new FormData(event.currentTarget).get("name")));
        event.currentTarget.reset();
      }}
    >
      <label className="label block">
        {label}
        <input name="name" className={entry} required maxLength={INPUT_LIMITS.districtName} />
      </label>
      <Button variant="outline">{submit}</Button>
    </form>
  );
}

function Confirmation({
  phrase,
  submit,
  onSubmit,
  destructive = false,
  subject,
}: {
  phrase: string;
  submit: string;
  onSubmit: (value: string) => void;
  destructive?: boolean;
  subject?: string;
}) {
  const [value, setValue] = useState("");
  return (
    <form
      className="space-y-3"
      onSubmit={(event) => {
        event.preventDefault();
        if (value === phrase) onSubmit(value);
      }}
    >
      <label className="label block">
        Type {phrase}
        {subject && " to end access for " + subject}
        <input
          className={entry}
          required
          autoComplete="off"
          value={value}
          maxLength={phrase.length}
          onChange={(event) => setValue(event.target.value)}
        />
      </label>
      <Button variant={destructive ? "destructive" : "outline"} disabled={value !== phrase}>
        {submit}
      </Button>
    </form>
  );
}

function TeacherAssignment({ district, apply }: { district: District; apply: Apply }) {
  const [teacher, setTeacher] = useState<Teacher>();
  const [pending, start] = useTransition();
  const [error, setError] = useState(false);
  const account = teacher?.account;
  return (
    <section className="space-y-3">
      <h3 className={heading}>Add or transfer a teacher</h3>
      <p>
        Choose the destination district above. Use the teacher’s primary email to find their account or invite
        a new teacher.
      </p>
      <form
        className="flex flex-wrap items-end gap-2"
        onSubmit={(event) => {
          event.preventDefault();
          const email = String(new FormData(event.currentTarget).get("email"));
          setTeacher(undefined);
          setError(false);
          start(async () => {
            try {
              const result = await lookupTeacherAction(email);
              if (result.success) setTeacher(result.teacher);
              else setError(true);
            } catch {
              setError(true);
            }
          });
        }}
      >
        <label className="label min-w-0 flex-auto">
          Teacher email
          <input
            className={entry}
            type="email"
            name="email"
            required
            autoComplete="off"
            disabled={pending}
            maxLength={INPUT_LIMITS.accountEmail}
            onChange={() => {
              setTeacher(undefined);
              setError(false);
            }}
          />
        </label>
        <Button variant="outline" disabled={pending}>
          {pending ? "Finding…" : "Find teacher"}
        </Button>
      </form>
      {error && (
        <p role="alert" className="text-danger">
          Could not verify the account. Check the primary email and try again.
        </p>
      )}
      {teacher && (
        <div className="space-y-3 border-l-2 border-fg bg-well p-4">
          <strong>
            {account?.name ?? "New teacher"} · {teacher.email}
          </strong>
          {account?.source?.id === district.id ? (
            <p>Already assigned to this district.</p>
          ) : (
            <>
              <p>
                {account
                  ? (account.source?.name ?? (account.workspaceId ? "Independent" : "No workspace"))
                  : "New invitation"}{" "}
                → {district.name}
              </p>
              <p>
                {account?.source
                  ? "Access to the former district ends immediately. All records stay there."
                  : account
                    ? "The independent workspace stays separate and will be available again when this assignment ends."
                    : "Clerk will email a seven-day invitation. The verified account starts in this district on first use."}{" "}
                The new workspace starts empty.
              </p>
              <Confirmation
                phrase={district.name}
                submit={!account ? "Send invitation" : account.source ? "Transfer teacher" : "Assign teacher"}
                onSubmit={(confirmation) =>
                  account
                    ? apply(
                        () =>
                          changeMembershipAction({
                            ...account,
                            email: teacher.email,
                            destination: district,
                            confirmation,
                          }),
                        "Teacher assigned to a fresh workspace."
                      )
                    : apply(
                        () => inviteTeacherAction(district.id, confirmation, teacher.email),
                        "Invitation sent."
                      )
                }
              />
            </>
          )}
        </div>
      )}
    </section>
  );
}

function MemberList({
  district,
  members,
  apply,
  destinations,
}: {
  district: District;
  destinations: District[];
  members: Details["members"];
  apply: Apply;
}) {
  const active = members.filter((row) => !row.closedAt).length;
  return (
    <section className="space-y-2">
      <h3 className={heading}>
        Workspaces · {active} active · {members.length - active} retained
      </h3>
      {!members.length && <p>No district workspaces yet.</p>}
      <ul className="divide-y divide-line">
        {members.map((member) => (
          <li key={member.id} className="py-3">
            <strong>{member.label}</strong>
            <p>
              {member.closedAt ? "Retained" : "Active"} · {date(member.createdAt)} –{" "}
              {member.closedAt ? date(member.closedAt) : "present"}
            </p>
            <p className="text-fg-2">
              {member._count.classGroups} classes · {member._count.rosterStudents} students ·{" "}
              {member._count.evidenceRecords} evidence records · {member._count.evidencePhotos} photos
            </p>
            {!member.closedAt && member.email && destinations.length > 0 && (
              <DirectTransfer district={district} destinations={destinations} member={member} apply={apply} />
            )}
            {!member.closedAt && (
              <details>
                <summary className={summary}>End assignment</summary>
                <p className="mb-3">
                  The teacher returns to an independent workspace. This district keeps all records.
                </p>
                <Confirmation
                  phrase={district.name}
                  subject={member.label}
                  destructive
                  submit="End teacher access"
                  onSubmit={(confirmation) =>
                    apply(
                      () =>
                        changeMembershipAction({
                          source: district,
                          destination: null,
                          workspaceId: member.id,
                          targetClerkUserId: member.targetClerkUserId,
                          confirmation,
                        }),
                      "Assignment ended. Records retained."
                    )
                  }
                />
              </details>
            )}
          </li>
        ))}
      </ul>
    </section>
  );
}

function DirectTransfer({
  district,
  destinations,
  member,
  apply,
}: {
  district: District;
  destinations: District[];
  member: Details["members"][number];
  apply: Apply;
}) {
  const [id, select] = useState("");
  const destination = destinations.find((item) => item.id === id);
  return (
    <details>
      <summary className={summary}>Transfer to another district</summary>
      <label className="label block">
        Destination for {member.label}
        <select className={entry} value={id} onChange={(event) => select(event.target.value)}>
          <option value="">Choose destination</option>
          {destinations.map((item) => (
            <option key={item.id} value={item.id}>
              {item.name}
            </option>
          ))}
        </select>
      </label>
      {destination && (
        <>
          <p className="my-3">
            Access to {district.name} ends immediately. All records stay there. {destination.name} starts
            empty.
          </p>
          <Confirmation
            key={destination.id}
            phrase={destination.name}
            submit="Confirm transfer"
            onSubmit={(confirmation) =>
              apply(
                () =>
                  changeMembershipAction({
                    source: district,
                    destination: { id, name: destination.name },
                    workspaceId: member.id,
                    email: member.email,
                    targetClerkUserId: member.targetClerkUserId,
                    confirmation,
                  }),
                "Teacher transferred. Records retained."
              )
            }
          />
        </>
      )}
    </details>
  );
}

function Counts({ counts }: { counts: DistrictReview["counts"] }) {
  return (
    <>
      {counts.classGroupCount} classes · {counts.rosterStudentCount} students · {counts.evidenceRecordCount}{" "}
      evidence records · {counts.evidencePhotoCount} photos
    </>
  );
}

function ReviewedOperations({
  review,
  archived,
  apply,
}: {
  review: DistrictReview;
  archived: boolean;
  apply: Apply;
}) {
  const [exportText, setExportText] = useState("");
  const [action, choose] = useState<DistrictMutation | "">("");
  const { counts, workspaceIds, name } = review;
  const operations = {
    DELETE_DATA: [
      "DELETE",
      "Permanently delete data",
      "Erase classes, students, evidence and photos in all listed workspaces. Teacher access, assignments and pending invitations continue.",
    ],
    ARCHIVE: [
      "ARCHIVE",
      "Archive district",
      "End teacher access and cancel pending invitations. Teachers return to independent workspaces. District records remain available for export and deletion.",
    ],
    RESTORE: [
      "RESTORE",
      "Restore district",
      "Allow new assignments again. Former teachers will not regain access to retained records.",
    ],
    TERMINATE: [
      "TERMINATE",
      "Terminate district",
      "End all assignments, cancel invitations and permanently erase all active and retained district workspaces, classes, students, evidence and photos. Current teachers return to independent workspaces. Only district identity and audit history remain.",
    ],
  };
  return (
    <div className="space-y-4">
      <p className="bg-well p-4">
        <strong>
          {name} · {review.activeCount} active · {workspaceIds.length - review.activeCount} retained ·{" "}
          {review.invitationCount} pending invitations
        </strong>
        <br />
        <Counts counts={counts} />
        <br />
        Includes archived classes and students. Review valid for 10 minutes or until data changes.
      </p>
      {workspaceIds.length > 0 && (
        <form method="post" action={routes.districtExport} className="space-y-3">
          <h3 className={heading}>Export district data</h3>
          <p>
            This unencrypted ZIP includes private records and photos. Save it only in an approved location.
          </p>
          <input type="hidden" name="districtId" value={review.id} />
          <input type="hidden" name="previewId" value={review.previewId} />
          <label className="label block">
            Type EXPORT {name}
            <input
              className={entry}
              required
              name="confirmation"
              autoComplete="off"
              value={exportText}
              maxLength={INPUT_LIMITS.districtName + 7}
              onChange={(event) => setExportText(event.target.value)}
            />
          </label>
          <Button variant="outline" disabled={exportText !== "EXPORT " + name}>
            Download district ZIP
          </Button>
        </form>
      )}
      <label className="label block border-t border-line pt-4">
        Change district status or data
        <select
          className={entry}
          value={action}
          onChange={(event) => choose(event.target.value as DistrictMutation)}
        >
          <option value="">Choose an operation</option>
          {archived ? (
            <option value="RESTORE">Restore district</option>
          ) : (
            <option value="ARCHIVE">Archive district</option>
          )}
          {Object.values(counts).some(Boolean) && (
            <option value="DELETE_DATA">Delete data and keep access</option>
          )}
          <option value="TERMINATE">Terminate and erase district</option>
        </select>
      </label>
      {action && (
        <div className="space-y-3">
          <p>{operations[action][2]} Teacher sign-ins and other workspaces are unaffected.</p>
          {(action === "DELETE_DATA" || action === "TERMINATE") && (
            <p className="font-semibold text-danger">This cannot be undone.</p>
          )}
          <Confirmation
            key={action}
            phrase={operations[action][0] + " " + name}
            submit={operations[action][1]}
            destructive={action !== "RESTORE"}
            onSubmit={(confirmation) => {
              const input = { districtId: review.id, previewId: review.previewId, confirmation };
              if (action === "DELETE_DATA")
                apply(() => deleteDistrictDataAction(input), "Records erased. Assignments kept.");
              else apply(() => districtLifecycleAction(input, action), "District status updated.");
            }}
          />
        </div>
      )}
    </div>
  );
}
