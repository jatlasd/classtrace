"use client";

import { ChevronLeft, ChevronRight, Database, KeyRound, Search, ShieldAlert } from "lucide-react";
import { RecordNavigation, EmptyRecord } from "./record-navigation";
import { type FormEvent, useEffect, useRef, useState, useTransition } from "react";
import {
  deleteOperatorClerkUserAction,
  deleteOperatorWorkspaceDataAction,
  listOperatorAccountsAction,
  seedOperatorDemoWorkspaceAction,
} from "@/actions/operator";
import { INPUT_LIMITS } from "@/lib/validation/input-limits";
import { Button } from "@/components/ui/button";
import type {
  ListOperatorAccountsResult,
  OperatorAccount,
  OperatorDirectoryPage,
} from "@/lib/operator/operator-accounts";

type Operation = "directory" | "demo-seed" | "workspace-delete" | "clerk-delete" | null;

type ConsoleMessage = {
  tone: "error" | "success" | "warning";
  text: string;
};

function formatDate(value: string | null, includeTime = true): string {
  if (!value) return "Never";
  return new Intl.DateTimeFormat(undefined, {
    dateStyle: "medium",
    ...(includeTime ? { timeStyle: "short" } : {}),
  }).format(new Date(value));
}

function DetailRow({ label, value }: { label: string; value: string }) {
  return (
    <div className="grid grid-cols-[minmax(0,2fr)_minmax(0,3fr)] gap-2 border-t border-line py-3 sm:grid-cols-[190px_minmax(0,1fr)] sm:gap-5">
      <dt className="label text-fg-3">{label}</dt>
      <dd className="min-w-0 break-words text-sm font-medium text-fg [overflow-wrap:anywhere]">{value}</dd>
    </div>
  );
}

function CountCell({ label, value }: { label: string; value: number }) {
  return (
    <div className="min-w-0 border-l border-line px-2 py-4 first:border-0 first:pl-0 last:pr-0 sm:px-4">
      <p className="text-2xl font-semibold tabular-nums text-fg">{value}</p>
      <p className="mt-1 text-xs font-medium text-fg-2">{label}</p>
    </div>
  );
}

function hasWorkspaceData(account: OperatorAccount): boolean {
  const counts = account.classTrace?.counts;
  return Boolean(
    counts && (counts.classGroups > 0 || counts.rosterStudents > 0 || counts.evidenceRecords > 0)
  );
}

function DirectoryList({
  directory,
  selectedAccountId,
  disabled,
  onSelect,
}: {
  directory: OperatorDirectoryPage;
  selectedAccountId: string | null;
  disabled: boolean;
  onSelect: (account: OperatorAccount) => void;
}) {
  if (directory.accounts.length === 0) {
    return (
      <p className="mt-5 border-y border-line py-5 text-sm text-fg-2">No Clerk users match this filter.</p>
    );
  }

  return (
    <ul className="mt-4 max-h-[58dvh] overflow-y-auto divide-y divide-line border-y border-line">
      {directory.accounts.map((account) => {
        const selected = account.clerkUserId === selectedAccountId;

        return (
          <li key={account.clerkUserId}>
            <button
              type="button"
              aria-pressed={selected}
              disabled={disabled}
              onClick={() => onSelect(account)}
              className="focus-ring flex w-full cursor-pointer items-center gap-3 px-3 py-3 text-left hover:bg-live-soft aria-pressed:bg-well"
            >
              <span
                className="flex size-9 shrink-0 items-center justify-center rounded-full border border-line bg-plate font-semibold"
                aria-hidden
              >
                {account.displayName.charAt(0)}
              </span>
              <span className="min-w-0 flex-1">
                <span className="block font-semibold">{account.displayName}</span>
                <span className="block text-sm text-fg-2">{account.email}</span>
                <span className="mt-1 block text-xs font-medium text-fg-2">
                  {account.classTrace?.workspaceId
                    ? (account.classTrace.districtName ?? "Independent")
                    : "No workspace"}
                </span>
              </span>
              <span className="sr-only">View account</span>
              <ChevronRight className="size-4 shrink-0" aria-hidden />
            </button>
          </li>
        );
      })}
    </ul>
  );
}

