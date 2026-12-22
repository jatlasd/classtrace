import type { LucideIcon } from "lucide-react";
import {
  BookCheck,
  Camera,
  CircleDot,
  ClipboardCheck,
  Eye,
  MessageSquare,
  SlidersHorizontal,
  Tag,
  TrendingUp,
} from "lucide-react";
import {
  getSavedEvidenceClassificationByLabel,
  type SavedEvidenceClassificationLabel,
} from "@/lib/evidence/evidence-classifications";
import { cn } from "@/lib/utils";

// Color identifies a family of related types. The icon and label identify the
// exact type, so color is never the only cue.
const FAMILY_STYLES = {
  classwork: {
    mark: "bg-well text-fg ring-1 ring-inset ring-line-2",
    label: "text-fg",
  },
  measured: { mark: "bg-fg text-night-fg", label: "text-fg" },
  behavior: { mark: "bg-behavior-soft text-behavior", label: "text-behavior" },
  support: { mark: "bg-support-soft text-support", label: "text-support" },
  contact: { mark: "bg-contact-soft text-contact", label: "text-contact" },
  neutral: {
    mark: "bg-base text-fg-3 ring-1 ring-inset ring-line-2",
    label: "text-fg-2",
  },
} as const;

type ClassificationFamily = keyof typeof FAMILY_STYLES;

const CLASSIFICATIONS: Record<
  SavedEvidenceClassificationLabel,
  { icon: LucideIcon; family: ClassificationFamily }
> = {
  "Academic check-in": { icon: BookCheck, family: "classwork" },
  "Behavior observation": { icon: Eye, family: "behavior" },
  "Communication log": { icon: MessageSquare, family: "contact" },
  "Accommodation log": { icon: SlidersHorizontal, family: "support" },
  "Assessment observation": { icon: ClipboardCheck, family: "measured" },
  "Progress monitoring": { icon: TrendingUp, family: "measured" },
  "General observation": { icon: CircleDot, family: "neutral" },
};

function getClassification(label: string | undefined): {
  icon: LucideIcon;
  family: ClassificationFamily;
} {
  const saved = label && getSavedEvidenceClassificationByLabel(label);
  if (saved) return CLASSIFICATIONS[saved.label];
  return { icon: label ? Tag : Camera, family: "neutral" };
}

/** Decorative: pair it with EvidenceClassification when the type is known. */
export function EvidenceTypeMark({
  label,
  size = "md",
  className,
}: {
  label?: string;
  size?: "sm" | "md" | "lg";
  className?: string;
}) {
  const { icon: Icon, family } = getClassification(label);

  return (
    <span
      aria-hidden="true"
      data-evidence-type-mark={family}
      className={cn(
        "flex shrink-0 items-center justify-center rounded-full",
        size === "sm" && "size-6 [&_svg]:size-3.5",
        size === "md" && "size-7 [&_svg]:size-4",
        size === "lg" && "size-9 sm:size-10 [&_svg]:size-5",
        FAMILY_STYLES[family].mark,
        className
      )}
    >
      <Icon strokeWidth={2} />
    </span>
  );
}

export function EvidenceClassification({
  label,
  showMark = true,
}: {
  label: string;
  showMark?: boolean;
}) {
  const { family } = getClassification(label);

  return (
    <span
      className={cn(
        "label inline-flex max-w-full items-center gap-1.5",
        FAMILY_STYLES[family].label
      )}
    >
      {showMark ? <EvidenceTypeMark label={label} size="sm" /> : null}
      <span className="min-w-0 break-words [overflow-wrap:anywhere]">
        <span className="sr-only">Evidence type: </span>
        {label}
      </span>
    </span>
  );
}
