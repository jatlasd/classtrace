"use client";

import { Building2, ChevronRight, Plus, ArrowLeft, RefreshCw } from "lucide-react";
import { EmptyRecord, RecordNavigation } from "./record-navigation";
import { useEffect, useRef, useState, useTransition } from "react";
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
  const [query, search] = useState("");
  const [creating, create] = useState(false);
  const [section, show] = useState("Teachers");
  const [task, choose] = useState<DistrictMutation | "EXPORT">("EXPORT");
  const [id, select] = useState("");
  const [details, setDetails] = useState<Details>();
  const [review, setReview] = useState<DistrictReview>();
  const [history, setHistory] = useState<History>();
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const [pending, start] = useTransition();
  const [version, setVersion] = useState(0);

  const title = useRef<HTMLHeadingElement>(null);
  useEffect(() => {
    if (version || creating) title.current?.focus({ preventScroll: true });
  }, [version, creating]);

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
    show("Teachers");
    setDetails(undefined);
    setHistory(undefined);
    if (!districtId) return;
    const result = await districtDetailsAction(districtId);
    if (!result.success) return setError(result.error);
    setDetails(result.details);
    if (result.details.terminatedAt) {
      show("Activity");
      const log = await districtHistoryAction(districtId);
      if (log.success) setHistory(log.history);
      else setError(log.error);
    }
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
  const visible = districts.filter((item) => item.name.toLowerCase().includes(query.trim().toLowerCase()));
  const hasRecords = details?.members.some((member) => Object.values(member._count).some(Boolean));
  const active = details?.members.filter((member) => !member.closedAt).length ?? 0;
  function open(next: string, creating = false) {
    select(next);
    create(creating);
    run(() => load(next));
    if (!next && !creating) requestAnimationFrame(() => document.getElementById("district-search")?.focus());
  }
  function activity(before?: string) {
    run(async () => {
      const result = await districtHistoryAction(id, before);
      if (!result.success) return setError(result.error);
      setHistory({
        ...result.history,
        entries: [...(before && history ? history.entries : []), ...result.history.entries],
      });
    });
  }
  function preview(action: DistrictMutation | "EXPORT") {
    choose(action);
    run(async () => {
      const result = await reviewDistrictAction(id);
      if (!result.success) return setError(result.error);
      setDetails(result.details);
      setReview(result.review);
      setHistory(undefined);
    });
  }
  return (
    <fieldset
      disabled={pending}
      className="grid min-w-0 items-start gap-8 text-sm leading-relaxed [overflow-wrap:anywhere] lg:grid-cols-[minmax(300px,34%)_minmax(0,1fr)] lg:gap-12"
    >
      <section className={id || creating ? "hidden lg:block" : ""}>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h1 className="font-editorial text-4xl">Districts</h1>
          <Button variant="solid" onClick={() => open("", true)}>
            <Plus aria-hidden />
            New district
          </Button>
        </div>
        <input
          type="search"
          className="field mt-5"
          id="district-search"
          aria-label="Search districts"
          placeholder="Search districts"
          value={query}
          onChange={(e) => search(e.target.value)}
        />
        <ul className="mt-4 max-h-[62dvh] divide-y divide-line overflow-y-auto border-y border-line">
          {visible.map((item) => (
            <li key={item.id}>
              <button
                className="focus-ring flex w-full cursor-pointer items-center gap-3 px-3 py-4 text-left hover:bg-live-soft aria-pressed:bg-well"
                aria-pressed={item.id === id}
                aria-label={
                  item.name +
                  " " +
                  (item.terminatedAt ? "Terminated" : item.archivedAt ? "Archived" : "Active")
                }
                onClick={() => open(item.id)}
              >
                <Building2 aria-hidden className="size-5 shrink-0" />
                <span className="min-w-0 flex-1">
                  <strong className="block text-[16px] text-fg">{item.name}</strong>
                  <span className="text-xs text-fg-2">
                    {item.terminatedAt ? "Terminated" : item.archivedAt ? "Archived" : "Active"}
                  </span>
                </span>
                <ChevronRight className="size-4 shrink-0" aria-hidden />
              </button>
            </li>
          ))}
        </ul>
        {!visible.length && (
          <p className="py-4">
            {districts.length
              ? "No matching districts."
              : "Create your first district to start adding teachers."}
          </p>
        )}
      </section>
      <div className="min-w-0 space-y-4">
        {(id || creating) && (
          <Button className="lg:hidden" variant="outline" onClick={() => open("")}>
            <ArrowLeft aria-hidden />
            All districts
          </Button>
        )}
        {error && (
          <p className="border-l-2 border-danger bg-danger-soft p-3 text-danger" role="alert">
            {error}
          </p>
        )}
        <p role="status" className="bg-well p-3 empty:hidden">
          {pending ? "Loading…" : message}
        </p>
        {creating ? (
          <section>
            <h2 ref={title} tabIndex={-1} className="font-display text-2xl font-semibold outline-none">
              Create district
            </h2>
            <NameForm
              label="New district name"
              submit="Create district"
              onSubmit={(name) =>
                run(async () => {
                  const result = await createDistrictAction(name);
                  if (!result.success) return setError(result.error);
                  search("");
                  create(false);
                  select(result.district.id);
                  await load(result.district.id);
                  setMessage("District created. Choose Add teacher to get started.");
                })
              }
            />
            <Button variant="link" onClick={() => open("")}>
              Cancel
            </Button>
          </section>
        ) : !id ? (
          <EmptyRecord title="Select a district">
            Choose a district to manage teachers, review records or see recent activity.
          </EmptyRecord>
        ) : details && current ? (
          <section key={version} className="space-y-5">
            <div className="flex items-start justify-between gap-3">
              <div>
                <h2 ref={title} tabIndex={-1} className="font-display text-3xl font-semibold outline-none">
                  {details.name}
                </h2>
                <p className="mt-1 text-fg-2">
                  {details.terminatedAt
                    ? "Terminated"
                    : details.archivedAt
                      ? "Archived"
                      : active + " active " + (active === 1 ? "teacher" : "teachers")}
                  {!details.terminatedAt && (
                    <>
                      {" "}
                      · {details.members.length - active} retained · {details.invitations.length} invited
                    </>
                  )}
                </p>
              </div>
              <Button variant="outline" size="icon" aria-label="Refresh district" onClick={() => open(id)}>
                <RefreshCw aria-hidden />
              </Button>
            </div>
            {details.terminatedAt && (
              <p>
                Terminated on {date(details.terminatedAt)}. Only district identity and audit history remain.
              </p>
            )}
            <RecordNavigation
              items={
                details.terminatedAt ? ["Activity"] : ["Teachers", "Data & status", "Activity", "Settings"]
              }
              current={section === "Add teacher" ? "Teachers" : section}
              onChange={(next) => {
                show(next);
                setReview(undefined);
                setError("");
                setMessage("");
                if (next === "Activity") activity();
              }}
            />
            {section === "Settings" && !details.terminatedAt && (
              <NameForm
                label="Updated district name"
                submit="Rename district"
                onSubmit={(name) =>
                  apply(() => renameDistrictAction(id, details.name, name), "District renamed.")
                }
              />
            )}
            {section === "Add teacher" && !details.terminatedAt && !details.archivedAt && (
              <div className="space-y-3">
                <Button variant="link" onClick={() => show("Teachers")}>
                  <ArrowLeft aria-hidden />
                  Back to teachers
                </Button>
                <TeacherAssignment district={current} apply={apply} />
              </div>
            )}
            {section === "Teachers" && !details.terminatedAt && (
              <>
                {details.archivedAt && (
                  <p>Archived on {date(details.archivedAt)}. Teachers no longer have access.</p>
                )}
                {details.invitations.length > 0 && (
                  <section>
                    <h3 className={heading}>Pending invitations</h3>
                    <ul className="divide-y divide-line">
                      {details.invitations.map((invite) => (
                        <li
                          key={invite.id}
                          className="flex flex-wrap items-center justify-between gap-2 py-2"
                        >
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
                  onAdd={
                    details.archivedAt
                      ? undefined
                      : () => {
                          setMessage("");
                          setError("");
                          show("Add teacher");
                        }
                  }
                  destinations={districts.filter(
                    (item) => item.id !== id && !item.archivedAt && !item.terminatedAt
                  )}
                  district={current}
                  members={details.members}
                  apply={apply}
                />
              </>
            )}
            {section === "Data & status" &&
              !details.terminatedAt &&
              (review ? (
                <>
                  <Button variant="link" onClick={() => setReview(undefined)}>
                    <ArrowLeft aria-hidden />
                    All operations
                  </Button>
                  <ReviewedOperations key={review.previewId} review={review} action={task} apply={apply} />
                  <details>
                    <summary className={summary}>Included workspaces ({details.members.length})</summary>
                    <ul>
                      {details.members.map((member) => (
                        <li className="border-t border-line py-2" key={member.id}>
                          {member.label} · {member.closedAt ? "Retained" : "Active"} ·{" "}
                          {member._count.rosterStudents} students
                        </li>
                      ))}
                    </ul>
                  </details>
                </>
              ) : (
                <section>
                  <p className="mb-3 text-fg-2">
                    Verify the district’s request and your authority. Each operation starts with a review of
                    active and retained workspaces.
                  </p>
                  {!hasRecords && (
                    <p className="mb-3 text-sm font-semibold">
                      {details.members.length
                        ? "There are no saved records to delete."
                        : "There are no workspaces to export or records to delete."}
                    </p>
                  )}
                  <ul className="divide-y divide-line">
                    {(
                      [
                        "EXPORT",
                        details.archivedAt ? "RESTORE" : "ARCHIVE",
                        "DELETE_DATA",
                        "TERMINATE",
                      ] as const
                    ).map((action) => (
                      <li key={action}>
                        <button
                          disabled={
                            (action === "EXPORT" && !details.members.length) ||
                            (action === "DELETE_DATA" && !hasRecords)
                          }
                          className="focus-ring flex w-full cursor-pointer items-center justify-between gap-3 py-4 text-left hover:bg-live-soft disabled:cursor-default disabled:opacity-60"
                          onClick={() => preview(action)}
                        >
                          <span>
                            <strong
                              className={
                                action === "TERMINATE" || action === "DELETE_DATA" ? "text-danger" : ""
                              }
                            >
                              {action === "EXPORT" ? "Export district data" : operations[action][1]}
                            </strong>
                            <span className="mt-1 block text-fg-2">
                              {action === "EXPORT"
                                ? "Download all saved records and photos in one ZIP."
                                : operations[action][3]}
                            </span>
                          </span>
                          <ChevronRight className="size-5 shrink-0" aria-hidden />
                        </button>
                      </li>
                    ))}
                  </ul>
                </section>
              ))}
            {section === "Activity" && (
              <section>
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
                            {row.workspaceCount} {row.workspaceCount === 1 ? "workspace" : "workspaces"}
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

                {history?.next && (
                  <Button variant="outline" onClick={() => activity(history.next)}>
                    Show older activity
                  </Button>
                )}
                {history && !history.entries.length && <p>No activity recorded.</p>}
              </section>
            )}
          </section>
        ) : (
          error && (
            <Button variant="outline" onClick={() => open(id)}>
              Retry
            </Button>
          )
        )}
      </div>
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
      <p>Use a primary email to find an existing account or send an invitation to join {district.name}.</p>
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
  onAdd,
  district,
  members,
  apply,
  destinations,
}: {
  district: District;
  destinations: District[];
  members: Details["members"];
  onAdd?: () => void;
  apply: Apply;
}) {
  const [filter, setFilter] = useState("");
  const [expanded, expand] = useState("");
  const matching = members.filter((row) => row.label.toLowerCase().includes(filter.trim().toLowerCase()));
  return (
    <section className="space-y-2">
      <div className="flex flex-wrap items-center gap-2">
        {members.length > 0 && (
          <input
            className="field min-w-0 flex-1 basis-40"
            aria-label="Find a teacher"
            type="search"
            placeholder="Find a teacher"
            value={filter}
            onChange={(e) => {
              setFilter(e.target.value);
              expand("");
            }}
          />
        )}
        {onAdd && (
          <Button variant="solid" onClick={onAdd}>
            <Plus aria-hidden />
            Add teacher
          </Button>
        )}
      </div>
      {!matching.length && (
        <p className="py-4">{members.length ? "No matching teachers." : "No district workspaces yet."}</p>
      )}
      <ul className="divide-y divide-line">
        {matching.map((member) => (
          <li key={member.id}>
            <button
              aria-expanded={expanded === member.id}
              className="focus-ring flex w-full cursor-pointer items-center justify-between gap-3 py-4 text-left hover:bg-live-soft"
              onClick={() => expand(expanded === member.id ? "" : member.id)}
            >
              <span>
                <strong className="block">{member.label}</strong>
                <span className="text-fg-2">
                  {member._count.classGroups} classes · {member._count.rosterStudents} students ·{" "}
                  {member._count.evidenceRecords} evidence records · {member._count.evidencePhotos} photos
                </span>
              </span>
              <span className="flex shrink-0 items-center gap-1 text-xs font-semibold">
                {member.closedAt ? "Retained" : "Active"}
                <ChevronRight
                  aria-hidden
                  className={expanded === member.id ? "size-4 rotate-90" : "size-4"}
                />
              </span>
            </button>
            {expanded === member.id && (
              <div className="bg-live-soft p-4">
                <p>
                  Assigned {date(member.createdAt)}
                  {member.closedAt && " · Ended " + date(member.closedAt)}
                </p>
                {!member.closedAt && member.email && destinations.length > 0 && (
                  <DirectTransfer
                    district={district}
                    destinations={destinations}
                    member={member}
                    apply={apply}
                  />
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
              </div>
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

const operations = {
  DELETE_DATA: [
    "DELETE",
    "Permanently delete data",
    "Erase classes, students, evidence and photos in all listed workspaces. Teacher access, assignments and pending invitations continue.",
    "Erase saved records and keep assignments in place.",
  ],
  ARCHIVE: [
    "ARCHIVE",
    "Archive district",
    "End teacher access and cancel pending invitations. Teachers return to independent workspaces. District records remain available for export and deletion.",
    "End access and keep the records. You can reopen the district later.",
  ],
  RESTORE: [
    "RESTORE",
    "Restore district",
    "Allow new assignments again. Former teachers will not regain access to retained records.",
    "Reopen the district for new assignments.",
  ],
  TERMINATE: [
    "TERMINATE",
    "Terminate district",
    "End all assignments, cancel invitations and permanently erase all active and retained district workspaces, classes, students, evidence and photos. Current teachers return to independent workspaces. Only district identity and audit history remain.",
    "End access and permanently erase all district workspaces.",
  ],
};
function ReviewedOperations({
  review,
  action,
  apply,
}: {
  review: DistrictReview;
  action: DistrictMutation | "EXPORT";
  apply: Apply;
}) {
  const [exportText, setExportText] = useState("");
  const { counts, workspaceIds, name } = review;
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
      {action === "EXPORT" && (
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
      {action !== "EXPORT" && (
        <div className="space-y-3">
          <h3 className={heading}>
            {action === "DELETE_DATA" ? "Delete all saved records?" : operations[action][1] + "?"}
          </h3>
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