export function OperatorConsole({ initialDirectory }: { initialDirectory: ListOperatorAccountsResult }) {
  const [filter, setFilter] = useState(initialDirectory.success ? initialDirectory.directory.query : "");
  const [directory, setDirectory] = useState<OperatorDirectoryPage | null>(
    initialDirectory.success ? initialDirectory.directory : null
  );
  const [account, setAccount] = useState<OperatorAccount | null>(null);
  const [seedConfirmationOpen, setSeedConfirmationOpen] = useState(false);
  const [seedConfirmation, setSeedConfirmation] = useState("");
  const [workspaceConfirmation, setWorkspaceConfirmation] = useState("");
  const [clerkConfirmation, setClerkConfirmation] = useState("");
  const [message, setMessage] = useState<ConsoleMessage | null>(
    initialDirectory.success ? null : { tone: "error", text: initialDirectory.error }
  );
  const [operation, setOperation] = useState<Operation>(null);
  const [isPending, startTransition] = useTransition();

  const [section, setSection] = useState("Overview");
  const accountHeading = useRef<HTMLHeadingElement>(null);
  const messageRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (message) messageRef.current?.focus();
    else if (account) accountHeading.current?.focus();
  }, [account, message]);

  const normalizedTargetEmail = account?.email.trim().toLowerCase() ?? "";
  const workspaceConfirmed = workspaceConfirmation.trim().toLowerCase() === normalizedTargetEmail;
  const clerkConfirmed = clerkConfirmation.trim().toLowerCase() === normalizedTargetEmail;
  const seedRequiresEmail = account ? hasWorkspaceData(account) : false;
  const seedConfirmed = !seedRequiresEmail || seedConfirmation.trim().toLowerCase() === normalizedTargetEmail;

  function replaceDirectoryAccount(nextAccount: OperatorAccount): void {
    setDirectory((current) =>
      current
        ? {
            ...current,
            accounts: current.accounts.map((candidate) =>
              candidate.clerkUserId === nextAccount.clerkUserId ? nextAccount : candidate
            ),
          }
        : current
    );
  }

  function clearConfirmationState(): void {
    setSeedConfirmationOpen(false);
    setSeedConfirmation("");
    setWorkspaceConfirmation("");
    setClerkConfirmation("");
  }

  function loadDirectory(query: string, offset: number): void {
    setMessage(null);
    setAccount(null);
    clearConfirmationState();
    setOperation("directory");
    startTransition(async () => {
      const result = await listOperatorAccountsAction({ query, offset });
      if (!result.success) {
        setMessage({ tone: "error", text: result.error });
        setOperation(null);
        return;
      }
      setDirectory(result.directory);
      setOperation(null);
    });
  }

  function handleFilter(event: FormEvent<HTMLFormElement>): void {
    event.preventDefault();
    loadDirectory(filter, 0);
  }

  function handleSelect(nextAccount: OperatorAccount): void {
    setMessage(null);
    clearConfirmationState();
    setSection("Overview");
    setAccount(nextAccount);
  }

  function handleSeedDemo(event: FormEvent<HTMLFormElement>): void {
    event.preventDefault();
    if (!account) return;
    setMessage(null);
    setOperation("demo-seed");

    startTransition(async () => {
      const result = await seedOperatorDemoWorkspaceAction({
        targetClerkUserId: account.clerkUserId,
        confirmationEmail: seedConfirmation,
      });
      if (!result.success) {
        setMessage({ tone: "error", text: result.error });
        setOperation(null);
        return;
      }

      setAccount(result.account);
      replaceDirectoryAccount(result.account);
      clearConfirmationState();
      setMessage({
        tone: "success",
        text: `Demo workspace loaded: ${result.counts.classGroups} classes, ${result.counts.rosterStudents} students, ${result.counts.evidenceRecords} evidence records, and ${result.counts.photos} photos.`,
      });
      setOperation(null);
    });
  }

  function handleWorkspaceDelete(event: FormEvent<HTMLFormElement>): void {
    event.preventDefault();
    if (!account) return;
    setMessage(null);
    setOperation("workspace-delete");

    startTransition(async () => {
      const result = await deleteOperatorWorkspaceDataAction({
        targetClerkUserId: account.clerkUserId,
        confirmationEmail: workspaceConfirmation,
      });
      if (!result.success) {
        setMessage({ tone: "error", text: result.error });
        setOperation(null);
        return;
      }

      const nextAccount = { ...account, classTrace: null };
      setAccount(nextAccount);
      replaceDirectoryAccount(nextAccount);
      clearConfirmationState();
      setMessage({
        tone: "success",
        text: `ClassTrace data deleted: ${result.deletedCounts.classGroups} classes, ${result.deletedCounts.rosterStudents} students, and ${result.deletedCounts.evidenceRecords} evidence records. The Clerk user still exists.`,
      });
      setOperation(null);
    });
  }

  function handleClerkDelete(event: FormEvent<HTMLFormElement>): void {
    event.preventDefault();
    if (!account) return;
    setMessage(null);
    setOperation("clerk-delete");

    startTransition(async () => {
      const result = await deleteOperatorClerkUserAction({
        targetClerkUserId: account.clerkUserId,
        confirmationEmail: clerkConfirmation,
      });
      if (!result.success) {
        if (result.clerkUserDeleted) {
          setDirectory((current) =>
            current
              ? {
                  ...current,
                  accounts: current.accounts.filter(
                    (candidate) => candidate.clerkUserId !== account.clerkUserId
                  ),
                  totalCount: Math.max(0, current.totalCount - 1),
                }
              : current
          );
          setAccount(null);
          setClerkConfirmation("");
          setMessage({ tone: "warning", text: result.error });
        } else {
          setMessage({ tone: "error", text: result.error });
        }
        setOperation(null);
        return;
      }

      setDirectory((current) =>
        current
          ? {
              ...current,
              accounts: current.accounts.filter((candidate) => candidate.clerkUserId !== account.clerkUserId),
              totalCount: Math.max(0, current.totalCount - 1),
            }
          : current
      );
      setAccount(null);
      clearConfirmationState();
      setMessage({
        tone: "success",
        text: "Clerk user deleted. Select another account when ready.",
      });
      setOperation(null);
    });
  }

  const messageClassName =
    message?.tone === "error"
      ? "border-danger bg-danger-soft text-danger"
      : message?.tone === "warning"
        ? "border-live-bright bg-live-soft text-fg"
        : "border-fg bg-well text-fg";

  return (
    <div className="grid items-start gap-8 [overflow-wrap:anywhere] lg:grid-cols-[minmax(300px,34%)_minmax(0,1fr)] lg:gap-12">
      <section className={account ? "hidden lg:block" : ""} aria-labelledby="account-directory-heading">
        <h1 id="account-directory-heading" className="font-editorial text-4xl">
          User directory
        </h1>
        <form className="mt-5 flex items-end gap-2" onSubmit={handleFilter}>
          <div className="min-w-0 flex-1">
            <label htmlFor="operator-account-filter" className="sr-only">
              Name or email
            </label>
            <input
              id="operator-account-filter"
              type="search"
              autoComplete="off"
              value={filter}
              onChange={(event) => {
                setFilter(event.target.value);
                setAccount(null);
                clearConfirmationState();
              }}
              className="field mt-1.5"
              placeholder="Search name or email"
              maxLength={INPUT_LIMITS.operatorDirectoryQuery}
              disabled={isPending}
            />
          </div>
          <Button
            type="submit"
            className="size-11"
            aria-label="Filter users"
            variant="solid"
            disabled={isPending}
          >
            <Search aria-hidden="true" />
            <span className="sr-only">{isPending ? "Loading…" : "Filter users"}</span>
          </Button>
        </form>

        {directory ? (
          <>
            <DirectoryList
              directory={directory}
              selectedAccountId={account?.clerkUserId ?? null}
              disabled={isPending}
              onSelect={handleSelect}
            />
            <div className="mt-4 flex flex-wrap items-center justify-between gap-3 text-xs text-fg-2">
              <p>
                {directory.totalCount === 0
                  ? "0 users"
                  : `Showing ${directory.offset + 1}–${Math.min(directory.offset + directory.limit, directory.totalCount)} of ${directory.totalCount} users`}
              </p>
              <div className="flex gap-2">
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  disabled={isPending || !directory.hasPreviousPage}
                  onClick={() =>
                    loadDirectory(directory.query, Math.max(0, directory.offset - directory.limit))
                  }
                >
                  <ChevronLeft aria-hidden="true" />
                  Previous
                </Button>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  disabled={isPending || !directory.hasNextPage}
                  onClick={() => loadDirectory(directory.query, directory.offset + directory.limit)}
                >
                  Next
                  <ChevronRight aria-hidden="true" />
                </Button>
              </div>
            </div>
          </>
        ) : null}
      </section>

      <div className="min-w-0 space-y-4">
        {message ? (
          <div
            tabIndex={-1}
            ref={messageRef}
            role={message.tone === "error" ? "alert" : "status"}
            className={`scroll-mt-8 rounded-md border-l-2 px-4 py-3 text-sm leading-relaxed ${messageClassName}`}
          >
            {message.text}
          </div>
        ) : null}

        {account ? (
          <div className="space-y-5">
            <section aria-labelledby="account-heading">
              <div className="flex flex-col gap-3 sm:items-start">
                <div>
                  <h2
                    id="account-heading"
                    tabIndex={-1}
                    ref={accountHeading}
                    className="scroll-mt-8 font-display text-3xl font-semibold outline-none"
                  >
                    {account.displayName}
                  </h2>
                  <p className="mt-1 break-words text-sm text-fg-2 [overflow-wrap:anywhere]">
                    {account.email}
                  </p>
                </div>
                <Button
                  type="button"
                  variant="outline"
                  className="order-first w-fit lg:hidden"
                  disabled={isPending}
                  onClick={() => {
                    clearConfirmationState();
                    setAccount(null);
                    setMessage(null);
                    requestAnimationFrame(() => document.getElementById("operator-account-filter")?.focus());
                  }}
                >
                  Back to directory
                </Button>
              </div>
              <div className="mt-4">
                <RecordNavigation
                  items={["Overview", "Demo workspace", "Delete account"]}
                  current={section}
                  onChange={(item) => {
                    clearConfirmationState();
                    setMessage(null);
                    setSection(item);
                  }}
                />
              </div>
              {section === "Overview" && (
                <>
                  <dl className="mt-5">
                    <DetailRow label="Clerk account created" value={formatDate(account.clerkCreatedAt)} />
                    <DetailRow label="Last sign-in" value={formatDate(account.lastSignInAt)} />
                    <DetailRow
                      label="ClassTrace profile"
                      value={account.classTrace ? "Present" : "No app-owned data"}
                    />
                    {account.classTrace ? (
                      <>
                        <DetailRow
                          label="District"
                          value={account.classTrace.districtName ?? "Independent"}
                        />
                        <DetailRow
                          label="Workspace"
                          value={account.classTrace.workspaceName ?? "Not created"}
                        />
                        <DetailRow
                          label="Current beta acknowledgement"
                          value={
                            account.classTrace.hasCurrentBetaAcknowledgement ? "Completed" : "Not completed"
                          }
                        />
                      </>
                    ) : null}
                  </dl>

                  <div className="mt-3 grid grid-cols-3 border-y border-line">
                    <CountCell label="Classes" value={account.classTrace?.counts.classGroups ?? 0} />
                    <CountCell label="Students" value={account.classTrace?.counts.rosterStudents ?? 0} />
                    <CountCell
                      label="Evidence records"
                      value={account.classTrace?.counts.evidenceRecords ?? 0}
                    />
                  </div>
                  <details className="mt-5">
                    <summary className="focus-ring cursor-pointer text-sm font-semibold">
                      Account identifiers
                    </summary>
                    <dl className="mt-3">
                      <DetailRow label="Clerk user ID" value={account.clerkUserId} />
                      {account.classTrace && (
                        <DetailRow label="Teacher profile ID" value={account.classTrace.teacherProfileId} />
                      )}
                    </dl>
                  </details>
                </>
              )}
            </section>

            {section === "Demo workspace" && (
              <section aria-labelledby="demo-workspace-heading" className="plate p-4 sm:p-6">
                <div className="flex items-start gap-3">
                  <Database className="mt-0.5 size-5 shrink-0 text-fg" aria-hidden="true" />
                  <div>
                    <h2 id="demo-workspace-heading" className="font-display text-2xl font-semibold text-fg">
                      Demo workspace
                    </h2>
                    <p className="mt-1 max-w-[70ch] text-sm leading-relaxed text-fg-2">
                      Load fictional classes, students and evidence into this workspace.
                    </p>
                  </div>
                </div>

                {account.classTrace?.districtName ? (
                  <p className="mt-3 text-sm">Demo reset is unavailable in a district workspace.</p>
                ) : !account.classTrace?.workspaceId ? (
                  <p className="mt-4 text-sm font-medium text-fg-2">
                    An existing ClassTrace profile and workspace are required.
                  </p>
                ) : !account.classTrace.hasCurrentBetaAcknowledgement ? (
                  <p className="mt-4 text-sm font-medium text-fg-2">
                    The current beta acknowledgement must be completed first.
                  </p>
                ) : seedConfirmationOpen ? (
                  <form
                    className="mt-4 rounded-lg border-l-2 border-danger bg-danger-soft p-4"
                    onSubmit={handleSeedDemo}
                  >
                    <p className="text-sm font-semibold text-fg">
                      Existing classes, students, evidence, and photos in this workspace will be replaced.
                    </p>
                    <p className="mt-2 text-sm text-fg-2">
                      Demo dataset: 3 classes · 14 students · 81 evidence records · 12 photos
                    </p>
                    {seedRequiresEmail ? (
                      <div className="mt-4">
                        <label htmlFor="demo-seed-confirmation" className="label block text-fg-2">
                          Type {account.email} to confirm
                        </label>
                        <input
                          id="demo-seed-confirmation"
                          type="email"
                          autoComplete="off"
                          value={seedConfirmation}
                          onChange={(event) => setSeedConfirmation(event.target.value)}
                          className="field mt-1.5 max-w-xl"
                          disabled={isPending}
                        />
                      </div>
                    ) : null}
                    <div className="mt-4 flex flex-wrap gap-2">
                      <Button
                        type="submit"
                        className="h-auto min-h-11 max-w-full py-2 whitespace-normal lg:h-auto"
                        variant="destructive"
                        disabled={isPending || !seedConfirmed}
                      >
                        {isPending && operation === "demo-seed"
                          ? "Loading demo workspace…"
                          : seedRequiresEmail
                            ? "Replace with demo workspace"
                            : "Seed demo workspace"}
                      </Button>
                      <Button
                        type="button"
                        variant="outline"
                        disabled={isPending}
                        onClick={() => {
                          setSeedConfirmationOpen(false);
                          setSeedConfirmation("");
                        }}
                      >
                        Cancel
                      </Button>
                    </div>
                  </form>
                ) : (
                  <Button
                    type="button"
                    variant={seedRequiresEmail ? "destructive" : "outline"}
                    className="mt-4 h-auto min-h-11 max-w-full py-2 whitespace-normal lg:h-auto"
                    disabled={isPending}
                    onClick={() => setSeedConfirmationOpen(true)}
                  >
                    {seedRequiresEmail ? "Replace with demo workspace" : "Seed demo workspace"}
                  </Button>
                )}
              </section>
            )}

            {section === "Delete account" && (
              <section
                aria-labelledby="destructive-actions-heading"
                className="rounded-lg border border-danger/30 bg-plate p-4 sm:p-6"
              >
                <div className="flex items-start gap-3">
                  <ShieldAlert className="mt-0.5 size-5 shrink-0 text-danger" aria-hidden="true" />
                  <div>
                    <h2
                      id="destructive-actions-heading"
                      className="font-display text-2xl font-semibold text-fg"
                    >
                      Destructive actions
                    </h2>
                    <p className="mt-1 max-w-[70ch] text-sm leading-relaxed text-fg-2">
                      Both deletions are permanent and recorded in the audit log. Each requires separate
                      confirmation.
                    </p>
                  </div>
                </div>

                {account.isCurrentOperator ? (
                  <p role="status" className="mt-4 border border-line bg-well px-4 py-3 text-sm text-fg">
                    Self-deletion is blocked for the configured operator account.
                  </p>
                ) : (
                  <div className="mt-4 max-h-[58dvh] overflow-y-auto divide-y divide-line border-y border-line">
                    <div className="py-5">
                      <div className="flex items-start gap-3">
                        <Database className="mt-0.5 size-4 shrink-0 text-danger" aria-hidden="true" />
                        <div className="min-w-0 flex-1">
                          <h3 className="text-sm font-semibold text-fg">Delete ClassTrace data</h3>
                          <p className="mt-1 text-sm leading-relaxed text-fg-2">
                            Deletes the teacher profile, workspace, classes, students, and evidence. The Clerk
                            user remains.
                          </p>

                          {account.classTrace?.hasDistrictHistory ? (
                            <p className="mt-3 text-sm">
                              District operations must handle active or retained district workspaces before
                              account deletion.
                            </p>
                          ) : account.classTrace ? (
                            <form className="mt-4 space-y-3" onSubmit={handleWorkspaceDelete}>
                              <div>
                                <label
                                  htmlFor="workspace-delete-confirmation"
                                  className="label block text-fg-2"
                                >
                                  Type {account.email} to confirm deletion
                                </label>
                                <input
                                  id="workspace-delete-confirmation"
                                  type="email"
                                  autoComplete="off"
                                  value={workspaceConfirmation}
                                  onChange={(event) => setWorkspaceConfirmation(event.target.value)}
                                  className="field mt-1.5 max-w-xl"
                                  disabled={isPending}
                                />
                              </div>
                              <Button
                                type="submit"
                                className="h-auto min-h-11 max-w-full py-2 whitespace-normal lg:h-auto"
                                variant="destructive"
                                disabled={isPending || !workspaceConfirmed}
                              >
                                {isPending && operation === "workspace-delete"
                                  ? "Deleting ClassTrace data…"
                                  : "Delete ClassTrace data"}
                              </Button>
                            </form>
                          ) : (
                            <p className="mt-3 text-sm font-medium text-fg">No ClassTrace data remains.</p>
                          )}
                        </div>
                      </div>
                    </div>

                    <div className="py-5">
                      <div className="flex items-start gap-3">
                        <KeyRound className="mt-0.5 size-4 shrink-0 text-danger" aria-hidden="true" />
                        <div className="min-w-0 flex-1">
                          <h3 className="text-sm font-semibold text-fg">Delete Clerk user</h3>
                          <p className="mt-1 text-sm leading-relaxed text-fg-2">
                            Deletes the sign-in identity. This is available only after ClassTrace data is
                            gone.
                          </p>

                          {!account.classTrace ? (
                            <form className="mt-4 space-y-3" onSubmit={handleClerkDelete}>
                              <div>
                                <label htmlFor="clerk-delete-confirmation" className="label block text-fg-2">
                                  Type {account.email} to confirm deletion
                                </label>
                                <input
                                  id="clerk-delete-confirmation"
                                  type="email"
                                  autoComplete="off"
                                  value={clerkConfirmation}
                                  onChange={(event) => setClerkConfirmation(event.target.value)}
                                  className="field mt-1.5 max-w-xl"
                                  disabled={isPending}
                                />
                              </div>
                              <Button
                                type="submit"
                                className="h-auto min-h-11 max-w-full py-2 whitespace-normal lg:h-auto"
                                variant="destructive"
                                disabled={isPending || !clerkConfirmed}
                              >
                                {isPending && operation === "clerk-delete"
                                  ? "Deleting Clerk user…"
                                  : "Delete Clerk user"}
                              </Button>
                            </form>
                          ) : (
                            <p className="mt-3 text-sm font-medium text-fg-2">
                              Delete ClassTrace data first.
                            </p>
                          )}
                        </div>
                      </div>
                    </div>
                  </div>
                )}
              </section>
            )}
          </div>
        ) : (
          !message && (
            <EmptyRecord title="Select an account">
              Choose a teacher to see their workspace, district and sign-in details.
            </EmptyRecord>
          )
        )}
      </div>
    </div>
  );
}
