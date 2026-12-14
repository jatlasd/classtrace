"use client";

import {
  CalendarDays,
  Camera,
  ChevronDown,
  FolderOpen,
  Hash,
  Layers,
  SlidersHorizontal,
  Tags,
  UserRound,
  X,
} from "lucide-react";
import { useEffect, useId, useRef, useState } from "react";
import { ExploreMultiSelect } from "@/components/explore/explore-multi-select";
import { Button } from "@/components/ui/button";
import type {
  ExploreDateCondition,
  ExploreEvidenceOptions,
  ExploreEvidenceQuery,
} from "@/lib/evidence/explore-evidence-contract";
import { SAVED_EVIDENCE_CLASSIFICATION_LABELS } from "@/lib/evidence/evidence-classifications";

const filters = [
  { key: "student", label: "Student", icon: UserRound },
  { key: "date", label: "Date", icon: CalendarDays },
  { key: "tags", label: "Tags", icon: Hash },
  { key: "class", label: "Class", icon: FolderOpen },
  { key: "type", label: "Evidence type", icon: Layers },
  { key: "topic", label: "Topic", icon: Tags },
  { key: "photo", label: "Photo", icon: Camera },
] as const;

export type FilterTarget = (typeof filters)[number]["key"];
export type FilterSummary = Partial<Record<FilterTarget, string>>;

const evidenceTypes = SAVED_EVIDENCE_CLASSIFICATION_LABELS.map((label) => ({
  id: label,
  label,
}));
export const DATE_RULE_LABELS: Record<ExploreDateCondition["rule"], string> = {
  all: "All time",
  last7: "Last 7 days",
  last30: "Last 30 days",
  thisMonth: "This month",
  exact: "Exact date",
  range: "Custom date range",
};

type TagMatchMode = "all" | "any";
type TagListKey = "includeAny" | "includeAll";
const REVEAL_ACTION_CLASS =
  "min-h-11 rounded-full px-1 text-[13px] font-semibold text-fg underline decoration-line-2 underline-offset-4 outline-none hover:decoration-fg focus-visible:ring-2 focus-visible:ring-live-bright focus-visible:ring-offset-2 lg:min-h-8";

function initialTagMatchMode(query: ExploreEvidenceQuery): TagMatchMode {
  if (query.tags.includeAny.length > 0 && query.tags.includeAll.length === 0) {
    return "any";
  }
  return "all";
}

function primaryTagKey(mode: TagMatchMode): TagListKey {
  return mode === "all" ? "includeAll" : "includeAny";
}

function secondaryTagKey(mode: TagMatchMode): TagListKey {
  return mode === "all" ? "includeAny" : "includeAll";
}

function ModifierRemoveButton({
  label,
  onClick,
}: {
  label: string;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      aria-label={label}
      onClick={onClick}
      className="focus-ring flex min-h-10 items-center justify-self-end gap-1 rounded-md px-2 text-[13px] font-semibold text-fg-2 hover:bg-well hover:text-fg lg:min-h-8"
    >
      <X aria-hidden="true" className="size-3.5" />
      Remove
    </button>
  );
}

