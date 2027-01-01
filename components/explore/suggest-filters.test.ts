import { describe, expect, it } from "vitest";
import { suggestFilters } from "@/components/explore/suggest-filters";
import { DEFAULT_EXPLORE_QUERY } from "@/lib/evidence/explore-evidence-contract";

const options = {
  students: [
    { id: "student_mary", label: "Mary", description: "@mary · Reading Support" },
    { id: "student_rowan", label: "Rowan", description: "@rowan · Reading Support" },
  ],
  classes: [{ id: "class_reading", label: "Reading Support" }],
  tags: [{ id: "reading", label: "#reading" }],
  topics: [
    { id: "independent reading", label: "independent reading" },
    { id: "decimal addition", label: "decimal addition" },
  ],
};

function suggest(text: string, changes = {}) {
  return suggestFilters({ ...DEFAULT_EXPLORE_QUERY, ...changes, text }, options);
}

describe("suggestFilters", () => {
  it("offers the student whose name is being typed, in place of the words", () => {
    expect(suggest("mar")).toEqual([
      {
        label: "Mary",
        kind: "Student",
        query: { ...DEFAULT_EXPLORE_QUERY, studentIds: ["student_mary"] },
      },
    ]);
  });

  it("adds to the filters that are already on", () => {
    const [suggestion] = suggest("row", {
      studentIds: ["student_mary"],
      withFollowUp: true,
    });
    expect(suggestion.query).toMatchObject({
      studentIds: ["student_mary", "student_rowan"],
      withFollowUp: true,
      text: "",
    });
  });

  it("matches the start of any word, and not the middle of one", () => {
    expect(suggest("reading").map(({ kind }) => kind)).toEqual([
      "Topic",
      "Tag",
      "Class",
    ]);
    expect(suggest("eading")).toEqual([]);
  });

  it("keeps @ to students and # to tags", () => {
    expect(suggest("@mary").map(({ label }) => label)).toEqual(["Mary"]);
    expect(suggest("#reading").map(({ label }) => label)).toEqual(["#reading"]);
    expect(suggest("@reading")).toEqual([]);
  });

  it("stays quiet for one letter, a filter already on, and punctuation", () => {
    expect(suggest("m")).toEqual([]);
    expect(suggest("mary", { studentIds: ["student_mary"] })).toEqual([]);
    expect(suggest("(.*")).toEqual([]);
  });
});
