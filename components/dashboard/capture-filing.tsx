import { EvidenceTypeMark } from "@/components/evidence/evidence-classification";
import type { InterpretationFields } from "@/lib/evidence/capture-validation";
import { formatTagLabel } from "@/lib/format-tag";

/** How ClassTrace reads the note so far, shown on the composer's dark card. */
export function CaptureFiling({
  id,
  fields,
  rewording,
  isShared,
}: {
  id: string;
  fields: InterpretationFields;
  /** The note to be saved, when it is not simply what the teacher typed. */
  rewording: string;
  /** Several students get this note, each filed the same way. */
  isShared: boolean;
}) {
  const details = [
    fields.topic,
    fields.performance,
    ...(fields.behavior ?? []),
    ...fields.tags.map((tag) => formatTagLabel(tag).toLowerCase()),
  ].filter(Boolean);

  return (
    <div id={id} className="flex items-start gap-3 text-night-fg">
      <EvidenceTypeMark
        label={fields.evidenceType || undefined}
        size="lg"
        className="mt-0.5 ring-1 ring-inset ring-night-fg/40"
      />
      <div className="min-w-0 flex-1 [overflow-wrap:anywhere]">
        <p className="font-display text-lg leading-snug">
          <span className="text-night-fg-2">
            {isShared ? "Each files as" : "Files as"}
          </span>{" "}
          <span className="font-semibold">
            {fields.evidenceType || "Photo evidence"}
          </span>
        </p>
        {details.length > 0 ? (
          <p className="flex flex-wrap gap-x-3 text-[15px] leading-snug text-night-fg-2">
            {details.map((detail) => (
              <span key={detail}>{detail} </span>
            ))}
          </p>
        ) : null}
        {rewording ? (
          <p className="mt-2 text-sm leading-snug">Saves “{rewording}”</p>
        ) : null}
      </div>
    </div>
  );
}
