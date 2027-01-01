"use client";

import {
  Camera,
  ChevronDown,
  Flag,
  Search,
  X,
  type LucideIcon,
} from "lucide-react";
import {
  useEffect,
  useId,
  useRef,
  useState,
  type CSSProperties,
  type KeyboardEvent,
} from "react";
import {
  DATE_RULE_LABELS,
  dateValidationError,
  describeExploreQuery,
  type FilterKey,
} from "@/components/explore/explore-query-summary";
import { suggestFilters } from "@/components/explore/suggest-filters";
import { Button } from "@/components/ui/button";
import { FILTER_ROW_CLASS_NAME, FilterPill } from "@/components/ui/filter-pill";
import { dateKeyAtOffset, shiftDateKey } from "@/lib/evidence/date-key";
import { SAVED_EVIDENCE_CLASSIFICATION_LABELS } from "@/lib/evidence/evidence-classifications";
import type {
  ExploreDateCondition,
  ExploreEvidenceOptions,
  ExploreEvidenceQuery,
} from "@/lib/evidence/explore-evidence-contract";
import { cn } from "@/lib/utils";
import { INPUT_LIMITS } from "@/lib/validation/input-limits";

const FILTERS: { key: FilterKey; label: string }[] = [
  { key: "student", label: "Student" },
  { key: "date", label: "Date" },
  { key: "type", label: "Type" },
  { key: "topic", label: "Topic" },
  { key: "tags", label: "Tags" },
  { key: "class", label: "Class" },
];

const EVIDENCE_TYPES: Choice[] = SAVED_EVIDENCE_CLASSIFICATION_LABELS.map(
  (label) => ({ id: label, label })
);

/** Tags that get a button of their own when it is known how often each is used. */
const COMMON_TAGS = 5;

/** A list this short is quicker to read than to search. */
const SEARCHABLE_LENGTH = 9;
const PANEL_WIDTH = 352;
type Choice = { id: string; label: string; description?: string };

function Choices({
  legend,
  choices,
  selected,
  onChange,
}: {
  legend: string;
  choices: Choice[];
  selected: string[];
  onChange: (selected: string[]) => void;
}) {
  const [search, setSearch] = useState("");
  // Already chosen come first, and stay put while the teacher changes them.
  const [ordered] = useState(() => [
    ...choices.filter(({ id }) => selected.includes(id)),
    ...choices.filter(({ id }) => !selected.includes(id)),
  ]);
  const needle = search.trim().toLowerCase();
  const visible = ordered.filter(({ label, description }) =>
    `${label} ${description ?? ""}`.toLowerCase().includes(needle)
  );
  const isFull = selected.length >= INPUT_LIMITS.exploreSelectionsPerCondition;

  return (
    <fieldset className="min-w-0">
      <legend className="sr-only">{legend}</legend>
      {choices.length >= SEARCHABLE_LENGTH ? (
        <input
          type="search"
          aria-label={`Find in ${legend.toLowerCase()}`}
          placeholder="Find"
          autoComplete="off"
          value={search}
          onChange={(event) => setSearch(event.target.value)}
          className="field mb-2"
        />
      ) : null}
      <div className="-mx-1 max-h-[min(18rem,45dvh)] overflow-y-auto overscroll-contain px-1">
        {visible.length === 0 ? (
          <p className="px-2 py-2.5 text-sm text-fg-2">
            {choices.length === 0 ? "None saved yet." : "Nothing by that name."}
          </p>
        ) : (
          visible.map(({ id, label, description }) => {
            const isChecked = selected.includes(id);
            return (
              <label
                key={id}
                className="flex min-h-11 cursor-pointer items-center gap-3 rounded-lg px-2 py-1.5 text-[15px] hover:bg-live-soft has-focus-visible:ring-2 has-focus-visible:ring-fg lg:min-h-9"
              >
                <input
                  type="checkbox"
                  checked={isChecked}
                  disabled={isFull && !isChecked}
                  onChange={() =>
                    onChange(
                      isChecked
                        ? selected.filter((other) => other !== id)
                        : [...selected, id]
                    )
                  }
                  className="size-4.5 shrink-0 accent-[var(--fg)] outline-none"
                />
                <span className="min-w-0 [overflow-wrap:anywhere]">
                  <span className="font-semibold">{label}</span>
                  {description ? (
                    <span className="ml-2 text-[13px] text-fg-2">
                      {description}
                    </span>
                  ) : null}
                </span>
              </label>
            );
          })
        )}
      </div>
    </fieldset>
  );
}

/** How many records a filter would leave, said after its name. */
function Count({ value }: { value: number | string }) {
  return (
    <span className="font-normal tabular-nums opacity-80">{value}</span>
  );
}

