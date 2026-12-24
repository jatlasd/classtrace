"use client";

import { HIDE_NOTES } from "./landing-observations";
import { NINA_NOTE, NINA_TAG, useVisit } from "./landing-visit";

export function SceneHide() {
  const { approved, problem, note, write, approve } = useVisit();
  return (
    <section data-scene="hide" data-ground="#bfe6d5" aria-labelledby="hide-heading" className="scene hide-scene">
      <div className="pinned under">
        <div data-stand="hide" className="stand hide-stand" />
        {/* Stands in for the elephant's side when it is not drawn. */}
        <p aria-hidden="true" className="hide-words">
          {HIDE_NOTES.slice(0, 9).join(". ")}.{" "}
          <mark>{approved ? approved.note : "Nothing here yet."}</mark>{" "}
          {HIDE_NOTES.slice(9, 20).join(". ")}.
        </p>
      </div>
      <div className="pinned over">
        <div className="hide-card">
          <h2 id="hide-heading">Everything written on it, a teacher noticed.</h2>
          {approved ? (
            <p>
              That’s yours in the middle, word for word. It’s attached to{" "}
              {approved.student} and nobody else.
            </p>
          ) : (
            <>
              <p>
                The blank patch is yours. You haven’t approved anything yet, so
                there’s nothing for it to remember.
              </p>
              {problem ? (
                <button type="button" className="chunk chunk-marigold" onClick={() => write(NINA_NOTE, NINA_TAG)}>
                  Start again with Nina’s note
                </button>
              ) : (
                <button type="button" className="chunk chunk-marigold" onClick={approve}>
                  {note === NINA_NOTE ? "Approve Nina’s note" : "Approve my note"}
                </button>
              )}
            </>
          )}
        </div>
      </div>
    </section>
  );
}
