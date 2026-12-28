"use client";

import { useId, useRef, useState, type Ref } from "react";
import { ChevronDown, Pencil, Plus } from "lucide-react";
import { EvidenceTypeMark } from "@/components/evidence/evidence-classification";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import type { FilingKey, FilingValues } from "@/lib/drafts/draft-content";
import { formatTagLabel } from "@/lib/format-tag";
import { parseCommaSeparated, parseTags } from "@/lib/evidence/capture-validation";
import {
  getSavedEvidenceClassificationByLabel,
  SAVED_EVIDENCE_CLASSIFICATION_LABELS,
} from "@/lib/evidence/evidence-classifications";
import {
  BEHAVIOR_CHOICES,
  PERFORMANCE_CHOICES,
  type FilingReason,
  type FilingReasons,
} from "@/lib/note-processing/draft-to-display";
import { INPUT_LIMITS } from "@/lib/validation/input-limits";

type TextFilingKey = Exclude<FilingKey, "evidenceType">;

type ReviewDate = {
  value: string;
  initialValue: string;
  min: string;
  max: string;
  capturedAt?: string;
};

type ReviewFilingProps = {
  values: FilingValues;
  /** What ClassTrace read from the note, before any correction. */
  readValues: FilingValues;
  reasons: FilingReasons;
  photoOnly: boolean;
  disabled: boolean;
  date: ReviewDate;
  typeRef: Ref<HTMLSelectElement>;
  dateRef: Ref<HTMLInputElement>;
  onChange: (key: FilingKey, value: string) => void;
  onSave?: (key: FilingKey, value: string) => void;
  onDateChange: (value: string) => void;
};

const TEXT_FIELDS: {
  key: TextFilingKey;
  label: string;
  choices?: string[];
  hint?: string;
}[] = [
  { key: "topic", label: "Topic" },
  { key: "performance", label: "Performance", choices: PERFORMANCE_CHOICES },
  {
    key: "behavior",
    label: "Behavior",
    choices: BEHAVIOR_CHOICES,
    hint: "Separate more than one with commas.",
  },
  { key: "tags", label: "Tags", hint: "Separate more than one with commas." },
  { key: "followUpNotes", label: "Follow-up" },
];

const MAX_QUOTED_SOURCES = 3;

const ROW_GRID_CLASS =
  "grid min-w-0 flex-1 grid-cols-[6rem_minmax(0,1fr)_1rem] items-center gap-x-3";
const ROW_COLUMNS_CLASS =
  "sm:grid-cols-[6.5rem_minmax(0,1fr)_minmax(0,1fr)_2.5rem]";
/** Undo takes the icon's column, so every reason stays in one line. */
const CHANGED_ROW_COLUMNS_CLASS =
  "sm:grid-cols-[6.5rem_minmax(0,1fr)_minmax(0,1fr)]";
const REASON_CLASS =
  "col-start-2 text-[13px] leading-snug text-fg-2 [overflow-wrap:anywhere] sm:col-start-3 sm:row-start-1";
const VALUE_CLASS = "text-base lg:text-[0.9375rem]";
/** Native controls carry their own tap height, so their reason sits closer. */
const CONTROL_REASON_CLASS = `${REASON_CLASS} -mt-1.5 pb-2 empty:hidden sm:mt-0 sm:pb-0`;
const ROW_ICON_CLASS =
  "col-start-3 row-start-1 size-4 justify-self-end text-fg-3 sm:col-start-4";
const ROW_FOCUS_CLASS =
  "rounded-md outline-none focus-visible:ring-2 focus-visible:ring-fg";

function rowGridClass(isChanged: boolean): string {
  return `${ROW_GRID_CLASS} ${isChanged ? CHANGED_ROW_COLUMNS_CLASS : ROW_COLUMNS_CLASS}`;
}

function rowIconClass(isChanged: boolean): string {
  return `${ROW_ICON_CLASS} ${isChanged ? "sm:hidden" : ""}`;
}