function RadioRow({
  name,
  label,
  checked,
  onChange,
}: {
  name: string;
  label: string;
  checked: boolean;
  onChange: () => void;
}) {
  return (
    <label className="flex min-h-11 cursor-pointer items-center gap-3 rounded-lg px-2 py-1.5 text-[15px] font-semibold hover:bg-live-soft has-focus-visible:ring-2 has-focus-visible:ring-fg lg:min-h-9">
      <input
        type="radio"
        name={name}
        checked={checked}
        onChange={onChange}
        className="size-4.5 shrink-0 accent-[var(--fg)] outline-none"
      />
      {label}
    </label>
  );
}

function DateChoices({
  date,
  onChange,
}: {
  date: ExploreDateCondition;
  onChange: (date: ExploreDateCondition) => void;
}) {
  const id = useId();
  const error = dateValidationError(date);

  function choose(rule: ExploreDateCondition["rule"]): void {
    if (rule !== "range") {
      onChange({ rule });
      return;
    }
    // Starts from dates that already work, so there is never a dead end.
    const now = new Date();
    const today = dateKeyAtOffset(now, now.getTimezoneOffset());
    onChange({ rule, startDate: shiftDateKey(today, -29), endDate: today });
  }

  return (
    <fieldset className="min-w-0">
      <legend className="sr-only">Date</legend>
      {(Object.keys(DATE_RULE_LABELS) as ExploreDateCondition["rule"][]).map(
        (rule) => (
          <RadioRow
            key={rule}
            name={id}
            label={DATE_RULE_LABELS[rule]}
            checked={date.rule === rule}
            onChange={() => choose(rule)}
          />
        )
      )}
      {date.rule === "range" ? (
        <div className="mt-2 grid grid-cols-2 gap-2">
          {(["startDate", "endDate"] as const).map((key) => (
            <label key={key} className="label min-w-0 text-fg-2">
              {key === "startDate" ? "From" : "To"}
              <input
                type="date"
                value={date[key]}
                aria-invalid={Boolean(error)}
                aria-describedby={error ? `${id}-error` : undefined}
                onChange={(event) =>
                  onChange({ ...date, [key]: event.target.value })
                }
                className="field mt-1 px-2!"
              />
            </label>
          ))}
          {error ? (
            <p
              id={`${id}-error`}
              role="status"
              className="col-span-2 text-[13px] font-medium text-danger"
            >
              {error}
            </p>
          ) : null}
        </div>
      ) : null}
    </fieldset>
  );
}

