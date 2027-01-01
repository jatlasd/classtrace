import { formatTagLabel } from "@/lib/format-tag";
import type { ReactNode } from "react";
import { EvidenceClassification } from "@/components/evidence/evidence-classification";
import { EvidencePhoto } from "@/components/evidence/evidence-photo";
import { HighlightedText } from "@/components/evidence/highlighted-text";

export type EvidenceRecordContentData = {
  evidenceNote?: string;
  id?: string;
  evidenceDate?: string;
  summary?: string;
  evidenceType?: string;
  hasPhoto?: boolean;
  photoWidth?: number;
  photoHeight?: number;
  classGroupName?: string;
  topic?: string;
  performance?: string;
  behavior?: string;
  tags: string[];
  followUpNotes?: string;
};

type EvidenceRecordContentProps = {
  record: EvidenceRecordContentData;
  compact?: boolean;
  presentation?: "default" | "journal";
  includeClassGroup?: boolean;
  showEvidenceType?: boolean;
  showStructuredSummary?: boolean;
  textClassName?: string;
  showPhoto?: boolean;
  photoLoading?: "eager" | "lazy";
  /** Words the teacher searched for, marked where they appear. */
  highlight?: readonly string[];
};

function Detail({
  children,
  variant = "default",
}: {
  children: ReactNode;
  variant?: "default" | "tag";
}) {
  return (
    <span
      className={`inline-block max-w-full break-words font-mono text-[0.75rem] [overflow-wrap:anywhere] ${
        variant === "tag"
          ? "text-fg-2"
          : "text-fg-3"
      }`}
    >
      {children}
    </span>
  );
}

/** A word that is also a tag, or already said, does not need saying again. */
function distinctDetails(record: EvidenceRecordContentData): string[] {
  const plain = (value: string) => value.toLowerCase().replace(/[-_\s]+/g, " ");
  const said = new Set(record.tags.map(plain));
  return [record.topic, record.performance, record.behavior].filter(
    (value): value is string => {
      if (!value || said.has(plain(value))) return false;
      said.add(plain(value));
      return true;
    }
  );
}

export function EvidenceRecordContent({
  record,
  compact = false,
  presentation = "default",
  includeClassGroup = false,
  showEvidenceType = true,
  showStructuredSummary = true,
  textClassName = "mt-1",
  showPhoto = true,
  photoLoading = "lazy",
  highlight = [],
}: EvidenceRecordContentProps) {
  const journal = presentation === "journal";
  const primaryEvidenceText = record.evidenceNote ?? record.summary;
  const hasStructuredDetails = Boolean(
    (includeClassGroup && record.classGroupName) ||
      (showEvidenceType && record.evidenceType) ||
      record.topic ||
      record.performance ||
      record.behavior ||
      record.tags.length > 0
  );

  return (
    <>
      {primaryEvidenceText ? (
        <p
          className={`${textClassName} break-words text-fg [overflow-wrap:anywhere] ${
            compact
              ? "text-[15px] leading-[1.5]"
              : journal
                ? "text-[17px] leading-[1.55]"
                : "text-[16px] leading-[1.55]"
          }`}
        >
          <HighlightedText text={primaryEvidenceText} words={highlight} />
        </p>
      ) : null}
      {record.evidenceNote && record.summary && showStructuredSummary ? (
        <p className="mt-2 break-words text-xs leading-relaxed text-fg-2 [overflow-wrap:anywhere]">
          <span className="label mr-2 text-fg-3">Structured details</span>
          {record.summary}
        </p>
      ) : !record.evidenceNote && record.summary && !record.hasPhoto ? (
        <p className="mt-2 text-xs leading-relaxed text-fg-3">
          Legacy structured entry, saved before Evidence notes were added.
        </p>
      ) : null}

      {hasStructuredDetails ? (
        <div className={`evidence-details ${compact ? "mt-2 gap-x-2.5 gap-y-1.5" : "mt-3 gap-x-3 gap-y-1.5"} flex flex-wrap items-center`}>
          {showEvidenceType && record.evidenceType ? (
            <EvidenceClassification label={record.evidenceType} />
          ) : null}
          {includeClassGroup && record.classGroupName ? (
            <Detail>{record.classGroupName}</Detail>
          ) : null}
          {distinctDetails(record).map((detail) => (
            <Detail key={detail}>{detail}</Detail>
          ))}
          {record.tags.map((tag) => (
            <Detail key={tag} variant="tag">
              {formatTagLabel(tag)}
            </Detail>
          ))}
        </div>
      ) : null}

      {showPhoto && record.hasPhoto && record.id && record.evidenceDate ? (
        <EvidencePhoto
          evidenceId={record.id}
          evidenceDate={record.evidenceDate}
          loading={photoLoading}
          width={record.photoWidth}
          height={record.photoHeight}
          className="mt-3 break-inside-avoid"
        />
      ) : null}

      {record.followUpNotes ? (
        <p className={`evidence-follow-up ${compact ? "mt-2.5" : "mt-3"} break-words border-l-2 border-live-bright pl-3 text-[13px] leading-relaxed text-fg-2 [overflow-wrap:anywhere]`}>
          <span className="label mr-2 text-live">Follow up</span>
          <HighlightedText text={record.followUpNotes} words={highlight} />
        </p>
      ) : null}
    </>
  );
}