function describeReason(reason: FilingReason | undefined): string {
  if (!reason) return "";
  if (reason.sources.length === 0) return "No specific type recognized";

  const quoted = reason.sources
    .slice(0, MAX_QUOTED_SOURCES)
    .map((source) => (source.kind === "words" ? `“${source.text}”` : source.text))
    .join(", ");
  return `${reason.tentative ? "Best guess from" : "From"} ${quoted}`;
}

function describeCorrection(previous: string): string {
  return previous ? `You changed this from ${previous}` : "Added by you";
}

function tidyValue(key: TextFilingKey, value: string): string {
  if (key === "tags") return parseTags(value).map(formatTagLabel).join(", ");
  if (key === "behavior") return parseCommaSeparated(value).join(", ");
  return value.trim();
}

function focusEditor(group: HTMLDivElement | null): void {
  if (!group) return;
  // A phone keyboard would cover the choices, so it waits for a tap.
  const opensKeyboard = window.matchMedia?.("(pointer: coarse)").matches;
  if (opensKeyboard && group.querySelector("[aria-pressed]")) {
    group.focus();
    group.scrollIntoView?.({ block: "nearest" });
    return;
  }
  group.querySelector<HTMLElement>("input, textarea")?.focus();
}

function UndoButton({
  label,
  disabled,
  onClick,
}: {
  label: string;
  disabled: boolean;
  onClick: () => void;
}) {
  return (
    <Button
      type="button"
      variant="ghost"
      size="sm"
      className="h-11 px-2 text-fg underline sm:w-10 sm:px-0 decoration-line-2 underline-offset-4 hover:bg-transparent lg:h-10"
      aria-label={`Undo change to ${label.toLowerCase()}`}
      disabled={disabled}
      onClick={onClick}
    >
      Undo
    </Button>
  );
}