function TagFilters({
  draftQuery,
  options,
  onChange,
}: {
  draftQuery: ExploreEvidenceQuery;
  options: ExploreEvidenceOptions;
  onChange: (query: ExploreEvidenceQuery) => void;
}) {
  const tagsInputRef = useRef<HTMLInputElement>(null);
  const tagMatchName = useId();
  const [tagMatchMode, setTagMatchMode] = useState(() =>
    initialTagMatchMode(draftQuery)
  );
  const [withoutOpen, setWithoutOpen] = useState(false);
  const [secondaryOpen, setSecondaryOpen] = useState(false);
  const primaryTags = draftQuery.tags[primaryTagKey(tagMatchMode)];
  const secondaryTags = draftQuery.tags[secondaryTagKey(tagMatchMode)];
  const showWithout = withoutOpen || draftQuery.tags.exclude.length > 0;
  const showSecondary = secondaryOpen || secondaryTags.length > 0;
  const matchLocked = secondaryTags.length > 0;
  const secondaryLabel =
    tagMatchMode === "all"
      ? "Also any of these tags"
      : "Also all of these tags";

  function updateTags(patch: Partial<ExploreEvidenceQuery["tags"]>): void {
    onChange({ ...draftQuery, tags: { ...draftQuery.tags, ...patch } });
  }
  function changeTagMatchMode(next: TagMatchMode): void {
    if (matchLocked || next === tagMatchMode) return;
    const currentPrimary = primaryTags;
    setTagMatchMode(next);
    updateTags({
      includeAll: next === "all" ? currentPrimary : [],
      includeAny: next === "any" ? currentPrimary : [],
    });
  }

  function dismissWithout(): void {
    tagsInputRef.current?.focus();
    setWithoutOpen(false);
    updateTags({ exclude: [] });
  }

  function dismissSecondary(): void {
    tagsInputRef.current?.focus();
    setSecondaryOpen(false);
    updateTags({ [secondaryTagKey(tagMatchMode)]: [] });
  }

  return (
    <div>
      <div className="min-w-0">
        <ExploreMultiSelect
          label="Tags"
          options={options.tags}
          presentation="compact"
          selectedIds={primaryTags}
          onChange={(tags) =>
            updateTags({ [primaryTagKey(tagMatchMode)]: tags })
          }
          placeholder="Find a tag"
          emptyMessage="No available tags match."
          inputRef={tagsInputRef}
        />

        {primaryTags.length >= 2 ? (
          <fieldset className="mt-2" disabled={matchLocked}>
            <legend className="label mb-1 text-fg-2">Match</legend>
            <div className="flex flex-wrap gap-x-4 gap-y-1">
              <label className="inline-flex min-h-11 items-center gap-2 text-sm text-fg lg:min-h-8">
                <input
                  type="radio"
                  name={tagMatchName}
                  value="all"
                  checked={tagMatchMode === "all"}
                  disabled={matchLocked}
                  onChange={() => changeTagMatchMode("all")}
                  className="size-4 accent-[var(--fg)]"
                />
                All of these tags
              </label>
              <label className="inline-flex min-h-11 items-center gap-2 text-sm text-fg lg:min-h-8">
                <input
                  type="radio"
                  name={tagMatchName}
                  value="any"
                  checked={tagMatchMode === "any"}
                  disabled={matchLocked}
                  onChange={() => changeTagMatchMode("any")}
                  className="size-4 accent-[var(--fg)]"
                />
                Any of these tags
              </label>
            </div>
          </fieldset>
        ) : null}
      </div>
      {showSecondary ? (
        <div className="mt-3 grid min-w-0">
          <ExploreMultiSelect
            label={secondaryLabel}
            options={options.tags}
            presentation="compact"
            selectedIds={secondaryTags}
            onChange={(tags) =>
              updateTags({ [secondaryTagKey(tagMatchMode)]: tags })
            }
            placeholder="Find a tag"
            emptyMessage="No available tags match."
          />
          <ModifierRemoveButton
            label="Remove extra tag group"
            onClick={dismissSecondary}
          />
        </div>
      ) : null}

      {showWithout ? (
        <div className="mt-3 grid min-w-0">
          <ExploreMultiSelect
            label="Without tags"
            options={options.tags}
            presentation="compact"
            selectedIds={draftQuery.tags.exclude}
            onChange={(tags) => updateTags({ exclude: tags })}
            placeholder="Find a tag"
            emptyMessage="No available tags match."
          />
          <ModifierRemoveButton
            label="Remove without tags"
            onClick={dismissWithout}
          />
        </div>
      ) : null}

      {!showSecondary || !showWithout ? (
        <div className="mt-2 flex flex-wrap items-center gap-x-4">
          {!showSecondary && primaryTags.length > 0 ? (
            <button
              type="button"
              onClick={() => setSecondaryOpen(true)}
              className={REVEAL_ACTION_CLASS}
            >
              {secondaryLabel}…
            </button>
          ) : null}
          {!showWithout ? (
            <button
              type="button"
              onClick={() => setWithoutOpen(true)}
              className={REVEAL_ACTION_CLASS}
            >
              Exclude tags…
            </button>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}

function DateFilter({
  date,
  error,
  onChange,
}: {
  date: ExploreDateCondition;
  error: string | null;
  onChange: (date: ExploreDateCondition) => void;
}) {
  const group = useId();
  const inputProps = {
    type: "date",
    className: "field mt-1",
    "aria-invalid": Boolean(error),
    "aria-describedby": error ? "explore-date-error" : undefined,
  };
  return (
    <fieldset>
      <legend className="label mb-2 text-fg-2">Evidence date</legend>
      <div className="grid grid-cols-2 gap-1.5 lg:grid-cols-3">
        {(Object.keys(DATE_RULE_LABELS) as ExploreDateCondition["rule"][]).map(
          (rule) => (
            <label
              key={rule}
              className="flex min-h-11 cursor-pointer items-center gap-2 rounded-md border border-line px-2.5 py-1.5 text-sm font-medium hover:bg-well has-checked:border-fg has-checked:bg-well has-focus-visible:ring-2 has-focus-visible:ring-live-bright"
            >
              <input
                type="radio"
                name={group}
                className="size-4 shrink-0 accent-fg"
                checked={rule === date.rule}
                onChange={() =>
                  onChange(
                    rule === "exact"
                      ? { rule, date: "" }
                      : rule === "range"
                        ? { rule, startDate: "", endDate: "" }
                        : { rule }
                  )
                }
              />
              {DATE_RULE_LABELS[rule]}
            </label>
          )
        )}
      </div>
      {date.rule === "exact" && (
        <label className="label mt-3 block text-fg-2">
          Choose date
          <input
            {...inputProps}
            value={date.date}
            onChange={(e) => onChange({ ...date, date: e.target.value })}
          />
        </label>
      )}
      {date.rule === "range" && (
        <div className="mt-3 grid gap-3 min-[390px]:grid-cols-2">
          <label className="label min-w-0 text-fg-2">
            Start date
            <input
              {...inputProps}
              value={date.startDate}
              onChange={(e) => onChange({ ...date, startDate: e.target.value })}
            />
          </label>
          <label className="label min-w-0 text-fg-2">
            End date
            <input
              {...inputProps}
              value={date.endDate}
              onChange={(e) => onChange({ ...date, endDate: e.target.value })}
            />
          </label>
        </div>
      )}
      {error && (
        <p
          id="explore-date-error"
          role="status"
          className="mt-2 text-[13px] font-medium text-danger"
        >
          {error}
        </p>
      )}
    </fieldset>
  );
}

export function ExploreFilters({
  active,
  onOpen,
  draft,
  onChange,
  options,
  summary,
  question,
  changed,
  dateError,
  pending,
  onApply,
  onReset,
  onUndo,
}: {
  active: FilterTarget | null;
  onOpen: (target: FilterTarget | null) => void;
  draft: ExploreEvidenceQuery;
  onChange: (draft: ExploreEvidenceQuery) => void;
  options: ExploreEvidenceOptions;
  summary: FilterSummary;
  question: string;
  changed: boolean;
  dateError: string | null;
  pending: boolean;
  onApply: () => void;
  onReset: () => void;
  onUndo: () => void;
}) {
  const panel = useRef<HTMLDivElement>(null);
  const more = filters.slice(3);
  const [showMore, setShowMore] = useState(false);
  const moreOpen = showMore || more.some(({ key }) => key === active);
  const hasMore = more.some(({ key }) => summary[key]);
  const hasFilters = Object.keys(summary).length > 0;

  useEffect(() => {
    if (!active) return;
    const target = panel.current?.querySelector<HTMLElement>(
      "input[type=search],input:checked"
    );
    if (
      target?.matches("input[type=search]") &&
      window.matchMedia?.("(pointer: coarse)").matches
    ) {
      panel.current?.focus();
    } else target?.focus();
  }, [active]);

  function close() {
    setShowMore(false);
    if (!active) return;
    const trigger = document.getElementById("filter-" + active);
    if (moreOpen && window.matchMedia?.("(max-width: 1023px)").matches)
      document.getElementById("filter-more")?.focus();
    else trigger?.focus();
    onOpen(null);
  }

  const runLabel = pending
    ? "Updating results…"
    : changed
      ? "Update results"
      : "Show results";
  const applyButton = (
    <Button type="submit" disabled={pending || Boolean(dateError)}>
      {runLabel}
    </Button>
  );
  const undoButton = changed && (
    <Button variant="ghost" type="button" className="px-2" onClick={onUndo}>
      Undo changes
    </Button>
  );
  const filterButton =
    "flex min-h-14 min-w-0 flex-1 flex-col items-center justify-center gap-1 rounded-lg px-1 text-[13px] font-semibold outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-live-bright lg:min-h-11 lg:flex-row lg:gap-2 lg:px-1 lg:text-sm lg:whitespace-nowrap";
  function filterControl({ key, label, icon: Icon }: (typeof filters)[number]) {
    return (
      <button
        key={key}
        type="button"
        id={"filter-" + key}
        aria-label={
          "Filter by " +
          label.toLowerCase() +
          (summary[key] ? ", selected" : "")
        }
        aria-expanded={active === key}
        aria-controls={active === key ? "explore-filters" : undefined}
        onClick={() => {
          if (active === key) close();
          else {
            setShowMore(false);
            onOpen(key);
          }
        }}
        className={
          filterButton +
          " " +
          (!moreOpen && more.some((item) => item.key === key)
            ? "hidden! lg:flex! "
            : "") +
          (key === "type" ? " lg:grow-[1.55] " : "") +
          (active === key
            ? "bg-live-bright text-live-fg"
            : summary[key]
              ? "bg-white/15 text-live-soft hover:bg-white/20"
              : "hover:bg-white/10")
        }
      >
        <Icon aria-hidden className="size-[18px] shrink-0" />
        <span className="relative">
          {key === "type" ? (
            <>
              <span className="lg:hidden">Type</span>
              <span className="hidden lg:inline">Evidence type</span>
            </>
          ) : (
            label
          )}
          {summary[key] && (
            <span
              aria-hidden
              className="absolute -right-2 -top-0.5 size-1.5 rounded-full bg-current"
            />
          )}
        </span>
        <ChevronDown
          aria-hidden
          className={
            "hidden size-3.5 opacity-70 lg:block " +
            (active === key ? "rotate-180" : "")
          }
        />
      </button>
    );
  }
  return (
    <form
      onSubmit={(event) => {
        event.preventDefault();
        if (!pending && !dateError) {
          setShowMore(false);
          onApply();
        }
      }}
      onKeyDown={(event) => {
        if (event.key === "Escape" && !event.defaultPrevented) close();
      }}
    >
      <fieldset disabled={pending} className="min-w-0">
        <legend className="sr-only">Filter saved evidence</legend>
        <div
          role="group"
          aria-label="Filters"
          className="grid grid-cols-4 gap-1 rounded-xl bg-fg p-1.5 text-night-fg lg:flex"
        >
          {filters.slice(0, 3).map(filterControl)}
          <button
            id="filter-more"
            type="button"
            aria-expanded={moreOpen}
            onClick={() => {
              onOpen(null);
              setShowMore(!moreOpen);
            }}
            className={
              filterButton + " lg:hidden! " + (moreOpen ? "bg-white/15" : "")
            }
          >
            <SlidersHorizontal aria-hidden className="size-[18px]" />
            <span className="relative">
              More
              {hasMore && (
                <>
                  <span
                    aria-hidden
                    className="absolute -right-2 -top-0.5 size-1.5 rounded-full bg-live-bright"
                  />
                  <span className="sr-only"> filters selected</span>
                </>
              )}
            </span>
          </button>
          {more.map(filterControl)}
        </div>
        {active ? (
          <section
            id="explore-filters"
            aria-label="Filter evidence"
            className="mt-2 grid items-start rounded-xl border border-line bg-plate shadow-sm md:grid-cols-[1.25fr_1fr]"
          >
            <div
              key={active}
              ref={panel}
              tabIndex={-1}
              className="min-w-0 p-4 outline-none sm:p-5"
            >
              {active === "student" && (
                <ExploreMultiSelect
                  presentation="list"
                  label="Student"
                  options={options.students}
                  selectedIds={draft.studentIds}
                  onChange={(studentIds) => onChange({ ...draft, studentIds })}
                  placeholder="Search by name, handle or class"
                  emptyMessage="No available students match."
                />
              )}
              {active === "class" && (
                <>
                  <ExploreMultiSelect
                    presentation="list"
                    label="Class at capture"
                    options={options.classes}
                    selectedIds={draft.classIds}
                    onChange={(classIds) => onChange({ ...draft, classIds })}
                    placeholder="Find a class"
                    emptyMessage="No referenced classes match."
                  />
                  <p className="mt-2 text-[13px] text-fg-2">
                    Matches the class recorded when the evidence was saved.
                  </p>
                </>
              )}
              {active === "type" && (
                <ExploreMultiSelect
                  presentation="list"
                  label="Evidence type"
                  options={evidenceTypes}
                  selectedIds={draft.evidenceTypes}
                  onChange={(evidenceTypes) =>
                    onChange({ ...draft, evidenceTypes })
                  }
                  placeholder="Find an evidence type"
                  emptyMessage="No other types match."
                />
              )}
              {active === "topic" && (
                <ExploreMultiSelect
                  presentation="list"
                  label="Topic"
                  options={options.topics}
                  selectedIds={draft.topics}
                  onChange={(topics) => onChange({ ...draft, topics })}
                  placeholder="Find a saved topic"
                  emptyMessage="No saved topics match."
                />
              )}
              {active === "tags" && (
                <TagFilters
                  draftQuery={draft}
                  options={options}
                  onChange={onChange}
                />
              )}
              {active === "date" && (
                <DateFilter
                  date={draft.date}
                  error={dateError}
                  onChange={(date) => onChange({ ...draft, date })}
                />
              )}
              {active === "photo" && (
                <fieldset>
                  <legend className="label mb-1 text-fg-2">Photo</legend>
                  {(["either", "with", "without"] as const).map((photo) => (
                    <label
                      key={photo}
                      className="flex min-h-11 cursor-pointer items-center gap-2.5 rounded-md px-3 text-sm font-medium hover:bg-well has-checked:bg-well"
                    >
                      <input
                        type="radio"
                        className="size-4 accent-fg"
                        name="photo"
                        checked={draft.photo === photo}
                        onChange={() => onChange({ ...draft, photo })}
                      />
                      {photo === "either"
                        ? "Any evidence"
                        : photo === "with"
                          ? "With a photo"
                          : "Without a photo"}
                    </label>
                  ))}
                </fieldset>
              )}
            </div>
            <div className="flex min-w-0 flex-col gap-2 self-stretch rounded-b-xl border-t border-line bg-well/60 px-4 py-2.5 sm:p-5 md:rounded-l-none md:rounded-r-xl md:border-l md:border-t-0">
              <div className="flex items-center justify-between gap-2">
                <p className="label text-fg-2">
                  {changed ? "Unapplied changes" : "Your search"}
                </p>
                <Button
                  type="button"
                  size="icon"
                  variant="ghost"
                  aria-label="Close"
                  onClick={close}
                >
                  <X aria-hidden className="size-5" />
                </Button>
              </div>
              <p className="font-display text-lg font-medium leading-snug [overflow-wrap:anywhere] sm:text-[22px]">
                {question}
              </p>
              <p className="hidden max-w-[42ch] text-sm leading-relaxed text-fg-2 md:block">
                Evidence must match every filter. If you select several students
                or classes, it can match any one of them.
              </p>
              {hasFilters && (
                <button
                  type="button"
                  className="focus-ring min-h-9 self-start rounded-sm text-[13px] font-semibold underline underline-offset-4"
                  onClick={onReset}
                >
                  Clear filters
                </button>
              )}
              {dateError && active !== "date" && (
                <button
                  className="focus-ring text-left text-sm font-semibold text-danger underline"
                  type="button"
                  onClick={() => onOpen("date")}
                >
                  {dateError}
                </button>
              )}
              <div className="mt-auto flex flex-wrap items-center justify-end gap-1">
                {undoButton}

                {applyButton}
              </div>
            </div>
          </section>
        ) : (
          changed && (
            <div className="mt-2 flex flex-wrap items-center gap-2 rounded-xl bg-live-soft px-4 py-3 text-sm">
              <span className="min-w-0 flex-auto basis-64 [overflow-wrap:anywhere]">
                <strong>Unapplied changes. </strong>
                {question}
              </span>
              {undoButton}
              {dateError ? (
                <Button type="button" onClick={() => onOpen("date")}>
                  Finish date
                </Button>
              ) : (
                applyButton
              )}
            </div>
          )
        )}
      </fieldset>
    </form>
  );
}
