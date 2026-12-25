import Image from "next/image";
import { Check } from "lucide-react";
import { FIRST_DATE, FORGOTTEN, NINA_LATER } from "./landing-observations";
import { NINA_TAG, type SavedNote } from "./landing-visit";

const CLASS = "6th Grade Math Support";
const LATER = NINA_LATER.filter(({ tag }) => tag === NINA_TAG);
const long = (date: string) => date.replace("Nov", "November").replace("Dec", "December");

function Entry({ date, note, type, details = [], tags, mark }: {
  date: string; note: string; type: string; details?: readonly string[]; tags: readonly string[]; mark?: boolean;
}) {
  return (
    <>
      <time>{long(date)}, 2026</time>
      <div>
        <p>{mark ? <mark>{note}</mark> : note}</p>
        <small>{[type, CLASS, ...details, ...tags.map((tag) => `#${tag}`)].join(" · ")}</small>
      </div>
    </>
  );
}

/**
 * The report as ClassTrace prints it. Where the visitor's note should be, there
 * is a strip missing until they save it.
 */
export function ReportPage({ nina, tagged, late, onGoBack }: {
  nina: SavedNote | null; tagged: boolean; late: boolean; onGoBack: () => void;
}) {
  const entries = LATER.length + (tagged ? 1 : 0);
  const types = [...LATER.map(({ type }) => type as string), ...(nina && tagged ? [nina.type] : [])];
  return (
    <article aria-label="Printed report" className="report" data-whole={tagged || undefined} data-late={late || undefined}>
      <div className="report-paper report-head">
        <Image src="/brand/classtrace.svg" alt="ClassTrace" width={144} height={26} unoptimized />
        <h3>Evidence report</h3>
        <p>Evidence for Nina tagged #{NINA_TAG} from all time.</p>
        <p className="report-span">
          <strong>{tagged ? FIRST_DATE : LATER[0].date} to {LATER[LATER.length - 1].date}, 2026</strong>
          <span>
            <Check aria-hidden="true" /> {entries} validated entries
          </span>
        </p>
      </div>
      <div className="report-first">
        {nina && tagged && (
          <div className="report-paper report-entry"><Entry date={FIRST_DATE} {...nina} mark /></div>
        )}
        {!tagged && (
          <div className="report-gap">
            <p className="forgotten">{nina ? `“${nina.note}”` : FORGOTTEN.join(" ")}</p>
            <p>
              <button type="button" className="chunk chunk-marigold" onClick={onGoBack}>
                {nina ? "Go back and tag it" : "Go back and save it"}
              </button>
              <span>Real life doesn’t have this button.</span>
            </p>
          </div>
        )}
      </div>
      <div className="report-paper report-rest">
        <ul>
          {LATER.map((entry) => (
            <li key={entry.place} className="report-entry">
              <Entry {...entry} details={[entry.topic!]} tags={[entry.tag]} />
            </li>
          ))}
        </ul>
        <p className="report-counts">
          <strong>Evidence type</strong> {[...new Set(types)].map((type) => `${type} (${types.filter((other) => other === type).length})`).join("  ")}
        </p>
      </div>
    </article>
  );
}
