import { describe, expect, it } from "vitest";
import { suggestRosterMatches } from "./suggest-roster-matches";

const roster = ["Jeremy", "Jeff", "Mary", "Nina", "Miles", "Eli", "Lena"].map(
  (displayName) => ({
    id: displayName.toLowerCase(),
    displayName,
    mentionHandle: displayName.toLowerCase(),
    classGroupName: "Reading",
  })
);

function suggest(mention: string): string[] {
  return suggestRosterMatches(mention, roster).map(
    (student) => student.displayName
  );
}

describe("suggestRosterMatches", () => {
  it.each([
    ["jermey", ["Jeremy"]],
    ["jeremey", ["Jeremy"]],
    ["jer", ["Jeremy"]],
    ["marys", ["Mary"]],
    ["ninna", ["Nina"]],
    ["mlies", ["Miles"]],
  ])("offers the likely student for @%s", (mention, expected) => {
    expect(suggest(mention)).toEqual(expected);
  });

  it.each(["stacy", "tessa", "owen", "j", "student"])(
    "offers nobody for @%s, who is not close to anyone on the roster",
    (mention) => {
      expect(suggest(mention)).toEqual([]);
    }
  );

  it("matches a first name inside a full display name", () => {
    expect(
      suggestRosterMatches("ion", [
        {
          id: "1",
          displayName: "Iris",
          mentionHandle: "period2-iris",
          classGroupName: "Reading",
        },
      ])
    ).toEqual([]);
    expect(
      suggestRosterMatches("irsi", [
        {
          id: "1",
          displayName: "Iris",
          mentionHandle: "period2-iris",
          classGroupName: "Reading",
        },
      ]).map((student) => student.id)
    ).toEqual(["1"]);
  });
});
