import { describe, expect, it } from "vitest";
import { analyzeNote } from "./analyze-note";
import {
  compileLexicon,
  matchAllLexicon,
  matchLexicon,
  type Lexicon,
} from "./matcher-utils";
import { parseRawNote } from "./parse-raw-note";

function analyze(rawNote: string) {
  return analyzeNote(parseRawNote(rawNote));
}

function matchedKeys(rawNote: string, lexicon: Lexicon): string[] {
  return matchAllLexicon(analyze(rawNote), compileLexicon(lexicon)).map(
    (result) => result.value
  );
}

describe("lexicon matching", () => {
  it("matches whole words and phrases", () => {
    expect(
      matchedKeys("completed the test after a break", {
        test: ["test"],
        break: ["break"],
      })
    ).toEqual(["test", "break"]);
  });

  it("prevents substring false positives inside longer words", () => {
    expect(
      matchedKeys("contest forgot breakfast apparent", {
        test: ["test"],
        got: ["got"],
        break: ["break"],
        parent: ["parent"],
      })
    ).toEqual([]);
  });

  it("matches inflected forms against base lexicon phrases", () => {
    const lexicon = { struggling: ["struggling"], reminder: ["needed reminder"] };

    expect(matchedKeys("@Mary struggled", lexicon)).toEqual(["struggling"]);
    expect(matchedKeys("@Mary struggles with it", lexicon)).toEqual([
      "struggling",
    ]);
    expect(matchedKeys("@Mary needs reminders", lexicon)).toEqual(["reminder"]);
  });

  it("skips articles and possessives inside a phrase", () => {
    expect(
      matchedKeys("@Owen put his head down", { shutdown: ["put head down"] })
    ).toEqual(["shutdown"]);
  });

  it("does not match a phrase across a clause break", () => {
    expect(
      matchedKeys("@Owen was off. Task cards next", { off_task: ["off task"] })
    ).toEqual([]);
  });

  it("honors exact entries that should not be stemmed", () => {
    const lexicon = { regrouping: [{ phrase: "borrowing", exact: true }] };

    expect(matchedKeys("@Eli practiced borrowing", lexicon)).toEqual([
      "regrouping",
    ]);
    expect(matchedKeys("@Eli borrowed a pencil", lexicon)).toEqual([]);
  });

  it("rejects ambiguous words through before, after, and nearby guards", () => {
    const lexicon: Lexicon = {
      safety: [{ phrase: "ran", notAfter: ["out"] }],
      volume: [{ phrase: "volume", notNear: ["voice"] }],
      silent: [{ phrase: "silent", notBefore: ["read"] }],
      score: [{ phrase: "got", near: ["quiz"] }],
    };

    expect(matchedKeys("@Lena ran out of time", lexicon)).toEqual([]);
    expect(matchedKeys("@Lena ran from the room", lexicon)).toEqual(["safety"]);
    expect(matchedKeys("@Lena used a quiet voice volume", lexicon)).toEqual([]);
    expect(matchedKeys("@Lena found the volume of a prism", lexicon)).toEqual([
      "volume",
    ]);
    expect(matchedKeys("@Lena read silent", lexicon)).toEqual([]);
    expect(matchedKeys("@Lena got a pencil", lexicon)).toEqual([]);
    expect(matchedKeys("@Lena got 8 on the quiz", lexicon)).toEqual(["score"]);
  });

  it("lets the longest phrase win over a nested shorter phrase", () => {
    expect(
      matchedKeys("@Tessa did peer review", {
        conflict: ["peer"],
        writing: ["peer review"],
      })
    ).toEqual(["writing"]);
  });

  it("credits a phrase to another key when it is negated and configured", () => {
    const lexicon = compileLexicon({
      independent: ["without help"],
      needed_support: [{ phrase: "needed help", whenNegated: "independent" }],
    });

    expect(matchLexicon(analyze("@Rowan didn’t need help"), lexicon).value).toBe(
      "independent"
    );
    expect(matchLexicon(analyze("@Rowan needed help"), lexicon).value).toBe(
      "needed_support"
    );
  });
});

describe("lexicon confidence", () => {
  const lexicon = compileLexicon({
    adding: ["add fractions", "common denominator"],
    subtracting: ["subtract fractions", "common denominator"],
    struggling: ["struggling"],
  });

  it("is low when two keys tie instead of picking alphabetically with confidence", () => {
    const result = matchLexicon(analyze("@Iris found a common denominator"), lexicon);

    expect(result.confidence).toBe("low");
  });

  it("is medium for one single-word cue", () => {
    expect(matchLexicon(analyze("@Iris is struggling"), lexicon)).toMatchObject({
      value: "struggling",
      confidence: "medium",
    });
  });

  it("is high when a tag confirms the winner", () => {
    expect(
      matchLexicon(analyze("@Iris needs time #struggling"), lexicon)
    ).toMatchObject({
      value: "struggling",
      confidence: "high",
      sources: [{ kind: "tag", text: "#struggling" }],
    });
  });

  it("falls back with low confidence when nothing matches", () => {
    expect(
      matchLexicon(analyze("@Iris was here"), lexicon, { fallbackKey: "struggling" })
    ).toEqual({ value: "struggling", confidence: "low", sources: [] });
  });
});