export function ExploreFilters({
  query,
  options,
  label = "Search saved evidence",
  placeholder = "Search notes, students and #tags",
  onType,
  onChange,
}: {
  query: ExploreEvidenceQuery;
  options: ExploreEvidenceOptions;
  label?: string;
  placeholder?: string;
  /** The words changed, and may change again with the next key. */
  onType: (text: string) => void;
  onChange: (query: ExploreEvidenceQuery) => void;
}) {
  const id = useId();
  const [openKey, setOpenKey] = useState<FilterKey | null>(null);
  const [panelLeft, setPanelLeft] = useState(0);
  const barRef = useRef<HTMLDivElement>(null);
  const panelRef = useRef<HTMLDivElement>(null);
  const searchRef = useRef<HTMLInputElement>(null);
  const tagMatchName = useId();
  const { labels } = describeExploreQuery(query, options);
  const suggestions = suggestFilters(query, options);
  // Counted tags come most used first, and one of them is a tap away.
  const commonTags = options.counts ? options.tags.slice(0, COMMON_TAGS) : [];
  const otherTags = query.tags.filter(
    (tag) => !commonTags.some(({ id: common }) => common === tag)
  );
  if (commonTags.length > 0) {
    labels.tags = otherTags.map((tag) => `#${tag}`).join(", ") || undefined;
  }
  // One student or class leaves nothing to choose between.
  const filters = FILTERS.filter(
    ({ key }) =>
      (key !== "student" || options.students.length > 1) &&
      (key !== "class" || options.classes.length > 1 || query.classIds.length > 0) &&
      (key !== "tags" || !options.counts || options.tags.length > COMMON_TAGS)
  );

  useEffect(() => {
    if (!openKey) return;
    const panel = panelRef.current;
    const first = panel?.querySelector<HTMLInputElement>(
      "input[type=search], input:checked, input"
    );
    // A phone keyboard would cover the choices it is meant to search.
    const opensKeyboard =
      first?.type === "search" &&
      window.matchMedia?.("(pointer: coarse)").matches;
    (opensKeyboard ? panel : (first ?? panel))?.focus({ preventScroll: true });

    function handlePointerDown(event: PointerEvent): void {
      if (!barRef.current?.contains(event.target as Node)) setOpenKey(null);
    }
    document.addEventListener("pointerdown", handlePointerDown);
    return () => document.removeEventListener("pointerdown", handlePointerDown);
  }, [openKey]);

  function toggle(key: FilterKey, trigger: HTMLButtonElement): void {
    const bar = barRef.current;
    if (bar) {
      const offset =
        trigger.getBoundingClientRect().left - bar.getBoundingClientRect().left;
      setPanelLeft(Math.max(0, Math.min(offset, bar.clientWidth - PANEL_WIDTH)));
    }
    setOpenKey(openKey === key ? null : key);
  }

  function close(): void {
    document.getElementById(`${id}-${openKey}`)?.focus();
    setOpenKey(null);
  }

  function handleKeyDown(event: KeyboardEvent): void {
    if (event.key !== "Escape" || !openKey) return;
    event.preventDefault();
    close();
  }

  function clearOpenFilter(): void {
    if (openKey === "student") onChange({ ...query, studentIds: [] });
    if (openKey === "date") onChange({ ...query, date: { rule: "all" } });
    if (openKey === "type") onChange({ ...query, evidenceTypes: [] });
    if (openKey === "topic") onChange({ ...query, topics: [] });
    if (openKey === "tags") onChange({ ...query, tags: [] });
    if (openKey === "class") onChange({ ...query, classIds: [] });
  }

  function renderToggle(
    key: "withFollowUp" | "withPhoto",
    label: string,
    Icon: LucideIcon
  ) {
    if (options.counts?.[key] === 0 && !query[key]) return null;
    return (
      <FilterPill
        on={query[key]}
        aria-pressed={query[key]}
        aria-label={`Has a ${label.toLowerCase()}`}
        onClick={() => onChange({ ...query, [key]: !query[key] })}
      >
        <Icon aria-hidden="true" className="size-4" />
        {label}
        {options.counts ? <Count value={options.counts[key]} /> : null}
      </FilterPill>
    );
  }

  return (
    <div role="search" aria-label="Saved evidence">
      <div className="relative">
        <Search
          aria-hidden="true"
          className="pointer-events-none absolute left-4 top-1/2 size-5 -translate-y-1/2 text-fg-2 sm:left-5"
        />
        <label htmlFor={`${id}-text`} className="sr-only">
          {label}
        </label>
        <input
          ref={searchRef}
          id={`${id}-text`}
          type="text"
          enterKeyHint="search"
          autoComplete="off"
          maxLength={INPUT_LIMITS.evidenceSearch}
          value={query.text}
          placeholder={placeholder}
          onChange={(event) => onType(event.target.value)}
          onKeyDown={(event) => {
            if (event.key === "Enter") onChange(query);
          }}
          className="h-14 w-full rounded-2xl border-2 border-fg bg-plate pl-12 pr-13 text-[17px] text-fg outline-none transition-shadow placeholder:text-fg-2 focus-visible:ring-4 focus-visible:ring-well sm:h-16 sm:pl-14 sm:text-xl"
        />
        {query.text ? (
          <Button
            type="button"
            variant="ghost"
            size="icon"
            aria-label="Clear search words"
            className="absolute right-2 top-1/2 -translate-y-1/2 rounded-full hover:bg-well sm:right-3"
            onClick={() => {
              onChange({ ...query, text: "" });
              searchRef.current?.focus();
            }}
          >
            <X aria-hidden="true" className="size-5" />
          </Button>
        ) : null}
      </div>

      <div ref={barRef} onKeyDown={handleKeyDown} className="relative">
        <div
          role="group"
          aria-label="Filters"
          className={cn(FILTER_ROW_CLASS_NAME, "py-3")}
        >
          {options.counts ? renderToggle("withFollowUp", "Follow-up", Flag) : null}
          {commonTags.map(({ id: tag, label, description }) => {
            const on = query.tags.includes(tag);
            return (
              <FilterPill
                key={tag}
                on={on}
                aria-pressed={on}
                onClick={() =>
                  onChange({
                    ...query,
                    tags: on
                      ? query.tags.filter((other) => other !== tag)
                      : [...query.tags, tag],
                  })
                }
                className="max-w-60"
              >
                <span className="truncate">{label}</span>
                {description ? <Count value={description} /> : null}
              </FilterPill>
            );
          })}
          {filters.map(({ key, label }) => (
            <FilterPill
              key={key}
              id={`${id}-${key}`}
              on={Boolean(labels[key])}
              aria-haspopup="dialog"
              aria-expanded={openKey === key}
              aria-controls={openKey === key ? `${id}-panel` : undefined}
              onClick={(event) => toggle(key, event.currentTarget)}
              className={cn("max-w-72", !labels[key] && "aria-expanded:bg-well")}
            >
              <span className="truncate">
                {labels[key] ? (
                  <>
                    <span className="sr-only">{label}: </span>
                    {labels[key]}
                  </>
                ) : key === "tags" && commonTags.length > 0 ? (
                  "More tags"
                ) : (
                  label
                )}
              </span>
              <ChevronDown
                aria-hidden="true"
                className={cn("size-4 shrink-0", openKey === key && "rotate-180")}
              />
            </FilterPill>
          ))}
          {options.counts ? null : renderToggle("withFollowUp", "Follow-up", Flag)}
          {renderToggle("withPhoto", "Photo", Camera)}
        </div>

        {openKey ? (
          <div
            key={openKey}
            ref={panelRef}
            id={`${id}-panel`}
            role="dialog"
            aria-label={`Filter by ${FILTERS.find(({ key }) => key === openKey)!.label.toLowerCase()}`}
            tabIndex={-1}
            style={{ "--panel-left": `${panelLeft}px` } as CSSProperties}
            className="absolute inset-x-0 top-[calc(100%-0.25rem)] z-30 rounded-2xl border border-line-2 bg-plate p-3 shadow-lift outline-none sm:right-auto sm:left-(--panel-left) sm:w-88"
          >
            {openKey === "student" ? (
              <Choices
                legend="Students"
                choices={options.students}
                selected={query.studentIds}
                onChange={(studentIds) => onChange({ ...query, studentIds })}
              />
            ) : openKey === "type" ? (
              <Choices
                legend="Evidence types"
                choices={options.types ?? EVIDENCE_TYPES}
                selected={query.evidenceTypes}
                onChange={(evidenceTypes) =>
                  onChange({ ...query, evidenceTypes })
                }
              />
            ) : openKey === "topic" ? (
              <Choices
                legend="Topics"
                choices={options.topics}
                selected={query.topics}
                onChange={(topics) => onChange({ ...query, topics })}
              />
            ) : openKey === "class" ? (
              <>
                <Choices
                  legend="Classes"
                  choices={options.classes}
                  selected={query.classIds}
                  onChange={(classIds) => onChange({ ...query, classIds })}
                />
                <p className="mt-1 px-2 text-[13px] text-fg-2">
                  The class a student was in when the note was saved.
                </p>
              </>
            ) : openKey === "tags" ? (
              <>
                <Choices
                  legend="Tags"
                  choices={options.tags}
                  selected={query.tags}
                  onChange={(tags) => onChange({ ...query, tags })}
                />
                {query.tags.length > 1 ? (
                  <fieldset className="mt-2 border-t border-line pt-2">
                    <legend className="sr-only">Match</legend>
                    {(["all", "any"] as const).map((tagMatch) => (
                      <RadioRow
                        key={tagMatch}
                        name={tagMatchName}
                        label={
                          tagMatch === "all"
                            ? "Has all of these"
                            : "Has any of these"
                        }
                        checked={query.tagMatch === tagMatch}
                        onChange={() => onChange({ ...query, tagMatch })}
                      />
                    ))}
                  </fieldset>
                ) : null}
              </>
            ) : (
              <DateChoices
                date={query.date}
                onChange={(date) => onChange({ ...query, date })}
              />
            )}
            <div className="mt-2 flex items-center justify-between border-t border-line pt-2">
              <Button
                type="button"
                variant="ghost"
                size="sm"
                disabled={!labels[openKey]}
                onClick={clearOpenFilter}
              >
                Clear
              </Button>
              <Button type="button" variant="solid" size="sm" onClick={close}>
                Done
              </Button>
            </div>
          </div>
        ) : null}
      </div>

      {suggestions.length > 0 ? (
        <div className={cn(FILTER_ROW_CLASS_NAME, "items-center pb-3")}>
          <span
            id={`${id}-suggestions`}
            className="shrink-0 text-sm text-fg-2"
          >
            Filter by
          </span>
          <ul aria-labelledby={`${id}-suggestions`} className="contents">
            {suggestions.map(({ label, kind, query: next }) => (
              <li key={`${kind}-${label}`} className="max-w-72 shrink-0">
                <button
                  type="button"
                  onClick={() => {
                    onChange(next);
                    searchRef.current?.focus();
                  }}
                  className="focus-ring flex min-h-10 max-w-full items-center gap-2 rounded-full bg-well px-3.5 py-1 text-left text-sm font-semibold text-fg hover:bg-well-hover lg:min-h-9"
                >
                  <span className="min-w-0 truncate">{label}</span>
                  <span className="font-normal text-fg-2">
                    {kind.toLowerCase()}
                  </span>
                </button>
              </li>
            ))}
          </ul>
        </div>
      ) : null}
    </div>
  );
}