export function ReviewFiling({
  values,
  readValues,
  reasons,
  photoOnly,
  disabled,
  date,
  typeRef,
  dateRef,
  onChange,
  onSave,
  onDateChange,
}: ReviewFilingProps) {
  const idPrefix = useId();
  const typeId = `${idPrefix}-evidenceType`;
  const dateId = `${idPrefix}-date`;
  const [openKey, setOpenKey] = useState<TextFilingKey | null>(null);
  const valueWhenOpenedRef = useRef("");
  const savedType = getSavedEvidenceClassificationByLabel(values.evidenceType);
  const typeChanged = values.evidenceType !== readValues.evidenceType;
  const dateChanged = date.value !== date.initialValue;
  const emptyFields = TEXT_FIELDS.filter(
    ({ key }) => !values[key] && !readValues[key] && openKey !== key
  );

  function openEditor(key: TextFilingKey): void {
    valueWhenOpenedRef.current = values[key];
    setOpenKey(key);
  }

  function closeEditor(key: TextFilingKey, value: string, save = true): void {
    const tidied = tidyValue(key, value);
    if (save && onSave) onSave(key, tidied);
    else if (tidied !== values[key]) onChange(key, tidied);
    setOpenKey(null);
    window.requestAnimationFrame(() =>
      document.getElementById(`${idPrefix}-${key}`)?.focus()
    );
  }

  function handleEditorKeyDown(
    event: React.KeyboardEvent<HTMLDivElement>,
    key: TextFilingKey
  ): void {
    if (event.key === "Escape") {
      event.preventDefault();
      closeEditor(key, valueWhenOpenedRef.current, false);
      return;
    }
    if (
      event.key === "Enter" &&
      event.target instanceof HTMLInputElement &&
      !(event.ctrlKey || event.metaKey || event.nativeEvent.isComposing)
    ) {
      event.preventDefault();
      closeEditor(key, values[key]);
    }
  }

  function renderEditor({ key, label, choices, hint }: (typeof TEXT_FIELDS)[number]) {
    const inputId = `${idPrefix}-${key}-input`;
    const hintId = `${idPrefix}-${key}-hint`;
    const selected = parseCommaSeparated(values[key]);
    const inputProps = {
      id: inputId,
      value: values[key],
      disabled,
      maxLength: INPUT_LIMITS.draftField,
      "aria-describedby": hint ? hintId : undefined,
    };

    return (
      <div
        key={key}
        ref={focusEditor}
        role="group"
        aria-label={`Change ${label.toLowerCase()}`}
        tabIndex={-1}
        className="space-y-2 py-3 outline-none"
        onKeyDown={(event) => handleEditorKeyDown(event, key)}
      >
        <label htmlFor={inputId} className="label block text-fg-2">
          {label}
        </label>
        <div className="flex items-start gap-2">
          {key === "followUpNotes" ? (
            <Textarea
              {...inputProps}
              rows={2}
              className="min-h-16! flex-1 resize-none py-2.5!"
              onChange={(event) => onChange(key, event.target.value)}
            />
          ) : (
            <input
              {...inputProps}
              type="text"
              autoComplete="off"
              autoCapitalize="none"
              className="field flex-1"
              onChange={(event) => onChange(key, event.target.value)}
            />
          )}
          <Button type="button" variant="outline" onClick={() => closeEditor(key, values[key])}>
            Save
          </Button>
        </div>
        {hint ? (
          <p id={hintId} className="text-[13px] text-fg-2">
            {hint}
          </p>
        ) : null}
        {choices ? (
          <div
            role="group"
            aria-label={`${label} choices`}
            className="flex flex-wrap gap-1.5"
          >
            {choices.map((choice) => {
              const isSelected = selected.includes(choice);
              return (
                <button
                  key={choice}
                  type="button"
                  aria-pressed={isSelected}
                  disabled={disabled}
                  className={`min-h-11 rounded-md border px-3 text-sm font-medium outline-none focus-visible:ring-2 focus-visible:ring-fg lg:min-h-9 ${
                    isSelected
                      ? "border-fg bg-well text-fg"
                      : "border-line-2 bg-plate text-fg hover:bg-well"
                  }`}
                  onClick={() => {
                    if (key === "performance") {
                      onChange(key, isSelected ? "" : choice);
                      return;
                    }
                    onChange(
                      key,
                      (isSelected
                        ? selected.filter((item) => item !== choice)
                        : [...selected, choice]
                      ).join(", ")
                    );
                  }}
                >
                  {choice}
                </button>
              );
            })}
          </div>
        ) : null}
      </div>
    );
  }

  function renderRow(field: (typeof TEXT_FIELDS)[number]) {
    const { key, label } = field;
    if (openKey === key) return renderEditor(field);
    if (!values[key] && !readValues[key]) return null;

    const isChanged = values[key] !== readValues[key];
    const reason = isChanged
      ? describeCorrection(readValues[key])
      : key === "tags" || key === "followUpNotes"
        ? ""
        : describeReason(reasons[key]);

    return (
      <div key={key} className="flex items-center gap-1 sm:gap-3">
        <button
          id={`${idPrefix}-${key}`}
          type="button"
          aria-label={[
            `Change ${label.toLowerCase()}: ${values[key] || "removed"}`,
            reason,
          ]
            .filter(Boolean)
            .join(". ")}
          disabled={disabled}
          className={`${rowGridClass(isChanged)} ${ROW_FOCUS_CLASS} group/row min-h-12 py-2 text-left`}
          onClick={() => openEditor(key)}
        >
          <span className="label text-fg-2">{label}</span>
          <span
            className={`${VALUE_CLASS} whitespace-pre-wrap leading-snug [overflow-wrap:anywhere] ${
              values[key] ? "font-semibold text-fg" : "text-fg-2"
            }`}
          >
            {values[key] || "Removed"}
          </span>
          {reason ? <span className={REASON_CLASS}>{reason}</span> : null}
          <Pencil
            aria-hidden="true"
            className={`${rowIconClass(isChanged)} group-hover/row:text-fg`}
          />
        </button>
        {isChanged ? (
          <UndoButton
            label={label}
            disabled={disabled}
            onClick={() => onChange(key, readValues[key])}
          />
        ) : null}
      </div>
    );
  }

  return (
    <div>
      <div className="divide-y divide-line">
        <div className="flex items-center gap-1 sm:gap-3">
          <div className={rowGridClass(typeChanged)}>
            <label htmlFor={typeId} className="label text-fg-2">
              Evidence type
            </label>
            {savedType ? (
              <EvidenceTypeMark
                label={values.evidenceType}
                size="sm"
                className="pointer-events-none col-start-2 row-start-1"
              />
            ) : null}
            <select
              ref={typeRef}
              id={typeId}
              value={values.evidenceType}
              disabled={disabled}
              onChange={(event) => onChange("evidenceType", event.target.value)}
              className={`${ROW_FOCUS_CLASS} col-start-2 col-end-4 row-start-1 ${VALUE_CLASS} min-h-11 w-full cursor-pointer appearance-none truncate bg-transparent pr-7 font-semibold text-fg sm:col-end-3 ${savedType ? "pl-8" : ""}`}
            >
              {!values.evidenceType || photoOnly ? (
                <option value="">{photoOnly ? "None" : "Choose a type"}</option>
              ) : null}
              {values.evidenceType && !savedType ? (
                <option value={values.evidenceType}>
                  {values.evidenceType}
                </option>
              ) : null}
              {SAVED_EVIDENCE_CLASSIFICATION_LABELS.map((label) => (
                <option key={label} value={label}>
                  {label}
                </option>
              ))}
            </select>
            <span className={CONTROL_REASON_CLASS}>
              {typeChanged
                ? describeCorrection(readValues.evidenceType)
                : describeReason(reasons.evidenceType)}
            </span>
            <ChevronDown
              aria-hidden="true"
              className={`${rowIconClass(typeChanged)} pointer-events-none`}
            />
          </div>
          {typeChanged ? (
            <UndoButton
              label="Evidence type"
              disabled={disabled}
              onClick={() => onChange("evidenceType", readValues.evidenceType)}
            />
          ) : null}
        </div>

        {TEXT_FIELDS.map(renderRow)}

        <div className="flex items-center gap-1 sm:gap-3">
          <div className={rowGridClass(dateChanged)}>
            <label htmlFor={dateId} className="label text-fg-2">
              Date
            </label>
            <input
              ref={dateRef}
              id={dateId}
              type="date"
              aria-label="Evidence date"
              min={date.min}
              max={date.max}
              value={date.value}
              required
              disabled={disabled}
              onChange={(event) => onDateChange(event.target.value)}
              className={`${ROW_FOCUS_CLASS} col-start-2 col-end-4 row-start-1 ${VALUE_CLASS} min-h-11 w-full bg-transparent font-semibold text-fg sm:col-end-3`}
            />
            <span
              className={`${CONTROL_REASON_CLASS} ${dateChanged ? "" : "max-sm:hidden"}`}
            >
              {dateChanged
                ? "Changed by you"
                : date.capturedAt
                  ? `Captured ${date.capturedAt}`
                  : ""}
            </span>
          </div>
          {dateChanged ? (
            <UndoButton
              label="Date"
              disabled={disabled}
              onClick={() => onDateChange(date.initialValue)}
            />
          ) : null}
        </div>
      </div>

      {emptyFields.length > 0 ? (
        <div className="border-t border-line pt-1">
          <div className="-ml-2 flex flex-wrap items-center">
            {emptyFields.map(({ key, label }) => (
              <Button
                key={key}
                id={`${idPrefix}-${key}`}
                type="button"
                variant="ghost"
                size="sm"
                aria-label={`Add ${label.toLowerCase()}`}
                className="h-11 gap-1 px-2 hover:bg-transparent lg:h-9"
                disabled={disabled}
                onClick={() => openEditor(key)}
              >
                <Plus aria-hidden="true" />
                  {label}
              </Button>
            ))}
          </div>
        </div>
      ) : null}
    </div>
  );
}
