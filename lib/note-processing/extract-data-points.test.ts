import { describe, expect, it } from "vitest";
import { analyzeNote } from "./analyze-note";
import { parseRawNote } from "./parse-raw-note";

function dataPoints(rawNote: string) {
  return analyzeNote(parseRawNote(rawNote)).dataPoints;
}

describe("extractDataPoints", () => {
  it("reads scores written several ways", () => {
    expect(dataPoints("@Nina got 8/10 on the quiz")).toEqual([
      { kind: "ratio", correct: 8, total: 10, trials: false },
    ]);
    expect(dataPoints("@Nina answered 3 out of 5")).toEqual([
      { kind: "ratio", correct: 3, total: 5, trials: false },
    ]);
    expect(dataPoints("@Nina was correct on 4 of 5 trials")).toEqual([
      { kind: "ratio", correct: 4, total: 5, trials: true },
    ]);
    expect(dataPoints("@Nina scored 85% on the exit ticket")).toEqual([
      { kind: "percent", value: 85 },
    ]);
  });

  it("counts missed items against the total", () => {
    expect(dataPoints("@Nina missed 2/10 spelling words")).toEqual([
      { kind: "ratio", correct: 8, total: 10, trials: false },
    ]);
  });

  it("reads rates, durations, counts, and trends", () => {
    expect(dataPoints("@Caleb read 62 wpm")).toEqual([{ kind: "rate", value: 62 }]);
    expect(dataPoints("@Caleb read 70 words correct per minute")).toEqual([
      { kind: "rate", value: 70 },
    ]);
    expect(dataPoints("@Caleb needed 3 verbal reminders and a 5 min break")).toEqual([
      { kind: "count", value: 3, unit: "reminder" },
      { kind: "duration", value: 5 },
    ]);
    expect(dataPoints("@Caleb needed several redirections")).toEqual([
      { kind: "count", unit: "redirect" },
    ]);
    expect(dataPoints("@Caleb went from 40 to 55 wpm")).toEqual([
      { kind: "trend", from: 40, to: 55 },
    ]);
    expect(dataPoints("@Caleb accuracy 60% -> 80%")).toEqual([
      { kind: "trend", from: 60, to: 80 },
    ]);
  });

  it("ignores dates, multiplication, and numbers without score wording", () => {
    expect(dataPoints("@Jonah has a quiz on 9/24")).toEqual([]);
    expect(dataPoints("@Jonah quiz 9/24/26")).toEqual([]);
    expect(dataPoints("@Jonah sat at table 3/4 today")).toEqual([]);
    expect(dataPoints("@Jonah solved 6 times 7")).toEqual([]);
    expect(dataPoints("@Jonah worked 5 to 10 minutes")).toEqual([
      { kind: "duration", value: 10 },
    ]);
  });

  it("ignores numbers inside tags", () => {
    expect(dataPoints("@Jonah practiced #unit3")).toEqual([]);
  });
});
